from io import BytesIO
from datetime import timedelta
import tempfile
from unittest.mock import MagicMock, patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import DiscordProfile
from .models import ActEvidenceImage, CriminalAct, DiscordChannelConfig, LootItem


def _make_test_image(name: str = "evidencia.png") -> SimpleUploadedFile:
    buf = BytesIO()
    Image.new("RGB", (32, 32), color=(140, 20, 20)).save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


class CriminalActWorkflowTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="discord_563180352911310853", is_staff=True)
        DiscordProfile.objects.create(
            user=self.user,
            discord_id="563180352911310853",
            discord_username="aod_leader",
            nickname="Azazel",
            is_aod_member=True,
            is_nacion_rp_member=True,
            is_aod_admin=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_start_criminal_act_generates_entorno_requires_nicknames_and_starts_timer(self):
        payload = {
            "crime_type": "Banco Estado (Fleeca)",
            "participant_count": 2,
            "participant_nicknames": ["Azazel", "Penumbra"],
            "clothing_color": "Negro y rojo (oficial AOD)",
            "vehicle_model": "Kamacho",
            "vehicle_color": "Negro mate",
            "postal_code": "7050",
            "weapon_caliber": "Medio (con bolso)",
        }
        response = self.client.post(reverse("act-list"), payload, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], CriminalAct.Status.IN_PROGRESS)
        self.assertTrue(response.data["started_at"])
        self.assertIn("/133", response.data["entorno_text"])
        self.assertNotIn("/entorno", response.data["entorno_text"])
        self.assertNotIn("AOD", response.data["entorno_text"])
        self.assertNotIn("Angels of Death", response.data["entorno_text"])
        self.assertIn("Negro y rojo", response.data["entorno_text"])
        self.assertIn("Banco Estado (Fleeca)", response.data["entorno_text"])
        self.assertIn("Medio (con bolso)", response.data["entorno_text"])
        self.assertIn("7050", response.data["entorno_text"])
        self.assertIn("Kamacho", response.data["entorno_text"])
        self.assertIn("/133", response.data["alert_133_text"])
        self.assertNotIn("AOD", response.data["alert_133_text"])
        self.assertIn("Medio (con bolso)", response.data["alert_133_text"])
        self.assertFalse(response.data["alert_133_used"])

    def test_start_guerra_de_bandas_uses_single_133_with_gang_colors_cp_and_police_help(self):
        payload = {
            "crime_type": "Guerra de Bandas",
            "participant_count": 3,
            "participant_nicknames": ["Azazel", "Penumbra", "Clona"],
            "clothing_color": "Rojo",
            "rival_clothing_color": "Azul",
            "vehicle_model": "",
            "vehicle_color": "",
            "postal_code": "5020",
            "weapon_caliber": "Bajo",
        }
        response = self.client.post(reverse("act-list"), payload, format="json")
        self.assertEqual(response.status_code, 201)
        entorno = response.data["entorno_text"]
        self.assertIn("/133 Guerra de Bandas", entorno)
        self.assertIn("CP 5020", entorno)
        self.assertIn("Rojo", entorno)
        self.assertIn("Azul", entorno)
        self.assertIn("fuerzas de orden público para frenar a los delincuentes", entorno)
        self.assertEqual(response.data["alert_133_text"], "")

    def test_live_patch_crime_type_regenerates_entorno_and_preserves_timer(self):
        act = CriminalAct.objects.create(
            created_by=self.user,
            crime_type="Tiendas (24/7)",
            participant_count=2,
            participant_nicknames=["Azazel", "Penumbra"],
            clothing_color="Negro y rojo",
            vehicle_model="Kamacho",
            vehicle_color="Negro",
            postal_code="9046",
            weapon_caliber="Bajo",
        )
        original_started_at = act.started_at
        res = self.client.patch(
            reverse("act-detail", args=[act.id]),
            {"crime_type": "Robo a Casa"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["crime_type"], "Robo a Casa")
        self.assertIn("Robo a Casa", res.data["entorno_text"])
        self.assertIn("/133", res.data["entorno_text"])
        self.assertNotIn("24/7", res.data["entorno_text"])
        act.refresh_from_db()
        self.assertEqual(act.started_at, original_started_at)

    def test_start_criminal_act_rejects_empty_participant_nicknames(self):
        payload = {
            "crime_type": "24/7",
            "participant_count": 2,
            "participant_nicknames": [],
            "clothing_color": "Negro",
            "vehicle_model": "Kuruma",
            "vehicle_color": "Gris",
            "postal_code": "3012",
        }
        response = self.client.post(reverse("act-list"), payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("participant_nicknames", response.data)

    def test_add_update_and_delete_loot_items_during_active_act(self):
        act = CriminalAct.objects.create(
            created_by=self.user,
            crime_type="Extracción de droga",
            participant_count=2,
            participant_nicknames=["Azazel", "Penumbra"],
            clothing_color="Negro",
            vehicle_model="Sandking",
            vehicle_color="Rojo oscuro",
            postal_code="1044",
        )
        add_res = self.client.post(
            reverse("act-loot-list", args=[act.id]),
            {"name": "Coca leaf", "quantity": 65},
            format="json",
        )
        self.assertEqual(add_res.status_code, 201)
        item_id = add_res.data["id"]
        self.assertEqual(LootItem.objects.filter(act=act).count(), 1)

        patch_res = self.client.patch(
            reverse("act-loot-detail", args=[act.id, item_id]),
            {"quantity": 80},
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.data["quantity"], 80)

        del_res = self.client.delete(reverse("act-loot-detail", args=[act.id, item_id]))
        self.assertEqual(del_res.status_code, 204)
        self.assertEqual(LootItem.objects.filter(act=act).count(), 0)

    def test_parallel_alert_133_toggle_records_usage_and_timestamp(self):
        act = CriminalAct.objects.create(
            created_by=self.user,
            crime_type="24/7",
            participant_count=3,
            participant_nicknames=["Azazel", "Penumbra", "Clona"],
            clothing_color="Negro",
            vehicle_model="Dubsta 6x6",
            vehicle_color="Negro",
            postal_code="4020",
        )
        res = self.client.post(
            reverse("act-trigger-133", args=[act.id]),
            {"used": True},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["alert_133_used"])
        self.assertIsNotNone(res.data["alert_133_triggered_at"])
        self.assertIn("/133", res.data["alert_133_text"])
        self.assertIn("abatir", res.data["alert_133_text"].lower())

    def test_finish_act_calculates_duration_dealer_dirty_money_and_formal_bitacora(self):
        started = timezone.now() - timedelta(minutes=12, seconds=30)
        act = CriminalAct.objects.create(
            created_by=self.user,
            crime_type="Banco Fleeca",
            participant_count=2,
            participant_nicknames=["Azazel", "Penumbra"],
            clothing_color="Negro",
            vehicle_model="Kamacho",
            vehicle_color="Negro",
            postal_code="7050",
            started_at=started,
            alert_133_used=True,
            alert_133_triggered_at=started + timedelta(minutes=4),
        )
        LootItem.objects.create(act=act, name="Lingotes de oro", quantity=20)

        finish_payload = {
            "is_successful": True,
            "outcome_reason": CriminalAct.OutcomeReason.GANARON_RINA,
            "police_dip_count": 3,
            "police_pn_count": 1,
            "dealer_unit_payout": 2550000,
            "dealer_quantity": 20,
            "outcome_notes": "Retiro coordinado hacia la guarida sin bajas.",
            "bitacora_style": CriminalAct.BitacoraStyle.OFFICIAL,
        }
        res = self.client.post(
            reverse("act-finish", args=[act.id]),
            finish_payload,
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["status"], CriminalAct.Status.COMPLETED)
        self.assertGreaterEqual(res.data["duration_seconds"], 740)
        self.assertEqual(res.data["dirty_money_total"], 51000000)

        bitacora = res.data["bitacora_text"]
        self.assertIn("BITÁCORA OFICIAL", bitacora)
        self.assertIn("Azazel", bitacora)
        self.assertIn("Penumbra", bitacora)
        self.assertIn("Banco Fleeca", bitacora)
        self.assertIn("CP 7050", bitacora)
        self.assertIn("3 D.I.P.", bitacora)
        self.assertIn("1 P.N.", bitacora)
        self.assertIn("20 Lingotes de oro", bitacora)
        self.assertIn("$51.000.000", bitacora)
        self.assertIn("PROCEDIMIENTO EXITOSO", bitacora)

    def test_upload_evidence_image_attaches_to_act(self):
        act = CriminalAct.objects.create(
            created_by=self.user,
            crime_type="24/7",
            participant_count=1,
            participant_nicknames=["Azazel"],
            clothing_color="Negro",
            vehicle_model="Sultan",
            vehicle_color="Negro",
            postal_code="5001",
        )
        with tempfile.TemporaryDirectory() as tmp_media:
            with override_settings(MEDIA_ROOT=tmp_media):
                res = self.client.post(
                    reverse("act-evidence-upload", args=[act.id]),
                    {"image": _make_test_image(), "caption": "Entrega al dealer"},
                    format="multipart",
                )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["caption"], "Entrega al dealer")
        self.assertTrue(res.data["image_url"])

    def test_finish_act_banner_style_failed_outcome_includes_formal_fields(self):
        act = CriminalAct.objects.create(
            created_by=self.user,
            crime_type="Banco Central",
            participant_count=3,
            participant_nicknames=["Azazel", "Penumbra", "Clona"],
            clothing_color="Negro",
            vehicle_model="Kuruma",
            vehicle_color="Negro",
            postal_code="8020",
        )
        res = self.client.post(
            reverse("act-finish", args=[act.id]),
            {
                "is_successful": False,
                "outcome_reason": CriminalAct.OutcomeReason.RESULTARON_ABATIDOS,
                "police_dip_count": 5,
                "police_pn_count": 2,
                "dealer_unit_payout": 0,
                "dealer_quantity": 0,
                "bitacora_style": CriminalAct.BitacoraStyle.BANNER,
            },
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        bitacora = res.data["bitacora_text"]
        self.assertIn("DERROTA AOD", bitacora)
        self.assertIn("Resultaron abatidos", bitacora)
        self.assertIn("Azazel, Penumbra y Clona", bitacora)
        self.assertIn("DEATH BEFORE DISHONOR", bitacora)

    @patch("operations.discord_publisher.requests.post")
    @override_settings(
        DISCORD_BOT_TOKEN="bot-secret-token",
        DISCORD_AOD_BITACORA_CHANNEL_ID="1509715831066722544",
    )
    def test_retroactive_act_publishes_directly_to_default_bitacora_channel(self, mock_post):
        mock_response = MagicMock()
        mock_response.content = b'{"id": "777777777777777777"}'
        mock_response.json.return_value = {"id": "777777777777777777"}
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        payload = {
            "crime_type": "Tiendas (24/7)",
            "postal_code": "3012",
            "participant_count": 2,
            "participant_nicknames": ["Azazel", "Penumbra"],
            "weapon_caliber": "Bajo",
            "clothing_color": "Negro y rojo",
            "vehicle_model": "Suburban semiblindada",
            "vehicle_color": "Rojo",
            "is_successful": True,
            "outcome_reason": CriminalAct.OutcomeReason.GANARON_RINA,
            "dealer_unit_payout": 2990900,
            "dealer_quantity": 1,
            "publish_to_discord": True,
        }
        res = self.client.post(reverse("act-retroactive-create"), payload, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data["discord_published"])
        self.assertEqual(res.data["discord_message_id"], "777777777777777777")
        self.assertEqual(res.data["dirty_money_total"], 2990900)
        self.assertEqual(res.data["vehicle_model"], "Suburban semiblindada")
        self.assertIn("Suburban semiblindada", res.data["bitacora_text"])
        # Publishes to BOTH La Nación RP Bitácora (1509715831066722544) AND internal AOD Badulaque (1572216669231775777)
        self.assertTrue(res.data["aod_internal_published"])
        self.assertEqual(res.data["aod_internal_channel_id"], "1572216669231775777")
        called_urls = [c.args[0] for c in mock_post.call_args_list]
        self.assertTrue(any("1509715831066722544" in u for u in called_urls))
        self.assertTrue(any("1572216669231775777" in u for u in called_urls))

    def test_retroactive_act_creation_skips_entorno_and_generates_clean_bitacora(self):
        payload = {
            "crime_type": "Extracción de droga",
            "postal_code": "1044",
            "participant_count": 2,
            "participant_nicknames": ["Azazel", "Penumbra"],
            "weapon_caliber": "Bajo",
            "duration_minutes": 14,
            "is_successful": True,
            "outcome_reason": CriminalAct.OutcomeReason.GANARON_RINA,
            "police_dip_count": 2,
            "police_pn_count": 0,
            "dealer_unit_payout": 1994934,
            "dealer_quantity": 1,
            "loot_items": [{"name": "Coca leaf", "quantity": 65}],
            "bitacora_style": CriminalAct.BitacoraStyle.OFFICIAL,
        }
        res = self.client.post(reverse("act-retroactive-create"), payload, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["status"], CriminalAct.Status.COMPLETED)
        self.assertEqual(res.data["duration_seconds"], 840)
        self.assertEqual(res.data["dirty_money_total"], 1994934)
        self.assertEqual(len(res.data["loot_items"]), 1)
        bitacora = res.data["bitacora_text"]
        self.assertIn("Azazel y Penumbra", bitacora)
        self.assertIn("65 Coca leaf", bitacora)
        self.assertIn("$1.994.934", bitacora)
        self.assertNotIn("Vestimenta y vehículo:", bitacora)


class DiscordPublishingAndConfigTests(TestCase):
    def setUp(self):
        self.admin_user = User.objects.create_user(
            username="discord_563180352911310853",
            is_staff=True,
        )
        DiscordProfile.objects.create(
            user=self.admin_user,
            discord_id="563180352911310853",
            discord_username="aod_leader",
            nickname="Azazel",
            is_aod_member=True,
            is_nacion_rp_member=True,
            is_aod_admin=True,
        )
        self.member_user = User.objects.create_user(username="discord_222333444555666777")
        DiscordProfile.objects.create(
            user=self.member_user,
            discord_id="222333444555666777",
            discord_username="penumbra",
            nickname="Penumbra",
            is_aod_member=True,
            is_nacion_rp_member=True,
            is_aod_admin=False,
            highest_role_name="Prospecto",
            has_required_role=True,
        )
        self.client = APIClient()

    def test_channel_config_rejects_non_discord_webhook_url_ssrf(self):
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(
            reverse("discord-channel-list"),
            {
                "name": "Malicioso",
                "server_type": DiscordChannelConfig.ServerType.AOD_INTERNAL,
                "delivery_mode": DiscordChannelConfig.DeliveryMode.WEBHOOK,
                "webhook_url": "http://169.254.169.254/latest/meta-data/",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("webhook_url", res.data)

    def test_channel_config_admin_crud_and_member_webhook_masking(self):
        self.client.force_authenticate(user=self.admin_user)
        valid_webhook = "https://discord.com/api/webhooks/123456789012345678/abcDEF_token-123"
        create_res = self.client.post(
            reverse("discord-channel-list"),
            {
                "name": "Bitácoras AOD",
                "server_type": DiscordChannelConfig.ServerType.AOD_INTERNAL,
                "guild_id": "1572216667205804065",
                "delivery_mode": DiscordChannelConfig.DeliveryMode.WEBHOOK,
                "webhook_url": valid_webhook,
                "is_default": True,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        self.assertEqual(create_res.data["webhook_url"], valid_webhook)

        # Regular member can see the channel to pick it, but webhook secret is masked
        self.client.force_authenticate(user=self.member_user)
        list_res = self.client.get(reverse("discord-channel-list"))
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(len(list_res.data), 1)
        self.assertEqual(list_res.data[0]["webhook_url"], "")
        self.assertTrue(list_res.data[0]["has_webhook"])

        # Regular member cannot create or delete channels
        forbidden_create = self.client.post(
            reverse("discord-channel-list"),
            {
                "name": "Unauthorized",
                "delivery_mode": DiscordChannelConfig.DeliveryMode.WEBHOOK,
                "webhook_url": valid_webhook,
            },
            format="json",
        )
        self.assertEqual(forbidden_create.status_code, 403)

    def test_default_aod_bitacora_channel_is_auto_seeded_when_empty(self):
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.get(reverse("discord-channel-list"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["channel_id"], "1509715831066722544")
        self.assertEqual(res.data[0]["guild_id"], "1491970695306149898")
        self.assertEqual(res.data[0]["server_type"], DiscordChannelConfig.ServerType.NACION_RP)
        self.assertEqual(res.data[0]["delivery_mode"], DiscordChannelConfig.DeliveryMode.BOT)
        self.assertTrue(res.data[0]["is_default"])

    @patch("operations.discord_publisher.requests.post")
    def test_publish_act_via_webhook_with_evidence_image_multipart(self, mock_post):
        mock_response = MagicMock()
        mock_response.content = b'{"id": "987654321098765432"}'
        mock_response.json.return_value = {"id": "987654321098765432"}
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        config = DiscordChannelConfig.objects.create(
            name="Bitácoras AOD",
            server_type=DiscordChannelConfig.ServerType.AOD_INTERNAL,
            guild_id="1572216667205804065",
            delivery_mode=DiscordChannelConfig.DeliveryMode.WEBHOOK,
            webhook_url="https://discord.com/api/webhooks/123456789012345678/abcDEF_token-123",
            is_default=True,
        )
        act = CriminalAct.objects.create(
            created_by=self.admin_user,
            crime_type="24/7",
            participant_count=2,
            participant_nicknames=["Azazel", "Penumbra"],
            clothing_color="Negro",
            vehicle_model="Kamacho",
            vehicle_color="Negro",
            postal_code="4010",
            status=CriminalAct.Status.COMPLETED,
            is_successful=True,
            outcome_reason=CriminalAct.OutcomeReason.ESCAPARON_PERSECUCION,
            dirty_money_total=1994934,
        )

        self.client.force_authenticate(user=self.admin_user)
        with tempfile.TemporaryDirectory() as tmp_media:
            with override_settings(MEDIA_ROOT=tmp_media):
                ActEvidenceImage.objects.create(
                    act=act,
                    image=_make_test_image("botin.png"),
                    caption="Botín en guarida",
                )
                res = self.client.post(
                    reverse("act-publish-discord", args=[act.id]),
                    {"discord_channel_config_id": config.id},
                    format="json",
                )

        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["discord_published"])
        self.assertEqual(res.data["discord_message_id"], "987654321098765432")
        self.assertTrue(mock_post.called)
        call_kwargs = mock_post.call_args.kwargs
        self.assertIn("files", call_kwargs)
        self.assertIn("files[0]", call_kwargs["files"])
        self.assertIn("payload_json", call_kwargs["data"])

    @patch("operations.discord_publisher.requests.post")
    @override_settings(DISCORD_BOT_TOKEN="bot-secret-token")
    def test_send_test_message_via_bot_channel(self, mock_post):
        cache.clear()
        mock_response = MagicMock()
        mock_response.content = b'{"id": "111111111111111111"}'
        mock_response.json.return_value = {"id": "111111111111111111"}
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        config = DiscordChannelConfig.objects.create(
            name="Canal Bot AOD",
            server_type=DiscordChannelConfig.ServerType.AOD_INTERNAL,
            guild_id="1572216667205804065",
            delivery_mode=DiscordChannelConfig.DeliveryMode.BOT,
            channel_id="1572216667205804099",
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(reverse("discord-channel-test", args=[config.id]))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["message_id"], "111111111111111111")
        self.assertEqual(
            mock_post.call_args.kwargs["headers"]["Authorization"],
            "Bot bot-secret-token",
        )
        sent_payload = mock_post.call_args.kwargs["json"]
        self.assertTrue(sent_payload.get("enforce_nonce"))
        self.assertTrue(sent_payload.get("nonce"))

        # Rapid duplicate test call within cooldown must NOT send a second Discord message
        dup_res = self.client.post(reverse("discord-channel-test", args=[config.id]))
        self.assertEqual(dup_res.status_code, 429)
        self.assertEqual(mock_post.call_count, 1)

    @patch("operations.discord_publisher.requests.post")
    @override_settings(DISCORD_BOT_TOKEN="bot-secret-token")
    def test_finish_and_publish_are_idempotent_and_prevent_duplicate_discord_messages(
        self, mock_post
    ):
        cache.clear()
        mock_response = MagicMock()
        mock_response.content = b'{"id": "555555555555555555"}'
        mock_response.json.return_value = {"id": "555555555555555555"}
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        config = DiscordChannelConfig.objects.create(
            name="Bitácora OD 2 AOD",
            server_type=DiscordChannelConfig.ServerType.NACION_RP,
            guild_id="1491970695306149898",
            delivery_mode=DiscordChannelConfig.DeliveryMode.BOT,
            channel_id="1509715831066722544",
            is_default=True,
        )
        act = CriminalAct.objects.create(
            created_by=self.admin_user,
            crime_type="Tiendas (24/7)",
            participant_count=2,
            participant_nicknames=["Azazel", "Penumbra"],
            clothing_color="Negro",
            vehicle_model="Kamacho",
            vehicle_color="Negro",
            postal_code="3012",
        )

        self.client.force_authenticate(user=self.admin_user)
        payload = {
            "is_successful": True,
            "outcome_reason": CriminalAct.OutcomeReason.GANARON_RINA,
            "police_dip_count": 3,
            "police_pn_count": 0,
            "dealer_unit_payout": 1500000,
            "dealer_quantity": 1,
            "publish_to_discord": True,
            "discord_channel_config_id": config.id,
        }

        res1 = self.client.post(reverse("act-finish", args=[act.id]), payload, format="json")
        res2 = self.client.post(reverse("act-finish", args=[act.id]), payload, format="json")
        res3 = self.client.post(
            reverse("act-publish-discord", args=[act.id]),
            {"discord_channel_config_id": config.id},
            format="json",
        )
        self.assertEqual(res1.status_code, 200)
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res3.status_code, 200)
        # 1 message to La Nación RP Bitácora + 1 mirrored message to AOD Internal Badulaque (no duplicates on res2/res3)
        self.assertEqual(mock_post.call_count, 2)
        called_urls = [c.args[0] for c in mock_post.call_args_list]
        self.assertTrue(any("1509715831066722544" in u for u in called_urls))
        self.assertTrue(any("1572216669231775777" in u for u in called_urls))

    def test_resolve_all_13_internal_aod_crime_channels(self):
        from .discord_publisher import resolve_aod_internal_channel

        expected = {
            "Robo a Vehículo": "1572216669231775775",
            "Desguace": "1572216669231775775",
            "ZR": "1572216669231775776",
            "Tiendas (24/7)": "1572216669231775777",
            "Badulaque (24/7)": "1572216669231775777",
            "Licorería": "1572216669231775778",
            "Robo a Casa": "1572216669231775779",
            "Banco Estado (Fleeca)": "1572216669231775780",
            "Joyería": "1572216669231775781",
            "Yate": "1572216669231775782",
            "Containers": "1572216669231775783",
            "Bobcat": "1572216669231775784",
            "Banco Paleto": "1572216669382774815",
            "Banco Central": "1572216669382774816",
            "Secuestro PD": "1572216669382774817",
        }
        for crime_name, channel_id in expected.items():
            resolved = resolve_aod_internal_channel(crime_name)
            self.assertIsNotNone(resolved, f"Missing internal channel for {crime_name}")
            self.assertEqual(resolved[1], channel_id, f"Wrong channel for {crime_name}")

    @patch("operations.discord_publisher.requests.post")
    @override_settings(DISCORD_BOT_TOKEN="bot-secret-token")
    def test_publish_act_only_to_internal_aod_crime_channel_without_duplicating_nacion_rp(
        self, mock_post
    ):
        cache.clear()
        mock_response = MagicMock()
        mock_response.content = b'{"id": "444444444444444444"}'
        mock_response.json.return_value = {"id": "444444444444444444"}
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        act = CriminalAct.objects.create(
            created_by=self.admin_user,
            crime_type="Joyería",
            participant_count=6,
            participant_nicknames=["Azazel"],
            clothing_color="Negro y rojo",
            vehicle_model="Kamacho",
            vehicle_color="Negro",
            postal_code="4020",
            status=CriminalAct.Status.COMPLETED,
            is_successful=True,
            discord_published=True,  # Already published to La Nación RP earlier
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(
            reverse("act-publish-discord", args=[act.id]),
            {"target": "aod_internal", "force_resend": False},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["aod_internal_published"])
        self.assertEqual(res.data["aod_internal_channel_id"], "1572216669231775781")
        self.assertEqual(mock_post.call_count, 1)
        self.assertIn("1572216669231775781", mock_post.call_args.args[0])

    @patch("operations.discord_publisher.requests.post")
    @override_settings(DISCORD_BOT_TOKEN="bot-secret-token")
    def test_in_flight_db_lock_skips_concurrent_discord_publish(self, mock_post):
        cache.clear()
        config = DiscordChannelConfig.objects.create(
            name="Bitácora OD 2 AOD",
            server_type=DiscordChannelConfig.ServerType.NACION_RP,
            guild_id="1491970695306149898",
            delivery_mode=DiscordChannelConfig.DeliveryMode.BOT,
            channel_id="1509715831066722544",
            is_default=True,
        )
        act = CriminalAct.objects.create(
            created_by=self.admin_user,
            crime_type="Tiendas (24/7)",
            participant_count=1,
            participant_nicknames=["Azazel"],
            clothing_color="Negro",
            vehicle_model="Kamacho",
            vehicle_color="Negro",
            postal_code="3012",
            status=CriminalAct.Status.COMPLETED,
            is_successful=True,
            discord_publishing=True,
        )
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(
            reverse("act-publish-discord", args=[act.id]),
            {"discord_channel_config_id": config.id, "force_resend": True},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(mock_post.call_count, 0)


class BusinessStoryTests(TestCase):
    def setUp(self):
        self.admin_user = User.objects.create_user(
            username="discord_563180352911310853",
            is_staff=True,
        )
        DiscordProfile.objects.create(
            user=self.admin_user,
            discord_id="563180352911310853",
            discord_username="aod_leader",
            nickname="Azazel",
            is_aod_member=True,
            is_aod_admin=True,
        )
        self.member_a = User.objects.create_user(username="discord_111111111111111111")
        DiscordProfile.objects.create(
            user=self.member_a,
            discord_id="111111111111111111",
            discord_username="penumbra",
            nickname="Penumbra",
            is_aod_member=True,
            is_aod_admin=False,
            highest_role_name="Prospecto",
            has_required_role=True,
        )
        self.member_b = User.objects.create_user(username="discord_222222222222222222")
        DiscordProfile.objects.create(
            user=self.member_b,
            discord_id="222222222222222222",
            discord_username="clona",
            nickname="Clona",
            is_aod_member=True,
            is_aod_admin=False,
            highest_role_name="Full Patch",
            has_required_role=True,
        )
        self.client = APIClient()

    def test_create_search_and_permission_guards_on_business_stories(self):
        self.client.force_authenticate(user=self.member_a)
        create_res = self.client.post(
            reverse("story-list"),
            {
                "contact_name": "El Turco",
                "contact_phone": "",  # Optional phone allowed
                "contact_affiliation": "Independiente",
                "deal_type": "VENTA",
                "items_summary": "Aprox. 80 de coca leaf y 1 pistola",
                "approx_amount": "$2.200.000",
                "story_text": "Se realizó el trato en zona norte sin novedades. Buen trato y discreto.",
                "trust_level": "CONFIABLE",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        story_id = create_res.data["id"]
        self.assertEqual(create_res.data["member_nickname"], "Penumbra")
        self.assertEqual(create_res.data["contact_phone"], "")

        # Search by contact or sold items
        search_res = self.client.get(reverse("story-list"), {"search": "coca leaf"})
        self.assertEqual(search_res.status_code, 200)
        self.assertEqual(len(search_res.data), 1)

        # Other non-admin member can view but cannot edit or delete
        self.client.force_authenticate(user=self.member_b)
        self.assertEqual(
            self.client.patch(
                reverse("story-detail", args=[story_id]),
                {"contact_phone": "555-0199"},
                format="json",
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(reverse("story-detail", args=[story_id])).status_code,
            403,
        )

        # Author can update optional phone number
        self.client.force_authenticate(user=self.member_a)
        patch_res = self.client.patch(
            reverse("story-detail", args=[story_id]),
            {"contact_phone": "555-8821"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.data["contact_phone"], "555-8821")

        # Author can upload multiple photos and list them; other non-admin cannot
        with tempfile.TemporaryDirectory() as tmp_media:
            with override_settings(MEDIA_ROOT=tmp_media):
                up1 = self.client.post(
                    reverse("story-image-upload", args=[story_id]),
                    {"image": _make_test_image("armas1.png"), "caption": "Entrega 1"},
                    format="multipart",
                )
                up2 = self.client.post(
                    reverse("story-image-upload", args=[story_id]),
                    {"image": _make_test_image("armas2.png"), "caption": "Entrega 2"},
                    format="multipart",
                )
                self.assertEqual(up1.status_code, 201)
                self.assertEqual(up2.status_code, 201)
                img1_id = up1.data["id"]

                list_res = self.client.get(reverse("story-list"))
                self.assertEqual(len(list_res.data[0]["images"]), 2)

                self.client.force_authenticate(user=self.member_b)
                self.assertEqual(
                    self.client.post(
                        reverse("story-image-upload", args=[story_id]),
                        {"image": _make_test_image("hack.png")},
                        format="multipart",
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    self.client.delete(
                        reverse("story-image-delete", args=[story_id, img1_id])
                    ).status_code,
                    403,
                )

                self.client.force_authenticate(user=self.member_a)
                self.assertEqual(
                    self.client.delete(
                        reverse("story-image-delete", args=[story_id, img1_id])
                    ).status_code,
                    204,
                )

        # Admin can delete
        self.client.force_authenticate(user=self.admin_user)
        del_res = self.client.delete(reverse("story-detail", args=[story_id]))
        self.assertEqual(del_res.status_code, 204)

    @patch("operations.discord_publisher.requests.post")
    @override_settings(
        DISCORD_BOT_TOKEN="bot-secret-token",
        DISCORD_AOD_HISTORIA_CHANNEL_ID="1491970696446742562",
    )
    def test_publish_and_retry_business_story_to_historia_channel_with_photos(self, mock_post):
        cache.clear()
        mock_response = MagicMock()
        mock_response.content = b'{"id": "888888888888888888"}'
        mock_response.json.return_value = {"id": "888888888888888888"}
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        self.client.force_authenticate(user=self.member_a)
        create_res = self.client.post(
            reverse("story-list"),
            {
                "contact_name": "Black",
                "contact_affiliation": "Legal",
                "deal_type": "VENTA",
                "items_summary": "7 pistolas y 6 chalecos limpios",
                "approx_amount": "15000000",
                "story_text": "El contacto vende de manera limpia con cara tapada.",
                "trust_level": "CONFIABLE",
            },
            format="json",
        )
        story_id = create_res.data["id"]

        with tempfile.TemporaryDirectory() as tmp_media:
            with override_settings(MEDIA_ROOT=tmp_media):
                self.client.post(
                    reverse("story-image-upload", args=[story_id]),
                    {"image": _make_test_image("pistolas.png")},
                    format="multipart",
                )
                pub_res = self.client.post(
                    reverse("story-publish-discord", args=[story_id]),
                    {"force_resend": False},
                    format="json",
                )

        self.assertEqual(pub_res.status_code, 200)
        self.assertTrue(pub_res.data["discord_published"])
        self.assertEqual(pub_res.data["discord_message_id"], "888888888888888888")
        self.assertIn("1491970696446742562", mock_post.call_args.args[0])
        self.assertIn("files[0]", mock_post.call_args.kwargs["files"])

        # Can also publish to Bitácora channel (1509715831066722544) on demand
        with override_settings(DISCORD_AOD_BITACORA_CHANNEL_ID="1509715831066722544"):
            pub_bitacora = self.client.post(
                reverse("story-publish-discord", args=[story_id]),
                {"target": "bitacora", "force_resend": True},
                format="json",
            )
        self.assertEqual(pub_bitacora.status_code, 200)
        self.assertIn("1509715831066722544", mock_post.call_args.args[0])

    def test_sensitive_fields_are_encrypted_at_rest_in_database(self):
        from django.db import connection
        from .models import BusinessStory

        self.client.force_authenticate(user=self.admin_user)
        webhook_secret = "https://discord.com/api/webhooks/123456789012345678/super-secret-token"
        cfg = DiscordChannelConfig.objects.create(
            name="Canal Cifrado",
            server_type=DiscordChannelConfig.ServerType.AOD_INTERNAL,
            delivery_mode=DiscordChannelConfig.DeliveryMode.WEBHOOK,
            webhook_url=webhook_secret,
        )
        story = BusinessStory.objects.create(
            created_by=self.admin_user,
            member_nickname="Azazel",
            contact_name="Contacto X",
            contact_phone="555-0199",
            items_summary="Armas largas",
            story_text="Trato confidencial en el puerto.",
        )

        # Raw SQL must contain Fernet ciphertext, never plaintext
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT webhook_url FROM operations_discordchannelconfig WHERE id = %s",
                [cfg.pk],
            )
            raw_webhook = cursor.fetchone()[0]
            cursor.execute(
                "SELECT contact_phone, story_text FROM operations_businessstory WHERE id = %s",
                [story.pk],
            )
            raw_phone, raw_story = cursor.fetchone()

        self.assertTrue(raw_webhook.startswith("enc::v1::"))
        self.assertNotIn("super-secret-token", raw_webhook)
        self.assertTrue(raw_phone.startswith("enc::v1::"))
        self.assertNotIn("555-0199", raw_phone)
        self.assertTrue(raw_story.startswith("enc::v1::"))
        self.assertNotIn("Trato confidencial", raw_story)

        # ORM transparently decrypts the values
        cfg.refresh_from_db()
        story.refresh_from_db()
        self.assertEqual(cfg.webhook_url, webhook_secret)
        self.assertEqual(story.contact_phone, "555-0199")
        self.assertEqual(story.story_text, "Trato confidencial en el puerto.")

    def test_invalid_or_spoofed_image_upload_is_rejected(self):
        self.client.force_authenticate(user=self.member_a)
        create_res = self.client.post(
            reverse("story-list"),
            {
                "contact_name": "Test",
                "deal_type": "VENTA",
                "items_summary": "Item",
                "story_text": "Relato válido.",
            },
            format="json",
        )
        story_id = create_res.data["id"]
        fake_img = SimpleUploadedFile(
            "malicious.png",
            b"<script>alert('xss')</script>",
            content_type="image/png",
        )
        res = self.client.post(
            reverse("story-image-upload", args=[story_id]),
            {"image": fake_img},
            format="multipart",
        )
        self.assertEqual(res.status_code, 400)

    def test_operation_code_mid_crime_vehicle_member_edit_and_story_link(self):
        self.client.force_authenticate(user=self.admin_user)
        start_res = self.client.post(
            reverse("act-list"),
            {
                "crime_type": "Tiendas (24/7)",
                "participant_count": 2,
                "participant_nicknames": ["Azazel", "Penumbra"],
                "clothing_color": "Negro y rojo",
                "vehicle_model": "Sultan",
                "vehicle_color": "Negro",
                "postal_code": "7050",
                "weapon_caliber": "Bajo",
            },
            format="json",
        )
        self.assertEqual(start_res.status_code, 201)
        act_id = start_res.data["id"]
        op_code = start_res.data["operation_code"]
        self.assertEqual(op_code, f"AOD-{act_id:03d}")

        # Mid-crime change of vehicle + added participant
        patch_res = self.client.patch(
            reverse("act-detail", args=[act_id]),
            {
                "vehicle_model": "Kamacho",
                "vehicle_color": "Rojo oscuro",
                "participant_nicknames": ["Azazel", "Penumbra", "Clona"],
                "participant_count": 3,
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.data["vehicle_model"], "Kamacho")
        self.assertEqual(patch_res.data["participant_count"], 3)
        self.assertIn("Kamacho", patch_res.data["entorno_text"])
        self.assertIn("3 sujetos", patch_res.data["entorno_text"])

        # Finish and then edit completed act in History (full CRUD update)
        self.client.post(
            reverse("act-finish", args=[act_id]),
            {
                "is_successful": True,
                "outcome_reason": "ESCAPARON_PERSECUCION",
                "outcome_notes": "Retirada inicial",
                "police_dip_count": 2,
                "police_pn_count": 0,
                "dealer_unit_payout": 1500000,
                "dealer_quantity": 1,
                "dirty_money_total": 1500000,
                "bitacora_style": "OFFICIAL",
                "publish_to_discord": False,
            },
            format="json",
        )
        edit_done = self.client.patch(
            reverse("act-detail", args=[act_id]),
            {"dirty_money_total": 1950000, "outcome_notes": "Ajuste posterior al conteo"},
            format="json",
        )
        self.assertEqual(edit_done.status_code, 200)
        self.assertEqual(edit_done.data["dirty_money_total"], 1950000)
        self.assertIn(op_code, edit_done.data["bitacora_text"])
        self.assertIn("$1.950.000", edit_done.data["bitacora_text"])

        # Link BusinessStory to the operation code and verify search by code
        story_res = self.client.post(
            reverse("story-list"),
            {
                "related_act_code": op_code.lower(),
                "contact_name": "Dealer Norte",
                "deal_type": "VENTA",
                "items_summary": "Venta de botín",
                "story_text": "Se liquidó lo obtenido del robo.",
            },
            format="json",
        )
        self.assertEqual(story_res.status_code, 201)
        self.assertEqual(story_res.data["related_act_code"], op_code)

        search_acts = self.client.get(reverse("act-list"), {"search": op_code})
        self.assertEqual(len(search_acts.data), 1)
        self.assertEqual(search_acts.data[0]["operation_code"], op_code)

        search_stories = self.client.get(reverse("story-list"), {"search": op_code})
        self.assertEqual(len(search_stories.data), 1)
        self.assertEqual(search_stories.data[0]["related_act_code"], op_code)
