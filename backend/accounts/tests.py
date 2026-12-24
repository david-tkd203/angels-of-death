from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from .models import DiscordProfile
from .services import AOD_MEMBERS_CACHE_KEY


class DiscordAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_auth_config_exposes_expected_guild_ids(self):
        response = self.client.get(reverse("auth-config"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["aod_guild_id"], "1572216667205804065")
        self.assertEqual(response.data["nacion_rp_guild_id"], "1491970695306149898")

    @override_settings(DISCORD_CLIENT_ID="", DISCORD_CLIENT_SECRET="")
    def test_discord_login_returns_503_when_unconfigured(self):
        response = self.client.get(reverse("discord-login"))
        self.assertEqual(response.status_code, 503)

    @override_settings(
        DISCORD_CLIENT_ID="test-client-id",
        DISCORD_CLIENT_SECRET="test-secret",
        DISCORD_REDIRECT_URI="http://localhost:8000/api/auth/discord/callback/",
    )
    def test_discord_login_sets_session_state_and_redirects(self):
        response = self.client.get(reverse("discord-login"))
        self.assertEqual(response.status_code, 302)
        self.assertIn("https://discord.com/oauth2/authorize?", response["Location"])
        self.assertIn("scope=identify+guilds", response["Location"])
        state = self.client.session.get("discord_oauth_state")
        self.assertTrue(state)
        self.assertIn(f"state={state}", response["Location"])

    def test_discord_callback_rejects_mismatched_state(self):
        session = self.client.session
        session["discord_oauth_state"] = "expected-state"
        session.save()

        response = self.client.get(
            reverse("discord-callback"),
            {"code": "abc", "state": "wrong-state"},
        )
        self.assertEqual(response.status_code, 302)
        self.assertIn("auth_error=invalid_oauth_state", response["Location"])

    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_rejects_non_aod_member(
        self, mock_exchange, mock_user, mock_guilds
    ):
        mock_exchange.return_value = "token-123"
        mock_user.return_value = {
            "id": "999999999999999999",
            "username": "outsider",
            "global_name": "Outsider",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1491970695306149898"}]  # Only Nacion RP OD, not AOD

        session = self.client.session
        session["discord_oauth_state"] = "valid-state"
        session.save()

        response = self.client.get(
            reverse("discord-callback"),
            {"code": "good-code", "state": "valid-state"},
        )
        self.assertEqual(response.status_code, 302)
        self.assertIn("auth_error=not_aod_member", response["Location"])
        self.assertFalse(DiscordProfile.objects.filter(discord_id="999999999999999999").exists())

    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_authorizes_aod_member_and_sets_admin_for_owner(
        self, mock_exchange, mock_user, mock_guilds
    ):
        mock_exchange.return_value = "token-admin"
        mock_user.return_value = {
            "id": "563180352911310853",
            "username": "aod_leader",
            "global_name": "Azazel",
            "avatar": "abc123",
        }
        mock_guilds.return_value = [
            {"id": "1572216667205804065"},
            {"id": "1491970695306149898"},
        ]

        session = self.client.session
        session["discord_oauth_state"] = "admin-state"
        session.save()

        response = self.client.get(
            reverse("discord-callback"),
            {"code": "good-code", "state": "admin-state"},
        )
        self.assertEqual(response.status_code, 302)
        self.assertNotIn("auth_error", response["Location"])

        profile = DiscordProfile.objects.get(discord_id="563180352911310853")
        self.assertTrue(profile.is_aod_member)
        self.assertTrue(profile.is_nacion_rp_member)
        self.assertTrue(profile.is_aod_admin)
        self.assertTrue(profile.user.is_staff)
        self.assertEqual(profile.nickname, "Azazel")

    @override_settings(ALLOW_DEV_AUTH=False)
    def test_dev_login_is_blocked_when_disabled(self):
        response = self.client.post(
            reverse("dev-login"),
            {"nickname": "Penumbra"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    @override_settings(DEBUG=True, ALLOW_DEV_AUTH=True)
    def test_dev_login_and_profile_patch_prevents_privilege_escalation(self):
        login_res = self.client.post(
            reverse("dev-login"),
            {"nickname": "Penumbra", "discord_id": "111222333444555666"},
            format="json",
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertFalse(login_res.data["is_aod_admin"])

        patch_res = self.client.patch(
            reverse("auth-me"),
            {"nickname": "Penumbra AOD", "is_aod_admin": True},
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.data["nickname"], "Penumbra AOD")
        self.assertFalse(patch_res.data["is_aod_admin"])

        profile = DiscordProfile.objects.get(discord_id="111222333444555666")
        self.assertFalse(profile.is_aod_admin)

    @override_settings(DEBUG=False, ALLOW_DEV_AUTH=True)
    def test_dev_login_fails_closed_when_debug_is_false(self):
        response = self.client.post(
            reverse("dev-login"),
            {"nickname": "Attacker"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_pops_state_prevents_replay_and_grants_non_admin_member(
        self, mock_exchange, mock_user, mock_guilds
    ):
        mock_exchange.return_value = "token-member"
        mock_user.return_value = {
            "id": "222333444555666777",
            "username": "penumbra_rp",
            "global_name": "Penumbra",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]

        session = self.client.session
        session["discord_oauth_state"] = "one-time-state"
        session.save()

        first = self.client.get(
            reverse("discord-callback"),
            {"code": "code-1", "state": "one-time-state"},
        )
        self.assertEqual(first.status_code, 302)
        self.assertNotIn("auth_error", first["Location"])
        self.assertNotIn("discord_oauth_state", self.client.session)

        profile = DiscordProfile.objects.get(discord_id="222333444555666777")
        self.assertTrue(profile.is_aod_member)
        self.assertFalse(profile.is_aod_admin)
        self.assertFalse(profile.user.is_staff)

        replay = self.client.get(
            reverse("discord-callback"),
            {"code": "code-1", "state": "one-time-state"},
        )
        self.assertEqual(replay.status_code, 302)
        self.assertIn("auth_error=invalid_oauth_state", replay["Location"])

    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_admin_revocation_clears_is_staff_on_relogin(
        self, mock_exchange, mock_user, mock_guilds
    ):
        mock_exchange.return_value = "token-owner"
        mock_user.return_value = {
            "id": "563180352911310853",
            "username": "aod_leader",
            "global_name": "Azazel",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]

        session = self.client.session
        session["discord_oauth_state"] = "state-1"
        session.save()
        self.client.get(reverse("discord-callback"), {"code": "c1", "state": "state-1"})

        profile = DiscordProfile.objects.get(discord_id="563180352911310853")
        self.assertTrue(profile.user.is_staff)

        with override_settings(DISCORD_ADMIN_USER_IDS=[]):
            session = self.client.session
            session["discord_oauth_state"] = "state-2"
            session.save()
            self.client.get(reverse("discord-callback"), {"code": "c2", "state": "state-2"})

        profile.refresh_from_db()
        profile.user.refresh_from_db()
        self.assertFalse(profile.is_aod_admin)
        self.assertFalse(profile.user.is_staff)

    def test_unauthenticated_requests_are_rejected(self):
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 403)
        self.assertEqual(self.client.patch(reverse("auth-me"), {"nickname": "X"}).status_code, 403)
        self.assertEqual(self.client.get(reverse("auth-members")).status_code, 403)

    @patch("accounts.services.requests.get")
    @override_settings(
        DEBUG=True,
        ALLOW_DEV_AUTH=True,
        DISCORD_BOT_TOKEN="bot-token-test",
        DISCORD_AOD_GUILD_ID="1572216667205804065",
    )
    def test_member_directory_fetches_all_aod_guild_members_excluding_bots(self, mock_get):
        cache.delete(AOD_MEMBERS_CACHE_KEY)
        self.client.post(
            reverse("dev-login"),
            {"nickname": "Azazel", "discord_id": "563180352911310853"},
            format="json",
        )

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.ok = True
        mock_resp.json.return_value = [
            {
                "nick": "blvck_w0lf",
                "user": {
                    "id": "563180352911310853",
                    "username": "wolf_user",
                    "global_name": "Wolf",
                    "avatar": None,
                },
            },
            {
                "nick": None,
                "user": {
                    "id": "333444555666777888",
                    "username": "penumbra_rp",
                    "global_name": "Penumbra",
                    "avatar": None,
                },
            },
            {
                "nick": "AOD Bot",
                "user": {
                    "id": "999888777666555444",
                    "username": "aod_bot",
                    "bot": True,
                },
            },
        ]
        mock_get.return_value = mock_resp

        res = self.client.get(reverse("auth-members"), {"refresh": "1"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["source"], "discord_guild")
        self.assertTrue(res.data["bot_configured"])
        self.assertEqual(res.data["warning"], "")
        ids = [m["discord_id"] for m in res.data["members"]]
        self.assertIn("563180352911310853", ids)
        self.assertIn("333444555666777888", ids)
        self.assertNotIn("999888777666555444", ids)
        # Server nickname from Angels of Death Discord must take precedence over local/Discord username
        leader_entry = next(
            m for m in res.data["members"] if m["discord_id"] == "563180352911310853"
        )
        self.assertEqual(leader_entry["display_nickname"], "blvck_w0lf")

        # CurrentUserView (/api/auth/me/) also reflects the AOD server nickname
        me_res = self.client.get(reverse("auth-me"))
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.data["display_nickname"], "blvck_w0lf")

    @patch("accounts.views.DiscordGuildService.fetch_aod_member_server_nick")
    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_uses_aod_server_nickname_instead_of_discord_username(
        self, mock_exchange, mock_user, mock_guilds, mock_server_nick
    ):
        mock_exchange.return_value = "token-member"
        mock_user.return_value = {
            "id": "563180352911310853",
            "username": "blvck_w0lf",
            "global_name": "blvck_w0lf",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]
        mock_server_nick.return_value = "AOD | Azazel"

        session = self.client.session
        session["discord_oauth_state"] = "server-nick-state"
        session.save()

        res = self.client.get(
            reverse("discord-callback"),
            {"code": "good-code", "state": "server-nick-state"},
        )
        self.assertEqual(res.status_code, 302)
        profile = DiscordProfile.objects.get(discord_id="563180352911310853")
        self.assertEqual(profile.nickname, "AOD | Azazel")
        self.assertEqual(profile.display_nickname, "AOD | Azazel")

    @patch("accounts.services.requests.get")
    @override_settings(
        DEBUG=True,
        ALLOW_DEV_AUTH=True,
        DISCORD_BOT_TOKEN="bot-token-test",
        DISCORD_AOD_GUILD_ID="1572216667205804065",
    )
    def test_member_directory_handles_missing_server_members_intent_gracefully(self, mock_get):
        cache.delete(AOD_MEMBERS_CACHE_KEY)
        self.client.post(
            reverse("dev-login"),
            {"nickname": "Azazel", "discord_id": "563180352911310853"},
            format="json",
        )

        mock_resp = MagicMock()
        mock_resp.status_code = 403
        mock_resp.ok = False
        mock_resp.json.return_value = {"code": 50001, "message": "Missing Access"}
        mock_guilds_resp = MagicMock()
        mock_guilds_resp.ok = True
        mock_guilds_resp.json.return_value = [
            {"id": "1572216667205804065", "name": "Angels of Death MC"}
        ]
        mock_get.side_effect = [mock_resp, mock_guilds_resp]

        res = self.client.get(reverse("auth-members"), {"refresh": "1"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["source"], "local_db")
        self.assertIn("Server Members Intent", res.data["warning"])
        self.assertEqual(len(res.data["members"]), 1)

    @patch("accounts.services.requests.get")
    @override_settings(
        DEBUG=True,
        ALLOW_DEV_AUTH=True,
        DISCORD_BOT_TOKEN='  "Bot clean-token-xyz"  ',
        DISCORD_AOD_GUILD_ID="1572216667205804065",
    )
    def test_bot_token_normalization_and_bot_status_diagnostic(self, mock_get):
        cache.delete(AOD_MEMBERS_CACHE_KEY)
        self.client.post(
            reverse("dev-login"),
            {"nickname": "Azazel", "discord_id": "563180352911310853"},
            format="json",
        )

        me_resp = MagicMock(ok=True, status_code=200, content=b'{"id":"1","username":"aod_bot"}')
        me_resp.json.return_value = {"id": "1", "username": "aod_bot"}
        guilds_resp = MagicMock(ok=True, status_code=200)
        guilds_resp.json.return_value = [
            {"id": "1572216667205804065", "name": "Angels of Death"},
        ]
        members_resp = MagicMock(ok=True, status_code=200)
        members_resp.json.return_value = [
            {"nick": "Azazel", "user": {"id": "10", "username": "azazel"}},
            {"nick": "Penumbra", "user": {"id": "11", "username": "penumbra"}},
        ]
        ch1_resp = MagicMock(ok=True, status_code=200, content=b'{"name":"bitacora","type":0,"guild_id":"1491970695306149898"}')
        ch1_resp.json.return_value = {"name": "bitacora", "type": 0, "guild_id": "1491970695306149898"}
        ch2_resp = MagicMock(ok=True, status_code=200, content=b'{"name":"historia","type":0,"guild_id":"1491970695306149898"}')
        ch2_resp.json.return_value = {"name": "historia", "type": 0, "guild_id": "1491970695306149898"}
        mock_get.side_effect = [me_resp, guilds_resp, members_resp, ch1_resp, ch2_resp]

        res = self.client.get(reverse("discord-bot-status"))
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["token_valid"])
        self.assertTrue(res.data["in_aod_guild"])
        self.assertTrue(res.data["members_intent_ok"])
        self.assertEqual(res.data["members_count"], 2)
        # Ensure 'Bot ' prefix and quotes were stripped before sending Authorization header
        sent_auth = mock_get.call_args_list[0].kwargs["headers"]["Authorization"]
        self.assertEqual(sent_auth, "Bot clean-token-xyz")

    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_second_owner_id_gets_full_admin_superuser_and_audit_log_access(
        self, mock_exchange, mock_user, mock_guilds
    ):
        mock_exchange.return_value = "token-second-admin"
        mock_user.return_value = {
            "id": "1095390976446578829",
            "username": "co_leader_aod",
            "global_name": "CoLeader",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]

        session = self.client.session
        session["discord_oauth_state"] = "state-co-admin"
        session.save()
        res = self.client.get(
            reverse("discord-callback"),
            {"code": "good-code", "state": "state-co-admin"},
        )
        self.assertEqual(res.status_code, 302)
        self.assertNotIn("auth_error", res["Location"])

        profile = DiscordProfile.objects.get(discord_id="1095390976446578829")
        self.assertTrue(profile.is_aod_admin)
        self.assertTrue(profile.user.is_staff)
        self.assertTrue(profile.user.is_superuser)

        audit_res = self.client.get(reverse("auth-audit-logs"))
        self.assertEqual(audit_res.status_code, 200)
        self.assertIn("1095390976446578829", audit_res.data["admin_ids"])
        self.assertIn("563180352911310853", audit_res.data["admin_ids"])
        self.assertGreaterEqual(audit_res.data["total"], 1)
        self.assertEqual(audit_res.data["logs"][0]["action"], "AUTH_LOGIN_DISCORD")

    @override_settings(DEBUG=True, ALLOW_DEV_AUTH=True)
    def test_non_admin_member_cannot_access_audit_logs(self):
        self.client.post(
            reverse("dev-login"),
            {"nickname": "MemberNormal", "discord_id": "777888999000111222"},
            format="json",
        )
        res = self.client.get(reverse("auth-audit-logs"))
        self.assertEqual(res.status_code, 403)
