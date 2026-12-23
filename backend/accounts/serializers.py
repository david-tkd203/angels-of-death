from rest_framework import serializers

from .models import AuditLog, DiscordProfile


class DiscordProfileSerializer(serializers.ModelSerializer):
    display_nickname = serializers.CharField(read_only=True)

    class Meta:
        model = DiscordProfile
        fields = [
            "discord_id",
            "discord_username",
            "nickname",
            "display_nickname",
            "avatar_url",
            "is_aod_member",
            "is_nacion_rp_member",
            "is_aod_admin",
        ]
        read_only_fields = [
            "discord_id",
            "discord_username",
            "avatar_url",
            "is_aod_member",
            "is_nacion_rp_member",
            "is_aod_admin",
        ]


class MemberSummarySerializer(serializers.ModelSerializer):
    display_nickname = serializers.CharField(read_only=True)

    class Meta:
        model = DiscordProfile
        fields = [
            "discord_id",
            "discord_username",
            "nickname",
            "display_nickname",
            "avatar_url",
            "is_aod_admin",
        ]


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor_discord_id",
            "actor_nickname",
            "action",
            "target_type",
            "target_id",
            "summary",
            "metadata",
            "ip_address",
            "created_at",
        ]
        read_only_fields = fields
