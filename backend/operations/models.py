from django.conf import settings
from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone

from config.encryption import EncryptedCharField, EncryptedTextField, EncryptedURLField


class DiscordChannelConfig(models.Model):
    class ServerType(models.TextChoices):
        AOD_INTERNAL = "AOD_INTERNAL", "Angels of Death (Interno)"
        NACION_RP = "NACION_RP", "La Nación Roleplay"
        CUSTOM = "CUSTOM", "Otro servidor"

    class DeliveryMode(models.TextChoices):
        WEBHOOK = "WEBHOOK", "Webhook de Discord"
        BOT = "BOT", "Bot de Discord (Channel ID)"

    name = models.CharField(max_length=120)
    server_type = models.CharField(
        max_length=20,
        choices=ServerType.choices,
        default=ServerType.AOD_INTERNAL,
    )
    guild_id = models.CharField(
        max_length=32,
        default="1572216667205804065",
        blank=True,
    )
    delivery_mode = models.CharField(
        max_length=20,
        choices=DeliveryMode.choices,
        default=DeliveryMode.WEBHOOK,
    )
    webhook_url = EncryptedURLField(blank=True)
    channel_id = models.CharField(max_length=32, blank=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_default", "name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.get_delivery_mode_display()})"

    def save(self, *args, **kwargs):
        if not self.guild_id:
            if self.server_type == self.ServerType.AOD_INTERNAL:
                self.guild_id = settings.DISCORD_AOD_GUILD_ID
            elif self.server_type == self.ServerType.NACION_RP:
                self.guild_id = settings.DISCORD_NACION_RP_GUILD_ID
        super().save(*args, **kwargs)
        if self.is_default:
            DiscordChannelConfig.objects.exclude(pk=self.pk).filter(
                is_default=True
            ).update(is_default=False)


class CriminalAct(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = "IN_PROGRESS", "En curso"
        COMPLETED = "COMPLETED", "Finalizado"
        CANCELLED = "CANCELLED", "Cancelado"

    class OutcomeReason(models.TextChoices):
        GANARON_RINA = "GANARON_RINA", "Ganaron la riña"
        ESCAPARON_PERSECUCION = "ESCAPARON_PERSECUCION", "Escaparon de la persecución"
        RESULTARON_ABATIDOS = "RESULTARON_ABATIDOS", "Resultaron abatidos"
        SIN_PRESENCIA_POLICIAL = "SIN_PRESENCIA_POLICIAL", "Sin presencia policial"
        OTRO = "OTRO", "Otro motivo"

    class BitacoraStyle(models.TextChoices):
        OFFICIAL = "OFFICIAL", "Bitácora Oficial Formal"
        BANNER = "BANNER", "Formato Banner AOD Formal"

    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="criminal_acts",
    )
    operation_code = models.CharField(
        max_length=24,
        blank=True,
        default="",
        db_index=True,
    )

    # Step 1: Entorno del delito
    crime_type = models.CharField(max_length=120)
    participant_count = models.PositiveSmallIntegerField(default=1)
    participant_nicknames = models.JSONField(default=list)
    clothing_color = models.CharField(max_length=100, blank=True, default="")
    rival_clothing_color = models.CharField(max_length=100, blank=True, default="")
    vehicle_model = models.CharField(max_length=100, blank=True, default="")
    vehicle_color = models.CharField(max_length=100, blank=True, default="")
    postal_code = models.CharField(max_length=32, blank=True, default="")
    weapon_caliber = models.CharField(max_length=80, blank=True, default="")
    entorno_text = models.TextField(blank=True)

    # Live timer
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.IN_PROGRESS,
        db_index=True,
    )
    started_at = models.DateTimeField(default=timezone.now)
    ended_at = models.DateTimeField(null=True, blank=True)
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)

    # Parallel optional /133
    alert_133_used = models.BooleanField(default=False)
    alert_133_triggered_at = models.DateTimeField(null=True, blank=True)
    alert_133_text = models.TextField(blank=True)

    # Finish modal: outcome, police presence, dealer dirty money
    is_successful = models.BooleanField(null=True, blank=True)
    outcome_reason = models.CharField(
        max_length=40,
        choices=OutcomeReason.choices,
        blank=True,
    )
    outcome_notes = models.TextField(blank=True)
    police_dip_count = models.PositiveSmallIntegerField(default=0)
    police_pn_count = models.PositiveSmallIntegerField(default=0)
    dealer_unit_payout = models.PositiveBigIntegerField(default=0)
    dealer_quantity = models.PositiveIntegerField(default=1)
    dirty_money_total = models.PositiveBigIntegerField(default=0)

    # Formal bitacora & Discord delivery
    bitacora_style = models.CharField(
        max_length=20,
        choices=BitacoraStyle.choices,
        default=BitacoraStyle.OFFICIAL,
    )
    bitacora_text = models.TextField(blank=True)
    discord_publishing = models.BooleanField(default=False)
    discord_published = models.BooleanField(default=False)
    discord_published_at = models.DateTimeField(null=True, blank=True)
    discord_channel_config = models.ForeignKey(
        DiscordChannelConfig,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="published_acts",
    )
    discord_message_id = models.CharField(max_length=64, blank=True)
    discord_last_error = models.TextField(blank=True)

    # Secondary internal Angels of Death Discord channel routing
    aod_internal_published = models.BooleanField(default=False)
    aod_internal_channel_id = models.CharField(max_length=32, blank=True, default="")
    aod_internal_message_id = models.CharField(max_length=64, blank=True, default="")
    aod_internal_last_error = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-started_at"]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.operation_code and self.pk:
            code = f"AOD-{self.pk:03d}"
            CriminalAct.objects.filter(pk=self.pk).update(operation_code=code)
            self.operation_code = code

    def __str__(self) -> str:
        prefix = f"[{self.operation_code}] " if self.operation_code else ""
        return f"{prefix}{self.crime_type} (CP {self.postal_code}) - {self.status}"


class LootItem(models.Model):
    act = models.ForeignKey(
        CriminalAct,
        on_delete=models.CASCADE,
        related_name="loot_items",
    )
    name = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.quantity}x {self.name}"


class ActEvidenceImage(models.Model):
    act = models.ForeignKey(
        CriminalAct,
        on_delete=models.CASCADE,
        related_name="evidence_images",
    )
    image = models.ImageField(upload_to="evidence/%Y/%m/%d/")
    caption = models.CharField(max_length=200, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["uploaded_at", "id"]

    def __str__(self) -> str:
        return f"Evidence #{self.pk} for Act #{self.act_id}"


class BusinessStory(models.Model):
    class DealType(models.TextChoices):
        VENTA = "VENTA", "Venta"
        COMPRA = "COMPRA", "Compra"
        INTERCAMBIO = "INTERCAMBIO", "Intercambio"
        CONTACTO = "CONTACTO", "Contacto / Vínculo"
        RELATO = "RELATO", "Historia / Antecedente"

    class TrustLevel(models.TextChoices):
        CONFIABLE = "CONFIABLE", "Confiable"
        NEUTRAL = "NEUTRAL", "En observación"
        PRECAUCION = "PRECAUCION", "Precaución / Riesgo"

    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="business_stories",
    )
    member_nickname = models.CharField(max_length=120)
    related_act_code = models.CharField(
        max_length=24,
        blank=True,
        default="",
        db_index=True,
    )
    contact_name = models.CharField(max_length=140)
    contact_phone = EncryptedCharField(blank=True, default="")
    contact_affiliation = models.CharField(max_length=120, blank=True, default="")
    deal_type = models.CharField(
        max_length=20,
        choices=DealType.choices,
        default=DealType.VENTA,
    )
    items_summary = models.TextField()
    approx_amount = models.CharField(max_length=100, blank=True, default="")
    story_text = EncryptedTextField()
    trust_level = models.CharField(
        max_length=20,
        choices=TrustLevel.choices,
        default=TrustLevel.NEUTRAL,
    )
    occurred_at = models.DateField(null=True, blank=True)
    discord_publishing = models.BooleanField(default=False)
    discord_published = models.BooleanField(default=False)
    discord_published_at = models.DateTimeField(null=True, blank=True)
    discord_message_id = models.CharField(max_length=64, blank=True, default="")
    discord_last_error = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.contact_name} ({self.get_deal_type_display()}) — {self.member_nickname}"


class BusinessStoryImage(models.Model):
    story = models.ForeignKey(
        BusinessStory,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(upload_to="stories/%Y/%m/%d/")
    caption = models.CharField(max_length=200, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["uploaded_at", "id"]

    def __str__(self) -> str:
        return f"StoryImage #{self.pk} for Story #{self.story_id}"
