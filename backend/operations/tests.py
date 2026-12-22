from io import BytesIO
from datetime import timedelta
import tempfile

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import DiscordProfile
from .models import CriminalAct, LootItem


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
            "crime_type": "Banco Fleeca",
            "participant_count": 2,
            "participant_nicknames": ["Azazel", "Penumbra"],
            "clothing_color": "Negro y rojo",
            "vehicle_model": "Kamacho",
            "vehicle_color": "Negro mate",
            "postal_code": "7050",
        }
        response = self.client.post(reverse("act-list"), payload, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], CriminalAct.Status.IN_PROGRESS)
        self.assertTrue(response.data["started_at"])
        self.assertIn("/entorno", response.data["entorno_text"])
        self.assertIn("Banco Fleeca", response.data["entorno_text"])
        self.assertIn("7050", response.data["entorno_text"])
        self.assertIn("Kamacho", response.data["entorno_text"])
        self.assertIn("/133", response.data["alert_133_text"])
        self.assertFalse(response.data["alert_133_used"])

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
