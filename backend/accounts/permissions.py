from rest_framework import permissions


class IsAODMember(permissions.BasePermission):
    """Requires an authenticated user who is an active AOD member or AOD admin."""

    message = "Acceso restringido a integrantes autorizados de Angels of Death (AOD)."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        profile = getattr(user, "discord_profile", None)
        return bool(profile and (profile.is_aod_member or profile.is_aod_admin))


class IsAODAdmin(permissions.BasePermission):
    """Requires an authenticated AOD administrator."""

    message = "Esta acción requiere permisos de administrador de Angels of Death (AOD)."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        profile = getattr(user, "discord_profile", None)
        return bool(profile and profile.is_aod_admin)
