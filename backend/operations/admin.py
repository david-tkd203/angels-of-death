from django.contrib import admin

from .models import (
    ActEvidenceImage,
    BusinessStory,
    BusinessStoryImage,
    CriminalAct,
    DiscordChannelConfig,
    LootItem,
)


class LootItemInline(admin.TabularInline):
    model = LootItem
    extra = 0


class ActEvidenceImageInline(admin.TabularInline):
    model = ActEvidenceImage
    extra = 0


@admin.register(CriminalAct)
class CriminalActAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "crime_type",
        "postal_code",
        "participant_count",
        "status",
        "is_successful",
        "dirty_money_total",
        "discord_published",
        "started_at",
    )
    list_filter = ("status", "is_successful", "alert_133_used", "discord_published")
    search_fields = ("crime_type", "postal_code", "vehicle_model")
    inlines = [LootItemInline, ActEvidenceImageInline]


@admin.register(DiscordChannelConfig)
class DiscordChannelConfigAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "server_type",
        "guild_id",
        "delivery_mode",
        "is_default",
        "is_active",
    )
    list_filter = ("server_type", "delivery_mode", "is_active")


class BusinessStoryImageInline(admin.TabularInline):
    model = BusinessStoryImage
    extra = 0


@admin.register(BusinessStory)
class BusinessStoryAdmin(admin.ModelAdmin):
    list_display = (
        "contact_name",
        "contact_phone",
        "deal_type",
        "trust_level",
        "member_nickname",
        "occurred_at",
        "created_at",
    )
    list_filter = ("deal_type", "trust_level")
    search_fields = ("contact_name", "contact_phone", "member_nickname", "items_summary", "story_text")
    inlines = [BusinessStoryImageInline]
