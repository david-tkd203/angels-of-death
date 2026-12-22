from django.urls import path

from .views import (
    ActiveCriminalActView,
    CriminalActDetailView,
    CriminalActListCreateView,
    EvidenceDeleteView,
    EvidenceUploadView,
    FinishCriminalActView,
    LootItemDetailView,
    LootItemListCreateView,
    OperationsStatsView,
    TriggerAlert133View,
)

urlpatterns = [
    path("acts/", CriminalActListCreateView.as_view(), name="act-list"),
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
        "acts/<int:act_id>/evidence/",
        EvidenceUploadView.as_view(),
        name="act-evidence-upload",
    ),
    path(
        "acts/<int:act_id>/evidence/<int:image_id>/",
        EvidenceDeleteView.as_view(),
        name="act-evidence-delete",
    ),
]
