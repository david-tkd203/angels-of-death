from django.urls import path

from .views import (
    ActiveCriminalActView,
    BusinessStoryDetailView,
    BusinessStoryImageDeleteView,
    BusinessStoryImageUploadView,
    BusinessStoryListCreateView,
    CriminalActDetailView,
    CriminalActListCreateView,
    DiscordChannelConfigDetailView,
    DiscordChannelConfigListCreateView,
    DiscordChannelTestView,
    EvidenceDeleteView,
    EvidenceUploadView,
    FinishCriminalActView,
    LootItemDetailView,
    LootItemListCreateView,
    OperationsStatsView,
    PublishActDiscordView,
    PublishBusinessStoryDiscordView,
    RetroactiveCriminalActCreateView,
    TriggerAlert133View,
)

urlpatterns = [
    path("acts/", CriminalActListCreateView.as_view(), name="act-list"),
    path(
        "acts/retroactive/",
        RetroactiveCriminalActCreateView.as_view(),
        name="act-retroactive-create",
    ),
    path("acts/active/", ActiveCriminalActView.as_view(), name="act-active"),
    path("acts/stats/", OperationsStatsView.as_view(), name="act-stats"),
    path("acts/<int:pk>/", CriminalActDetailView.as_view(), name="act-detail"),
    path("acts/<int:act_id>/loot/", LootItemListCreateView.as_view(), name="act-loot-list"),
    path(
        "acts/<int:act_id>/loot/<int:item_id>/",
        LootItemDetailView.as_view(),
        name="act-loot-detail",
    ),
    path(
        "acts/<int:act_id>/alert-133/",
        TriggerAlert133View.as_view(),
        name="act-trigger-133",
    ),
    path(
        "acts/<int:act_id>/finish/",
        FinishCriminalActView.as_view(),
        name="act-finish",
    ),
    path(
        "acts/<int:act_id>/publish-discord/",
        PublishActDiscordView.as_view(),
        name="act-publish-discord",
    ),
    path(
        "acts/<int:act_id>/evidence/",
        EvidenceUploadView.as_view(),
        name="act-evidence-upload",
    ),
    path(
        "acts/<int:act_id>/evidence/<int:image_id>/",
        EvidenceDeleteView.as_view(),
        name="act-evidence-delete",
    ),
    path(
        "discord-channels/",
        DiscordChannelConfigListCreateView.as_view(),
        name="discord-channel-list",
    ),
    path(
        "discord-channels/<int:pk>/",
        DiscordChannelConfigDetailView.as_view(),
        name="discord-channel-detail",
    ),
    path(
        "discord-channels/<int:pk>/test/",
        DiscordChannelTestView.as_view(),
        name="discord-channel-test",
    ),
    path(
        "stories/",
        BusinessStoryListCreateView.as_view(),
        name="story-list",
    ),
    path(
        "stories/<int:pk>/",
        BusinessStoryDetailView.as_view(),
        name="story-detail",
    ),
    path(
        "stories/<int:story_id>/images/",
        BusinessStoryImageUploadView.as_view(),
        name="story-image-upload",
    ),
    path(
        "stories/<int:story_id>/images/<int:image_id>/",
        BusinessStoryImageDeleteView.as_view(),
        name="story-image-delete",
    ),
    path(
        "stories/<int:story_id>/publish-discord/",
        PublishBusinessStoryDiscordView.as_view(),
        name="story-publish-discord",
    ),
]
