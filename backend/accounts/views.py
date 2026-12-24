import secrets
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.models import User
from django.db.models import Q
from django.shortcuts import redirect
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .audit import record_audit
from .models import AuditLog, DiscordProfile
from .permissions import IsAODAdmin, IsAODMember
from .serializers import (
    AuditLogSerializer,
    DiscordProfileSerializer,
    MemberSummarySerializer,
)
from .services import (
    DiscordGuildError,
    DiscordGuildService,
    DiscordOAuthError,
    DiscordOAuthService,
)


def _upsert_discord_user(
    *,
    discord_id: str,
    discord_username: str,
    nickname: str,
    avatar_url: str,
    is_aod_member: bool,
    is_nacion_rp_member: bool,
    is_aod_admin: bool,
    force_nickname: bool = False,
) -> tuple[User, DiscordProfile]:
    profile = (
        DiscordProfile.objects.select_related("user")
        .filter(discord_id=discord_id)
        .first()
    )
    if profile:
        user = profile.user
        profile.discord_username = discord_username
        if nickname and (force_nickname or not profile.nickname):
            profile.nickname = nickname
            if user.first_name != nickname[:150]:
                user.first_name = nickname[:150]
                user.save(update_fields=["first_name"])
        profile.avatar_url = avatar_url
        profile.is_aod_member = is_aod_member
        profile.is_nacion_rp_member = is_nacion_rp_member
        profile.is_aod_admin = is_aod_admin
        profile.save()
        if user.username.startswith("discord_") and (
            user.is_staff != is_aod_admin or user.is_superuser != is_aod_admin
        ):
            user.is_staff = is_aod_admin
            user.is_superuser = is_aod_admin
            user.save(update_fields=["is_staff", "is_superuser"])
        return user, profile

    username = f"discord_{discord_id}"
    user, _ = User.objects.get_or_create(
        username=username,
        defaults={
            "first_name": nickname[:150] if nickname else discord_username[:150],
            "is_staff": is_aod_admin,
            "is_superuser": is_aod_admin,
        },
    )
    if user.is_staff != is_aod_admin or user.is_superuser != is_aod_admin:
        user.is_staff = is_aod_admin
        user.is_superuser = is_aod_admin
        user.save(update_fields=["is_staff", "is_superuser"])

    profile = DiscordProfile.objects.create(
        user=user,
        discord_id=discord_id,
        discord_username=discord_username,
        nickname=nickname or discord_username,
        avatar_url=avatar_url,
        is_aod_member=is_aod_member,
        is_nacion_rp_member=is_nacion_rp_member,
        is_aod_admin=is_aod_admin,
    )
    return user, profile


class CsrfCookieView(APIView):
    permission_classes = [permissions.AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({"detail": "CSRF cookie set."})


class AuthConfigView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response(
            {
                "discord_oauth_enabled": DiscordOAuthService.is_configured(),
                "dev_auth_enabled": bool(settings.DEBUG and settings.ALLOW_DEV_AUTH),
                "aod_guild_id": settings.DISCORD_AOD_GUILD_ID,
                "nacion_rp_guild_id": settings.DISCORD_NACION_RP_GUILD_ID,
            }
        )


class DiscordLoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        if not DiscordOAuthService.is_configured():
            return Response(
                {
                    "detail": (
                        "Discord OAuth2 no está configurado. Configure DISCORD_CLIENT_ID "
                        "y DISCORD_CLIENT_SECRET en backend/.env."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        state = secrets.token_urlsafe(32)
        request.session["discord_oauth_state"] = state
        return redirect(DiscordOAuthService.build_authorize_url(state))


class DiscordCallbackView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        error = request.GET.get("error")
        if error:
            request.session.pop("discord_oauth_state", None)
            return self._redirect_error("oauth_cancelled")

        code = request.GET.get("code")
        state = request.GET.get("state")
        expected_state = request.session.pop("discord_oauth_state", None)

        if not code or not state or not expected_state:
            return self._redirect_error("invalid_oauth_state")
        if not secrets.compare_digest(str(state), str(expected_state)):
            return self._redirect_error("invalid_oauth_state")

        try:
            access_token = DiscordOAuthService.exchange_code(code)
            discord_user = DiscordOAuthService.fetch_user(access_token)
            guilds = DiscordOAuthService.fetch_guilds(access_token)
        except DiscordOAuthError:
            return self._redirect_error("discord_api_error")

        discord_id = str(discord_user.get("id", "")).strip()
        if not discord_id:
            return self._redirect_error("discord_api_error")

        membership = DiscordOAuthService.evaluate_membership(discord_id, guilds)
        if not membership.is_authorized:
            record_audit(
                action="AUTH_LOGIN_DENIED",
                summary=f"Intento de acceso denegado para usuario Discord {discord_user.get('username', discord_id)} (fuera del servidor AOD).",
                request=request,
                actor_discord_id=discord_id,
                actor_nickname=str(discord_user.get("global_name") or discord_user.get("username") or discord_id),
                target_type="auth",
                metadata={"reason": "not_aod_member"},
            )
            return self._redirect_error("not_aod_member")

        discord_username = discord_user.get("username") or f"user_{discord_id}"
        global_name = discord_user.get("global_name") or discord_username
        server_nick = (
            DiscordGuildService.fetch_aod_member_server_nick(discord_id, force_refresh=True)
            if membership.is_aod_member
            else ""
        )
        preferred_nickname = server_nick or global_name
        avatar_url = DiscordOAuthService.build_avatar_url(discord_user)

        user, profile = _upsert_discord_user(
            discord_id=discord_id,
            discord_username=discord_username,
            nickname=preferred_nickname,
            avatar_url=avatar_url,
            is_aod_member=membership.is_aod_member,
            is_nacion_rp_member=membership.is_nacion_rp_member,
            is_aod_admin=membership.is_aod_admin,
            force_nickname=bool(server_nick),
        )
        request.session.pop("manual_nick_override", None)
        login(request, user)
        record_audit(
            action="AUTH_LOGIN_DISCORD",
            summary=f"Inicio de sesión mediante Discord ({profile.display_nickname}).",
            request=request,
            user=user,
            target_type="auth",
            metadata={"is_aod_admin": profile.is_aod_admin},
        )
        return redirect(f"{settings.FRONTEND_URL}/")

    @staticmethod
    def _redirect_error(code: str):
        query = urlencode({"auth_error": code})
        return redirect(f"{settings.FRONTEND_URL}/?{query}")


class DevLoginView(APIView):
    """Local development login gated behind ALLOW_DEV_AUTH=True."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        if not (settings.DEBUG and settings.ALLOW_DEV_AUTH):
            return Response(
                {"detail": "El acceso de desarrollo está deshabilitado."},
                status=status.HTTP_403_FORBIDDEN,
            )

        nickname = str(request.data.get("nickname", "")).strip()
        if not nickname:
            return Response(
                {"detail": "Debe ingresar su apodo de integrante para iniciar sesión."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        default_admin_id = (
            settings.DISCORD_ADMIN_USER_IDS[0]
            if settings.DISCORD_ADMIN_USER_IDS
            else "563180352911310853"
        )
        discord_id = str(request.data.get("discord_id", "")).strip() or default_admin_id
        is_aod_admin = discord_id in set(settings.DISCORD_ADMIN_USER_IDS)

        user, profile = _upsert_discord_user(
            discord_id=discord_id,
            discord_username=nickname.lower().replace(" ", "_"),
            nickname=nickname,
            avatar_url="",
            is_aod_member=True,
            is_nacion_rp_member=True,
            is_aod_admin=is_aod_admin,
        )
        profile.nickname = nickname
        profile.save(update_fields=["nickname"])
        login(request, user)
        return Response(DiscordProfileSerializer(profile).data)


class CurrentUserView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        profile = getattr(request.user, "discord_profile", None)
        if not profile:
            return Response(
                {"detail": "Perfil de Discord no encontrado."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if (
            profile.is_aod_member
            and DiscordGuildService.is_bot_configured()
            and not request.session.get("manual_nick_override")
        ):
            server_nick = DiscordGuildService.fetch_aod_member_server_nick(
                profile.discord_id
            )
            if server_nick and profile.nickname != server_nick:
                profile.nickname = server_nick
                profile.save(update_fields=["nickname"])
        return Response(DiscordProfileSerializer(profile).data)

    def patch(self, request):
        profile = getattr(request.user, "discord_profile", None)
        if not profile:
            return Response(
                {"detail": "Perfil de Discord no encontrado."},
                status=status.HTTP_404_NOT_FOUND,
            )
        previous_nick = profile.nickname
        serializer = DiscordProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        if profile.nickname != previous_nick:
            request.session["manual_nick_override"] = True
            record_audit(
                action="PROFILE_NICKNAME_UPDATED",
                summary=f"Cambio de apodo: '{previous_nick}' → '{profile.nickname}'.",
                request=request,
                target_type="profile",
                target_id=profile.discord_id,
                metadata={"previous": previous_nick, "current": profile.nickname},
            )
        return Response(serializer.data)


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        if request.user and request.user.is_authenticated:
            record_audit(
                action="AUTH_LOGOUT",
                summary="Cierre de sesión.",
                request=request,
                target_type="auth",
            )
        logout(request)
        return Response({"detail": "Sesión cerrada correctamente."})


class MemberDirectoryView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        force_refresh = request.query_params.get("refresh", "").lower() in (
            "1",
            "true",
            "yes",
        )
        local_profiles = DiscordProfile.objects.filter(is_aod_member=True)
        local_map = {
            item["discord_id"]: item
            for item in MemberSummarySerializer(local_profiles, many=True).data
        }

        bot_configured = DiscordGuildService.is_bot_configured()
        warning = ""
        source = "local_db"

        if bot_configured:
            try:
                guild_members = DiscordGuildService.fetch_aod_guild_members(
                    force_refresh=force_refresh
                )
                merged: dict[str, dict] = {}
                for member in guild_members:
                    merged[member["discord_id"]] = {
                        k: v for k, v in member.items() if k != "server_nick"
                    }
                    # Keep local DB profile nickname synced with AOD Discord server nickname
                    server_nick = (member.get("server_nick") or "").strip()
                    if server_nick and member["discord_id"] in local_map:
                        local_entry = local_map[member["discord_id"]]
                        if local_entry.get("nickname") != server_nick:
                            DiscordProfile.objects.filter(
                                discord_id=member["discord_id"]
                            ).update(nickname=server_nick)

                for discord_id, local in local_map.items():
                    if discord_id not in merged:
                        merged[discord_id] = local

                sorted_members = sorted(
                    merged.values(),
                    key=lambda m: str(m.get("display_nickname", "")).lower(),
                )
                return Response(
                    {
                        "members": sorted_members,
                        "source": "discord_guild",
                        "bot_configured": True,
                        "warning": "",
                    }
                )
            except DiscordGuildError as exc:
                warning = str(exc)
        else:
            warning = (
                "Configure DISCORD_BOT_TOKEN (con Server Members Intent activado) para "
                "sincronizar automáticamente a todos los integrantes del servidor AOD."
            )

        sorted_local = sorted(
            local_map.values(),
            key=lambda m: str(m.get("display_nickname", "")).lower(),
        )
        return Response(
            {
                "members": sorted_local,
                "source": source,
                "bot_configured": bot_configured,
                "warning": warning,
            }
        )


class DiscordBotStatusView(APIView):
    """Live diagnostic for the AOD Discord Bot token, joined guilds, and Server Members Intent."""

    permission_classes = [IsAODAdmin]

    def get(self, request):
        return Response(DiscordGuildService.diagnose_aod_bot())


class AuditLogListView(APIView):
    """Full audit log endpoint strictly restricted to AOD Administrators."""

    permission_classes = [IsAODAdmin]

    def get(self, request):
        queryset = AuditLog.objects.all()

        category = request.query_params.get("category", "").strip().lower()
        if category == "discord":
            queryset = queryset.filter(action__startswith="DISCORD_")
        elif category == "operations":
            queryset = queryset.filter(
                Q(action__startswith="ACT_") | Q(action__startswith="STORY_")
            )
        elif category == "auth":
            queryset = queryset.filter(
                Q(action__startswith="AUTH_") | Q(action__startswith="PROFILE_")
            )

        action = request.query_params.get("action", "").strip()
        if action:
            queryset = queryset.filter(action=action)

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(summary__icontains=search)
                | Q(actor_nickname__icontains=search)
                | Q(actor_discord_id__icontains=search)
                | Q(action__icontains=search)
            )

        return Response(
            {
                "admin_ids": settings.DISCORD_ADMIN_USER_IDS,
                "total": queryset.count(),
                "logs": AuditLogSerializer(queryset[:200], many=True).data,
            }
        )
