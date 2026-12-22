from django.contrib import admin

from .models import DiscordProfile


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
