from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from .models import DiscordProfile
from .services import AOD_MEMBERS_CACHE_KEY, AOD_ROLES_CACHE_KEY

SAMPLE_GUILD_ROLES = [
    {"id": "r_pres", "name": "Presidente", "position": 10, "color": "#c81e2b", "managed": False},
    {"id": "r_full", "name": "Full Patch", "position": 6, "color": "#d4a44e", "managed": False},
    {"id": "r_prosp", "name": "Prospecto", "position": 3, "color": "#22c55e", "managed": False},
    {"id": "r_visit", "name": "Visita", "position": 1, "color": "#94a3b8", "managed": False},
    {"id": "r_bot", "name": "AOD Bot", "position": 9, "color": "", "managed": True},
]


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

    @patch("accounts.views.DiscordGuildService.fetch_aod_guild_roles")
    @patch("accounts.views.DiscordGuildService.fetch_aod_member_record")
    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_pops_state_prevents_replay_and_grants_non_admin_member(
        self, mock_exchange, mock_user, mock_guilds, mock_record, mock_roles
    ):
        mock_exchange.return_value = "token-member"
        mock_user.return_value = {
            "id": "222333444555666777",
            "username": "penumbra_rp",
            "global_name": "Penumbra",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]
        mock_record.return_value = {
            "in_guild": True,
            "nick": "AOD | Penumbra",
            "role_ids": ["r_prosp"],
        }
        mock_roles.return_value = SAMPLE_GUILD_ROLES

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
        self.assertTrue(profile.has_required_role)
        self.assertEqual(profile.highest_role_name, "Prospecto")
        self.assertFalse(profile.is_aod_admin)
        self.assertFalse(profile.user.is_staff)

        replay = self.client.get(
            reverse("discord-callback"),
            {"code": "code-1", "state": "one-time-state"},
        )
        self.assertEqual(replay.status_code, 302)
        self.assertIn("auth_error=invalid_oauth_state", replay["Location"])

    @patch("accounts.views.DiscordGuildService.fetch_aod_guild_roles")
    @patch("accounts.views.DiscordGuildService.fetch_aod_member_record")
    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_admin_revocation_clears_is_staff_on_relogin(
        self, mock_exchange, mock_user, mock_guilds, mock_record, mock_roles
    ):
        mock_exchange.return_value = "token-owner"
        mock_user.return_value = {
            "id": "563180352911310853",
            "username": "aod_leader",
            "global_name": "Azazel",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]
        mock_record.return_value = {
            "in_guild": True,
            "nick": "Azazel",
            "role_ids": ["r_full"],
        }
        mock_roles.return_value = SAMPLE_GUILD_ROLES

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
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 401)
        self.assertEqual(self.client.patch(reverse("auth-me"), {"nickname": "X"}).status_code, 401)
        self.assertEqual(self.client.get(reverse("auth-members")).status_code, 401)

    @patch("accounts.services.requests.get")
    @override_settings(
        DEBUG=True,
        ALLOW_DEV_AUTH=True,
        DISCORD_BOT_TOKEN="bot-token-test",
        DISCORD_AOD_GUILD_ID="1572216667205804065",
    )
    def test_member_directory_fetches_all_aod_guild_members_excluding_bots(self, mock_get):
        cache.delete(AOD_MEMBERS_CACHE_KEY)
        cache.delete(AOD_ROLES_CACHE_KEY)
        self.client.post(
            reverse("dev-login"),
            {"nickname": "Azazel", "discord_id": "563180352911310853"},
            format="json",
        )

        roles_resp = MagicMock(status_code=200, ok=True)
        roles_resp.json.return_value = [
            {"id": "r_pres", "name": "Presidente", "position": 10, "color": 0xC81E2B, "managed": False},
            {"id": "r_prosp", "name": "Prospecto", "position": 3, "color": 0x22C55E, "managed": False},
        ]

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.ok = True
        mock_resp.json.return_value = [
            {
                "nick": "blvck_w0lf",
                "roles": ["r_pres"],
                "user": {
                    "id": "563180352911310853",
                    "username": "wolf_user",
                    "global_name": "Wolf",
                    "avatar": None,
                },
            },
            {
                "nick": None,
                "roles": ["r_prosp"],
                "user": {
                    "id": "333444555666777888",
                    "username": "penumbra_rp",
                    "global_name": "Penumbra",
                    "avatar": None,
                },
            },
            {
                "nick": "Visitante Sin Rol",
                "roles": [],
                "user": {
                    "id": "444555666777888999",
                    "username": "visitor_no_role",
                    "global_name": "Visitor",
                    "avatar": None,
                },
            },
            {
                "nick": "AOD Bot",
                "roles": [],
                "user": {
                    "id": "999888777666555444",
                    "username": "aod_bot",
                    "bot": True,
                },
            },
        ]
        mock_get.side_effect = [roles_resp, mock_resp]

        res = self.client.get(reverse("auth-members"), {"refresh": "1"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["source"], "discord_guild")
        self.assertTrue(res.data["bot_configured"])
        self.assertEqual(res.data["warning"], "")
        ids = [m["discord_id"] for m in res.data["members"]]
        self.assertIn("563180352911310853", ids)
        self.assertIn("333444555666777888", ids)
        self.assertNotIn("444555666777888999", ids)  # Roleless visitor excluded
        self.assertNotIn("999888777666555444", ids)
        restricted_ids = [m["discord_id"] for m in res.data["restricted_members"]]
        self.assertIn("444555666777888999", restricted_ids)
        role_names = [r["name"] for r in res.data["roles"]]
        self.assertIn("Presidente", role_names)
        self.assertIn("Prospecto", role_names)
        # Server nickname & highest role from Angels of Death Discord
        leader_entry = next(
            m for m in res.data["members"] if m["discord_id"] == "563180352911310853"
        )
        self.assertEqual(leader_entry["display_nickname"], "blvck_w0lf")
        self.assertEqual(leader_entry["highest_role_name"], "Presidente")

        # CurrentUserView (/api/auth/me/) also reflects the AOD server nickname & role
        me_res = self.client.get(reverse("auth-me"))
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.data["display_nickname"], "blvck_w0lf")
        self.assertEqual(me_res.data["highest_role_name"], "Presidente")

    @patch("accounts.views.DiscordGuildService.fetch_aod_guild_roles")
    @patch("accounts.views.DiscordGuildService.fetch_aod_member_record")
    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_uses_aod_server_nickname_instead_of_discord_username(
        self, mock_exchange, mock_user, mock_guilds, mock_record, mock_roles
    ):
        mock_exchange.return_value = "token-member"
        mock_user.return_value = {
            "id": "563180352911310853",
            "username": "blvck_w0lf",
            "global_name": "blvck_w0lf",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]
        mock_record.return_value = {
            "in_guild": True,
            "nick": "AOD | Azazel",
            "role_ids": ["r_pres"],
        }
        mock_roles.return_value = SAMPLE_GUILD_ROLES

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
        self.assertEqual(profile.highest_role_name, "Presidente")

    @patch("accounts.services.requests.get")
    @override_settings(
        DEBUG=True,
        ALLOW_DEV_AUTH=True,
        DISCORD_BOT_TOKEN="bot-token-test",
        DISCORD_AOD_GUILD_ID="1572216667205804065",
    )
    def test_member_directory_handles_missing_server_members_intent_gracefully(self, mock_get):
        cache.delete(AOD_MEMBERS_CACHE_KEY)
        cache.delete(AOD_ROLES_CACHE_KEY)
        self.client.post(
            reverse("dev-login"),
            {"nickname": "Azazel", "discord_id": "563180352911310853"},
            format="json",
        )

        roles_resp = MagicMock(status_code=200, ok=True)
        roles_resp.json.return_value = []
        mock_resp = MagicMock()
        mock_resp.status_code = 403
        mock_resp.ok = False
        mock_resp.json.return_value = {"code": 50001, "message": "Missing Access"}
        mock_guilds_resp = MagicMock()
        mock_guilds_resp.ok = True
        mock_guilds_resp.json.return_value = [
            {"id": "1572216667205804065", "name": "Angels of Death MC"}
        ]
        mock_get.side_effect = [roles_resp, mock_resp, mock_guilds_resp]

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
        cache.delete(AOD_ROLES_CACHE_KEY)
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
        roles_resp = MagicMock(ok=True, status_code=200)
        roles_resp.json.return_value = [
            {"id": "r_pres", "name": "Presidente", "position": 10, "color": 0xC81E2B, "managed": False},
            {"id": "r_prosp", "name": "Prospecto", "position": 3, "color": 0x22C55E, "managed": False},
            {"id": "r_visit", "name": "Visita", "position": 1, "color": 0, "managed": False},
        ]
        members_resp = MagicMock(ok=True, status_code=200)
        members_resp.json.return_value = [
            {"nick": "Azazel", "roles": ["r_pres"], "user": {"id": "10", "username": "azazel"}},
            {"nick": "Penumbra", "roles": ["r_prosp"], "user": {"id": "11", "username": "penumbra"}},
        ]
        ch1_resp = MagicMock(ok=True, status_code=200, content=b'{"name":"bitacora","type":0,"guild_id":"1491970695306149898"}')
        ch1_resp.json.return_value = {"name": "bitacora", "type": 0, "guild_id": "1491970695306149898"}
        ch2_resp = MagicMock(ok=True, status_code=200, content=b'{"name":"historia","type":0,"guild_id":"1491970695306149898"}')
        ch2_resp.json.return_value = {"name": "historia", "type": 0, "guild_id": "1491970695306149898"}
        mock_get.side_effect = [me_resp, guilds_resp, roles_resp, members_resp, ch1_resp, ch2_resp]

        res = self.client.get(reverse("discord-bot-status"))
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["token_valid"])
        self.assertTrue(res.data["in_aod_guild"])
        self.assertTrue(res.data["members_intent_ok"])
        self.assertEqual(res.data["members_count"], 2)
        self.assertEqual(res.data["min_role_matched"]["name"], "Prospecto")
        self.assertEqual(res.data["roles_count"], 3)
        # Ensure 'Bot ' prefix and quotes were stripped before sending Authorization header
        sent_auth = mock_get.call_args_list[0].kwargs["headers"]["Authorization"]
        self.assertEqual(sent_auth, "Bot clean-token-xyz")

    @patch("accounts.views.DiscordGuildService.fetch_aod_guild_roles")
    @patch("accounts.views.DiscordGuildService.fetch_aod_member_record")
    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_sole_owner_is_admin_and_removed_co_admin_is_revoked(
        self, mock_exchange, mock_user, mock_guilds, mock_record, mock_roles
    ):
        mock_roles.return_value = SAMPLE_GUILD_ROLES

        # 1. Former second admin (1095390976446578829) logs in -> NO LONGER admin
        mock_exchange.return_value = "token-former-admin"
        mock_user.return_value = {
            "id": "1095390976446578829",
            "username": "co_leader_aod",
            "global_name": "CoLeader",
            "avatar": None,
        }
        mock_guilds.return_value = [{"id": "1572216667205804065"}]
        mock_record.return_value = {
            "in_guild": True,
            "nick": "CoLeader",
            "role_ids": ["r_full"],
        }

        session = self.client.session
        session["discord_oauth_state"] = "state-former"
        session.save()
        res = self.client.get(
            reverse("discord-callback"),
            {"code": "good-code", "state": "state-former"},
        )
        self.assertEqual(res.status_code, 302)
        self.assertNotIn("auth_error", res["Location"])

        former = DiscordProfile.objects.get(discord_id="1095390976446578829")
        self.assertFalse(former.is_aod_admin)
        self.assertFalse(former.user.is_staff)
        self.assertFalse(former.user.is_superuser)
        self.assertTrue(former.has_required_role)
        self.assertEqual(self.client.get(reverse("auth-audit-logs")).status_code, 403)

        # Even if stale DB flags had is_aod_admin=True & is_superuser=True, IsAODAdmin immediately revokes them
        former.is_aod_admin = True
        former.save(update_fields=["is_aod_admin"])
        former.user.is_staff = True
        former.user.is_superuser = True
        former.user.save(update_fields=["is_staff", "is_superuser"])
        self.assertEqual(self.client.get(reverse("auth-audit-logs")).status_code, 403)
        former.refresh_from_db()
        former.user.refresh_from_db()
        self.assertFalse(former.is_aod_admin)
        self.assertFalse(former.user.is_superuser)

        # 2. Sole owner (563180352911310853) logs in -> full admin + superuser + audit logs
        owner_client = APIClient()
        mock_exchange.return_value = "token-owner"
        mock_user.return_value = {
            "id": "563180352911310853",
            "username": "blvck_w0lf",
            "global_name": "Azazel",
            "avatar": None,
        }
        mock_record.return_value = {
            "in_guild": True,
            "nick": "Azazel",
            "role_ids": ["r_pres"],
        }
        owner_session = owner_client.session
        owner_session["discord_oauth_state"] = "state-owner"
        owner_session.save()
        owner_res = owner_client.get(
            reverse("discord-callback"),
            {"code": "good-code", "state": "state-owner"},
        )
        self.assertEqual(owner_res.status_code, 302)
        audit_res = owner_client.get(reverse("auth-audit-logs"))
        self.assertEqual(audit_res.status_code, 200)
        self.assertEqual(audit_res.data["admin_ids"], ["563180352911310853"])

    @patch("accounts.views.DiscordGuildService.fetch_aod_guild_roles")
    @patch("accounts.views.DiscordGuildService.fetch_aod_member_record")
    @patch("accounts.views.DiscordOAuthService.fetch_guilds")
    @patch("accounts.views.DiscordOAuthService.fetch_user")
    @patch("accounts.views.DiscordOAuthService.exchange_code")
    def test_discord_callback_blocks_member_without_roles_or_below_prospecto(
        self, mock_exchange, mock_user, mock_guilds, mock_record, mock_roles
    ):
        mock_roles.return_value = SAMPLE_GUILD_ROLES
        mock_guilds.return_value = [{"id": "1572216667205804065"}]

        # Case 1: Member in AOD guild with ZERO roles
        mock_exchange.return_value = "tok-norole"
        mock_user.return_value = {
            "id": "888000111222333444",
            "username": "sin_rol",
            "global_name": "SinRol",
            "avatar": None,
        }
        mock_record.return_value = {"in_guild": True, "nick": "SinRol", "role_ids": []}
        session = self.client.session
        session["discord_oauth_state"] = "st-norole"
        session.save()
        res_no_role = self.client.get(
            reverse("discord-callback"),
            {"code": "c1", "state": "st-norole"},
        )
        self.assertEqual(res_no_role.status_code, 302)
        self.assertIn("auth_error=missing_aod_role", res_no_role["Location"])
        self.assertFalse(DiscordProfile.objects.filter(discord_id="888000111222333444").exists())

        # Case 2: Member with role below Prospecto ("Visita", position 1 < 3)
        mock_exchange.return_value = "tok-visita"
        mock_user.return_value = {
            "id": "888000111222333555",
            "username": "visita_rp",
            "global_name": "Visita",
            "avatar": None,
        }
        mock_record.return_value = {"in_guild": True, "nick": "Visita", "role_ids": ["r_visit"]}
        session = self.client.session
        session["discord_oauth_state"] = "st-visita"
        session.save()
        res_below = self.client.get(
            reverse("discord-callback"),
            {"code": "c2", "state": "st-visita"},
        )
        self.assertEqual(res_below.status_code, 302)
        self.assertIn("auth_error=role_below_prospecto", res_below["Location"])

        # Case 3: Member with Prospecto role (position 3 >= 3) -> ALLOWED
        mock_exchange.return_value = "tok-prosp"
        mock_user.return_value = {
            "id": "888000111222333666",
            "username": "nuevo_prospecto",
            "global_name": "NuevoProsp",
            "avatar": None,
        }
        mock_record.return_value = {"in_guild": True, "nick": "Prospecto1", "role_ids": ["r_prosp"]}
        session = self.client.session
        session["discord_oauth_state"] = "st-prosp"
        session.save()
        res_ok = self.client.get(
            reverse("discord-callback"),
            {"code": "c3", "state": "st-prosp"},
        )
        self.assertEqual(res_ok.status_code, 302)
        self.assertNotIn("auth_error", res_ok["Location"])
        prof = DiscordProfile.objects.get(discord_id="888000111222333666")
        self.assertTrue(prof.has_required_role)
        self.assertEqual(prof.highest_role_name, "Prospecto")

    @patch("accounts.views.DiscordGuildService.fetch_aod_guild_roles")
    @patch("accounts.views.DiscordGuildService.fetch_aod_member_record")
    @override_settings(
        DEBUG=True,
        ALLOW_DEV_AUTH=True,
        DISCORD_BOT_TOKEN="bot-token-test",
        DISCORD_AOD_GUILD_ID="1572216667205804065",
    )
    def test_active_session_revoked_when_member_loses_prospecto_role(
        self, mock_record, mock_roles
    ):
        self.client.post(
            reverse("dev-login"),
            {"nickname": "ExProspecto", "discord_id": "777000111222333444"},
            format="json",
        )
        mock_roles.return_value = SAMPLE_GUILD_ROLES
        mock_record.return_value = {"in_guild": True, "nick": "ExProspecto", "role_ids": []}

        me_res = self.client.get(reverse("auth-me"))
        self.assertEqual(me_res.status_code, 403)
        self.assertEqual(me_res.data["code"], "missing_aod_role")

        # Subsequent authenticated calls are also rejected (user logged out & JWT cleared)
        self.assertIn(self.client.get(reverse("auth-members")).status_code, (401, 403))

    @override_settings(DEBUG=True, ALLOW_DEV_AUTH=True)
    def test_jwt_httponly_cookies_rotation_blacklist_and_security_headers(self):
        login_res = self.client.post(
            reverse("dev-login"),
            {"nickname": "Azazel", "discord_id": "563180352911310853"},
            format="json",
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertIn("aod_access_token", login_res.cookies)
        self.assertIn("aod_refresh_token", login_res.cookies)
        self.assertTrue(login_res.cookies["aod_access_token"]["httponly"])
        self.assertTrue(login_res.cookies["aod_refresh_token"]["httponly"])
        self.assertEqual(login_res.cookies["aod_refresh_token"]["path"], "/api/auth/")
        # Security headers present on /api/ responses
        self.assertEqual(login_res["X-Content-Type-Options"], "nosniff")
        self.assertEqual(login_res["X-Frame-Options"], "DENY")
        self.assertIn("no-store", login_res["Cache-Control"])
        self.assertIn("Permissions-Policy", login_res)

        first_access = login_res.cookies["aod_access_token"].value
        first_refresh = login_res.cookies["aod_refresh_token"].value

        # Bearer JWT authentication works independently without session cookies
        bearer_client = APIClient()
        bearer_res = bearer_client.get(
            reverse("auth-me"),
            HTTP_AUTHORIZATION=f"Bearer {first_access}",
        )
        self.assertEqual(bearer_res.status_code, 200)
        self.assertEqual(bearer_res.data["discord_id"], "563180352911310853")

        # Refresh rotates token and blacklists the old refresh token
        refresh_res = self.client.post(reverse("token-refresh"))
        self.assertEqual(refresh_res.status_code, 200)
        new_refresh = refresh_res.cookies["aod_refresh_token"].value
        self.assertNotEqual(new_refresh, first_refresh)

        # Replaying the old refresh token MUST fail (blacklisted)
        replay_client = APIClient()
        replay_res = replay_client.post(
            reverse("token-refresh"),
            {"refresh": first_refresh},
            format="json",
        )
        self.assertEqual(replay_res.status_code, 401)

        # Logout blacklists the current refresh token and clears cookies
        logout_res = self.client.post(reverse("auth-logout"))
        self.assertEqual(logout_res.status_code, 200)
        replay_after_logout = replay_client.post(
            reverse("token-refresh"),
            {"refresh": new_refresh},
            format="json",
        )
        self.assertEqual(replay_after_logout.status_code, 401)

    @override_settings(DEBUG=True, ALLOW_DEV_AUTH=True)
    def test_non_admin_member_cannot_access_audit_logs(self):
        self.client.post(
            reverse("dev-login"),
            {"nickname": "MemberNormal", "discord_id": "777888999000111222"},
            format="json",
        )
        res = self.client.get(reverse("auth-audit-logs"))
        self.assertEqual(res.status_code, 403)
