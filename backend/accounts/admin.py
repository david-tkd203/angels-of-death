from django.contrib import admin

from .models import AuditLog, DiscordProfile


@admin.register(DiscordProfile)
class DiscordProfileAdmin(admin.ModelAdmin):
    list_display = (
        "display_nickname",
        "discord_id",
        "discord_username",
        "is_aod_member",
        "is_nacion_rp_member",
        "is_aod_admin",
    )
    list_filter = ("is_aod_member", "is_nacion_rp_member", "is_aod_admin")
    search_fields = ("discord_id", "discord_username", "nickname")


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = (
        "created_at",
        "action",
        "actor_nickname",
        "actor_discord_id",
        "target_type",
        "target_id",
        "summary",
        "ip_address",
    )
    list_filter = ("action", "target_type")
    search_fields = ("actor_nickname", "actor_discord_id", "summary", "target_id")
    readonly_fields = (
        "actor",
        "actor_discord_id",
        "actor_nickname",
        "action",
        "target_type",
        "target_id",
        "summary",
        "metadata",
        "ip_address",
        "created_at",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
