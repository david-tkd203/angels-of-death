from rest_framework import serializers

from config.security import validate_uploaded_image
from .discord_publisher import is_valid_discord_snowflake, is_valid_discord_webhook_url
from .models import (
    ActEvidenceImage,
    BusinessStory,
    BusinessStoryImage,
    CriminalAct,
    DiscordChannelConfig,
    LootItem,
)


class LootItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = LootItem
        fields = ["id", "name", "quantity", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre del artículo es obligatorio.")
        return cleaned

    def validate_quantity(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("La cantidad debe ser al menos 1.")
        return value


class ActEvidenceImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ActEvidenceImage
        fields = ["id", "image", "image_url", "caption", "uploaded_at"]
        read_only_fields = ["id", "image_url", "uploaded_at"]

    def validate_image(self, value):
        validate_uploaded_image(value)
        return value

    def get_image_url(self, obj: ActEvidenceImage) -> str:
        if not obj.image:
            return ""
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.image.url)
        return obj.image.url


class DiscordChannelConfigSerializer(serializers.ModelSerializer):
    has_webhook = serializers.SerializerMethodField()

    class Meta:
        model = DiscordChannelConfig
        fields = [
            "id",
            "name",
            "server_type",
            "guild_id",
            "delivery_mode",
            "webhook_url",
            "channel_id",
            "is_default",
            "is_active",
            "has_webhook",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "has_webhook", "created_at", "updated_at"]

    def get_has_webhook(self, obj: DiscordChannelConfig) -> bool:
        return bool(obj.webhook_url)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        is_admin = False
        if request and request.user and request.user.is_authenticated:
            profile = getattr(request.user, "discord_profile", None)
            is_admin = bool(profile and profile.is_aod_admin) or request.user.is_staff
        if not is_admin and data.get("webhook_url"):
            data["webhook_url"] = ""
        return data

    def validate(self, attrs):
        delivery_mode = attrs.get(
            "delivery_mode",
            self.instance.delivery_mode if self.instance else DiscordChannelConfig.DeliveryMode.WEBHOOK,
        )
        webhook_url = attrs.get(
            "webhook_url",
            self.instance.webhook_url if self.instance else "",
        )
        channel_id = attrs.get(
            "channel_id",
            self.instance.channel_id if self.instance else "",
        )
        if delivery_mode == DiscordChannelConfig.DeliveryMode.WEBHOOK:
            if not webhook_url:
                raise serializers.ValidationError(
                    {"webhook_url": "Debe ingresar la URL del Webhook de Discord."}
                )
            if not is_valid_discord_webhook_url(webhook_url):
                raise serializers.ValidationError(
                    {
                        "webhook_url": (
                            "La URL del Webhook debe corresponder a un endpoint oficial de Discord "
                            "(https://discord.com/api/webhooks/...)."
                        )
                    }
                )
        if delivery_mode == DiscordChannelConfig.DeliveryMode.BOT:
            if not channel_id:
                raise serializers.ValidationError(
                    {"channel_id": "Debe ingresar el ID del canal de Discord para el Bot."}
                )
            if not is_valid_discord_snowflake(channel_id):
                raise serializers.ValidationError(
                    {"channel_id": "El ID del canal debe ser un número Snowflake válido de Discord."}
                )
        return attrs


class CriminalActSerializer(serializers.ModelSerializer):
    loot_items = LootItemSerializer(many=True, read_only=True)
    evidence_images = ActEvidenceImageSerializer(many=True, read_only=True)
    created_by_nickname = serializers.SerializerMethodField()
    outcome_reason_label = serializers.CharField(
        source="get_outcome_reason_display",
        read_only=True,
    )

    class Meta:
        model = CriminalAct
        fields = [
            "id",
            "operation_code",
            "created_by_nickname",
            "crime_type",
            "participant_count",
            "participant_nicknames",
            "clothing_color",
            "rival_clothing_color",
            "vehicle_model",
            "vehicle_color",
            "postal_code",
            "weapon_caliber",
            "entorno_text",
            "status",
            "started_at",
            "ended_at",
            "duration_seconds",
            "alert_133_used",
            "alert_133_triggered_at",
            "alert_133_text",
            "is_successful",
            "outcome_reason",
            "outcome_reason_label",
            "outcome_notes",
            "police_dip_count",
            "police_pn_count",
            "dealer_unit_payout",
            "dealer_quantity",
            "dirty_money_total",
            "bitacora_style",
            "bitacora_text",
            "discord_published",
            "discord_published_at",
            "discord_channel_config",
            "discord_message_id",
            "discord_last_error",
            "aod_internal_published",
            "aod_internal_channel_id",
            "aod_internal_message_id",
            "aod_internal_last_error",
            "loot_items",
            "evidence_images",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "operation_code",
            "created_by_nickname",
            "entorno_text",
            "status",
            "started_at",
            "ended_at",
            "duration_seconds",
            "alert_133_used",
            "alert_133_triggered_at",
            "alert_133_text",
            "is_successful",
            "outcome_reason",
            "outcome_reason_label",
            "outcome_notes",
            "police_dip_count",
            "police_pn_count",
            "dealer_unit_payout",
            "dealer_quantity",
            "dirty_money_total",
            "bitacora_text",
            "discord_published",
            "discord_published_at",
            "discord_channel_config",
            "discord_message_id",
            "discord_last_error",
            "aod_internal_published",
            "aod_internal_channel_id",
            "aod_internal_message_id",
            "aod_internal_last_error",
            "loot_items",
            "evidence_images",
            "created_at",
            "updated_at",
        ]

    def get_created_by_nickname(self, obj: CriminalAct) -> str:
        if not obj.created_by:
            return "Sistema"
        profile = getattr(obj.created_by, "discord_profile", None)
        if profile:
            return profile.display_nickname
        return obj.created_by.username


class StartCriminalActSerializer(serializers.ModelSerializer):
    participant_nicknames = serializers.ListField(
        child=serializers.CharField(max_length=80),
        allow_empty=False,
    )

    class Meta:
        model = CriminalAct
        fields = [
            "crime_type",
            "participant_count",
            "participant_nicknames",
            "clothing_color",
            "rival_clothing_color",
            "vehicle_model",
            "vehicle_color",
            "postal_code",
            "weapon_caliber",
            "bitacora_style",
        ]

    def validate_participant_count(self, value: int) -> int:
        if value < 1 or value > 50:
            raise serializers.ValidationError("La cantidad de integrantes debe estar entre 1 y 50.")
        return value

    def validate_participant_nicknames(self, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if item and item.strip()]
        if not cleaned:
            raise serializers.ValidationError(
                "Debe ingresar al menos un apodo de los integrantes participantes."
            )
        return cleaned

    def validate(self, attrs):
        count = attrs.get("participant_count", 1)
        nicknames = attrs.get("participant_nicknames", [])
        if len(nicknames) > count:
            attrs["participant_count"] = len(nicknames)
        return attrs


class UpdateCriminalActSerializer(serializers.ModelSerializer):
    participant_nicknames = serializers.ListField(
        child=serializers.CharField(max_length=80),
        required=False,
        allow_empty=False,
    )

    class Meta:
        model = CriminalAct
        fields = [
            "crime_type",
            "postal_code",
            "weapon_caliber",
            "clothing_color",
            "rival_clothing_color",
            "vehicle_model",
            "vehicle_color",
            "participant_count",
            "participant_nicknames",
            "alert_133_used",
            "alert_133_text",
            "is_successful",
            "outcome_reason",
            "outcome_notes",
            "police_dip_count",
            "police_pn_count",
            "dealer_unit_payout",
            "dealer_quantity",
            "dirty_money_total",
            "bitacora_style",
            "duration_seconds",
        ]

    def validate_crime_type(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Debe especificar el tipo de delito.")
        return cleaned

    def validate_participant_count(self, value: int) -> int:
        if value < 1 or value > 50:
            raise serializers.ValidationError("La cantidad de integrantes debe estar entre 1 y 50.")
        return value

    def validate_participant_nicknames(self, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if item and item.strip()]
        if not cleaned:
            raise serializers.ValidationError(
                "Debe mantener al menos un apodo de los integrantes participantes."
            )
        return cleaned

    def validate(self, attrs):
        nicknames = attrs.get("participant_nicknames")
        if nicknames is not None:
            current_count = attrs.get(
                "participant_count",
                self.instance.participant_count if self.instance else len(nicknames),
            )
            if len(nicknames) > current_count:
                attrs["participant_count"] = len(nicknames)
        return attrs


class FinishCriminalActSerializer(serializers.Serializer):
    is_successful = serializers.BooleanField()
    outcome_reason = serializers.ChoiceField(choices=CriminalAct.OutcomeReason.choices)
    outcome_notes = serializers.CharField(required=False, allow_blank=True, default="")
    police_dip_count = serializers.IntegerField(min_value=0, default=0)
    police_pn_count = serializers.IntegerField(min_value=0, default=0)
    dealer_unit_payout = serializers.IntegerField(min_value=0, default=0)
    dealer_quantity = serializers.IntegerField(min_value=0, default=1)
    dirty_money_total = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    bitacora_style = serializers.ChoiceField(
        choices=CriminalAct.BitacoraStyle.choices,
        default=CriminalAct.BitacoraStyle.OFFICIAL,
    )
    publish_to_discord = serializers.BooleanField(default=False)
    discord_channel_config_id = serializers.IntegerField(required=False, allow_null=True)


class RetroactiveLootItemSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    quantity = serializers.IntegerField(min_value=1, default=1)

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre del artículo es obligatorio.")
        return cleaned


class RetroactiveCriminalActSerializer(serializers.Serializer):
    crime_type = serializers.CharField(max_length=120)
    postal_code = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    participant_count = serializers.IntegerField(min_value=1, max_value=50, default=1)
    participant_nicknames = serializers.ListField(
        child=serializers.CharField(max_length=80),
        allow_empty=False,
    )
    weapon_caliber = serializers.CharField(
        max_length=80, required=False, allow_blank=True, default=""
    )
    clothing_color = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    rival_clothing_color = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    vehicle_model = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    vehicle_color = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    started_at = serializers.DateTimeField(required=False, allow_null=True)
    duration_minutes = serializers.IntegerField(
        min_value=0, max_value=600, required=False, allow_null=True
    )
    alert_133_used = serializers.BooleanField(default=False)
    is_successful = serializers.BooleanField()
    outcome_reason = serializers.ChoiceField(choices=CriminalAct.OutcomeReason.choices)
    outcome_notes = serializers.CharField(required=False, allow_blank=True, default="")
    police_dip_count = serializers.IntegerField(min_value=0, default=0)
    police_pn_count = serializers.IntegerField(min_value=0, default=0)
    dealer_unit_payout = serializers.IntegerField(min_value=0, default=0)
    dealer_quantity = serializers.IntegerField(min_value=0, default=1)
    dirty_money_total = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    loot_items = RetroactiveLootItemSerializer(many=True, required=False, default=list)
    bitacora_style = serializers.ChoiceField(
        choices=CriminalAct.BitacoraStyle.choices,
        default=CriminalAct.BitacoraStyle.OFFICIAL,
    )
    publish_to_discord = serializers.BooleanField(default=False)
    discord_channel_config_id = serializers.IntegerField(required=False, allow_null=True)

    def validate_crime_type(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Debe especificar el tipo de delito.")
        return cleaned

    def validate_participant_nicknames(self, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if item and item.strip()]
        if not cleaned:
            raise serializers.ValidationError(
                "Debe ingresar al menos un apodo de los integrantes participantes."
            )
        return cleaned

    def validate(self, attrs):
        nicknames = attrs.get("participant_nicknames", [])
        if len(nicknames) > attrs.get("participant_count", 1):
            attrs["participant_count"] = len(nicknames)
        return attrs


class BusinessStoryImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = BusinessStoryImage
        fields = ["id", "image", "image_url", "caption", "uploaded_at"]
        read_only_fields = ["id", "image_url", "uploaded_at"]

    def validate_image(self, value):
        validate_uploaded_image(value)
        return value

    def get_image_url(self, obj: BusinessStoryImage) -> str:
        if not obj.image:
            return ""
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.image.url)
        return obj.image.url


class BusinessStorySerializer(serializers.ModelSerializer):
    deal_type_label = serializers.CharField(source="get_deal_type_display", read_only=True)
    trust_level_label = serializers.CharField(source="get_trust_level_display", read_only=True)
    can_edit = serializers.SerializerMethodField()
    images = BusinessStoryImageSerializer(many=True, read_only=True)

    class Meta:
        model = BusinessStory
        fields = [
            "id",
            "member_nickname",
            "related_act_code",
            "contact_name",
            "contact_phone",
            "contact_affiliation",
            "deal_type",
            "deal_type_label",
            "items_summary",
            "approx_amount",
            "story_text",
            "trust_level",
            "trust_level_label",
            "occurred_at",
            "can_edit",
            "images",
            "discord_published",
            "discord_published_at",
            "discord_message_id",
            "discord_last_error",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "deal_type_label",
            "trust_level_label",
            "can_edit",
            "images",
            "discord_published",
            "discord_published_at",
            "discord_message_id",
            "discord_last_error",
            "created_at",
            "updated_at",
        ]

    def get_can_edit(self, obj: BusinessStory) -> bool:
        request = self.context.get("request")
        if not request or not request.user or not request.user.is_authenticated:
            return False
        profile = getattr(request.user, "discord_profile", None)
        is_admin = bool(profile and profile.is_aod_admin) or request.user.is_staff
        return is_admin or obj.created_by_id == request.user.id

    def validate_related_act_code(self, value: str) -> str:
        return (value or "").strip().upper()[:24]

    def validate_contact_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError(
                "Debe indicar un nombre o apodo de referencia para el contacto."
            )
        return cleaned

    def validate_items_summary(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError(
                "Indique qué se vendió o negoció aproximadamente."
            )
        return cleaned

    def validate_story_text(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError(
                "Relate brevemente la historia o contexto del negocio."
            )
        return cleaned
