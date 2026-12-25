from django.conf import settings
from rest_framework import permissions


def is_configured_aod_admin(discord_id: str | None) -> bool:
    return bool(discord_id and str(discord_id) in set(settings.DISCORD_ADMIN_USER_IDS))


def sync_profile_admin_status(profile) -> bool:
    """Keeps DiscordProfile.is_aod_admin and Django staff/superuser flags strictly synced with DISCORD_ADMIN_USER_IDS."""
    should_be_admin = is_configured_aod_admin(profile.discord_id)
    if profile.is_aod_admin != should_be_admin:
        profile.is_aod_admin = should_be_admin
        profile.save(update_fields=["is_aod_admin"])

    user = profile.user
    if user.username.startswith("discord_") and (
        user.is_staff != should_be_admin or user.is_superuser != should_be_admin
    ):
        user.is_staff = should_be_admin
        user.is_superuser = should_be_admin
        user.save(update_fields=["is_staff", "is_superuser"])
    return should_be_admin


class IsAODMember(permissions.BasePermission):
    """Requires an authenticated user who is an active AOD member with at least the minimum Discord role (Prospecto), or an AOD admin."""

    message = (
        "Acceso restringido a integrantes de Angels of Death (AOD) con rol mínimo de Prospecto."
    )

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        profile = getattr(user, "discord_profile", None)
        if profile is None:
            return bool(user.is_superuser)

        if sync_profile_admin_status(profile):
            return True
        if not profile.is_aod_member:
            return False
        if settings.DISCORD_AOD_REQUIRE_ROLE and not profile.has_required_role:
            return False
        return True


class IsAODAdmin(permissions.BasePermission):
    """Requires an authenticated AOD administrator strictly listed in DISCORD_ADMIN_USER_IDS."""

    message = "Esta acción requiere permisos de administrador de Angels of Death (AOD)."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        profile = getattr(user, "discord_profile", None)
        if profile is None:
            return bool(user.is_superuser)
        return sync_profile_admin_status(profile)
