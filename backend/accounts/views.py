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
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .audit import record_audit
from .authentication import (
    blacklist_refresh_cookie,
    clear_jwt_cookies,
    issue_jwt_cookies,
)
from .models import AuditLog, DiscordProfile
from .permissions import IsAODAdmin, IsAODMember, sync_profile_admin_status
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
    discord_role_ids: list[str] | None = None,
    discord_roles: list[dict] | None = None,
    highest_role_name: str = "",
    has_required_role: bool = False,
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
        if discord_role_ids is not None:
            profile.discord_role_ids = discord_role_ids
        if discord_roles is not None:
            profile.discord_roles = discord_roles
        profile.highest_role_name = highest_role_name
        profile.has_required_role = bool(has_required_role or is_aod_admin)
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
        discord_role_ids=discord_role_ids or [],
        discord_roles=discord_roles or [],
        highest_role_name=highest_role_name,
        has_required_role=bool(has_required_role or is_aod_admin),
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
                "require_aod_role": bool(settings.DISCORD_AOD_REQUIRE_ROLE),
                "min_role_name": settings.DISCORD_AOD_MIN_ROLE_NAME,
            }
        )


class DiscordLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_login"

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
    throttle_scope = "auth_login"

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

        member_record = (
            DiscordGuildService.fetch_aod_member_record(discord_id, force_refresh=True)
            if membership.is_aod_member
            else None
        )
        guild_roles: list[dict] = []
        if member_record and member_record.get("in_guild"):
            try:
                guild_roles = DiscordGuildService.fetch_aod_guild_roles(force_refresh=True)
            except DiscordGuildError:
                guild_roles = []

        role_eval = {
            "roles": [],
            "role_ids": [],
            "highest_role_name": "",
            "has_required_role": membership.is_aod_admin,
            "min_role_name": settings.DISCORD_AOD_MIN_ROLE_NAME,
            "reason": "admin_override" if membership.is_aod_admin else "role_verification_unavailable",
        }

        if member_record is not None:
            if not member_record.get("in_guild") and not membership.is_aod_admin:
                record_audit(
                    action="AUTH_LOGIN_DENIED",
                    summary=f"Intento de acceso denegado para {discord_username} (no encontrado en servidor AOD).",
                    request=request,
                    actor_discord_id=discord_id,
                    actor_nickname=str(global_name),
                    target_type="auth",
                    metadata={"reason": "not_aod_member"},
                )
                return self._redirect_error("not_aod_member")
            if member_record.get("in_guild"):
                role_eval = DiscordGuildService.evaluate_member_roles(
                    discord_id,
                    member_record.get("role_ids") or [],
                    guild_roles,
                    is_aod_admin=membership.is_aod_admin,
                )

        if settings.DISCORD_AOD_REQUIRE_ROLE and not membership.is_aod_admin:
            if member_record is None or not guild_roles:
                record_audit(
                    action="AUTH_LOGIN_DENIED",
                    summary=f"Acceso bloqueado para {discord_username}: no se pudieron verificar sus roles en Angels of Death.",
                    request=request,
                    actor_discord_id=discord_id,
                    actor_nickname=str(global_name),
                    target_type="auth",
                    metadata={"reason": "role_verification_unavailable"},
                )
                return self._redirect_error("role_verification_unavailable")

            if not role_eval["has_required_role"]:
                existing = DiscordProfile.objects.select_related("user").filter(
                    discord_id=discord_id
                ).first()
                if existing:
                    existing.discord_role_ids = role_eval["role_ids"]
                    existing.discord_roles = role_eval["roles"]
                    existing.highest_role_name = role_eval["highest_role_name"]
                    existing.has_required_role = False
                    existing.is_aod_admin = False
                    existing.save(
                        update_fields=[
                            "discord_role_ids",
                            "discord_roles",
                            "highest_role_name",
                            "has_required_role",
                            "is_aod_admin",
                        ]
                    )
                    sync_profile_admin_status(existing)

                err_code = (
                    "role_below_prospecto"
                    if role_eval["reason"] == "role_below_minimum"
                    else "missing_aod_role"
                )
                record_audit(
                    action="AUTH_LOGIN_DENIED",
                    summary=(
                        f"Acceso denegado para {member_record.get('nick') or global_name}: "
                        f"rol insuficiente en AOD (requiere mínimo {role_eval['min_role_name']})."
                    ),
                    request=request,
                    actor_discord_id=discord_id,
                    actor_nickname=str(member_record.get("nick") or global_name),
                    target_type="auth",
                    metadata={
                        "reason": role_eval["reason"],
                        "roles": [r["name"] for r in role_eval["roles"]],
                        "min_role_name": role_eval["min_role_name"],
                    },
                )
                return self._redirect_error(err_code)

        server_nick = str((member_record or {}).get("nick") or "").strip()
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
            discord_role_ids=role_eval["role_ids"],
            discord_roles=role_eval["roles"],
            highest_role_name=role_eval["highest_role_name"],
            has_required_role=bool(role_eval["has_required_role"] or membership.is_aod_admin),
            force_nickname=bool(server_nick),
        )
        request.session.pop("manual_nick_override", None)
        login(request, user)
        record_audit(
            action="AUTH_LOGIN_DISCORD",
            summary=(
                f"Inicio de sesión mediante Discord ({profile.display_nickname}"
                f"{f' · {profile.highest_role_name}' if profile.highest_role_name else ''})."
            ),
            request=request,
            user=user,
            target_type="auth",
            metadata={
                "is_aod_admin": profile.is_aod_admin,
                "highest_role_name": profile.highest_role_name,
                "roles": [r.get("name") for r in (profile.discord_roles or [])],
            },
        )
        response = redirect(f"{settings.FRONTEND_URL}/")
        issue_jwt_cookies(response, user, profile)
        return response

    @staticmethod
    def _redirect_error(code: str):
        query = urlencode({"auth_error": code})
        return redirect(f"{settings.FRONTEND_URL}/?{query}")


class DevLoginView(APIView):
    """Local development login gated behind ALLOW_DEV_AUTH=True."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_login"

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

        dev_role_name = "Admin (Dev)" if is_aod_admin else "Prospecto"
        user, profile = _upsert_discord_user(
            discord_id=discord_id,
            discord_username=nickname.lower().replace(" ", "_"),
            nickname=nickname,
            avatar_url="",
            is_aod_member=True,
            is_nacion_rp_member=True,
            is_aod_admin=is_aod_admin,
            discord_role_ids=["dev-role"],
            discord_roles=[
                {
                    "id": "dev-role",
                    "name": dev_role_name,
                    "position": 10 if is_aod_admin else 1,
                    "color": "#d4a44e" if is_aod_admin else "#c81e2b",
                }
            ],
            highest_role_name=dev_role_name,
            has_required_role=True,
        )
        profile.nickname = nickname
        profile.save(update_fields=["nickname"])
        login(request, user)
        response = Response(DiscordProfileSerializer(profile).data)
        issue_jwt_cookies(response, user, profile)
        return response


class CurrentUserView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        profile = getattr(request.user, "discord_profile", None)
        if not profile:
            return Response(
                {"detail": "Perfil de Discord no encontrado."},
                status=status.HTTP_404_NOT_FOUND,
            )
        is_admin = sync_profile_admin_status(profile)
        if profile.is_aod_member and DiscordGuildService.is_bot_configured():
            record = DiscordGuildService.fetch_aod_member_record(profile.discord_id)
            if record is not None:
                update_fields: list[str] = []
                if not record.get("in_guild") and not is_admin:
                    profile.is_aod_member = False
                    profile.has_required_role = False
                    profile.discord_role_ids = []
                    profile.discord_roles = []
                    profile.highest_role_name = ""
                    profile.save(
                        update_fields=[
                            "is_aod_member",
                            "has_required_role",
                            "discord_role_ids",
                            "discord_roles",
                            "highest_role_name",
                        ]
                    )
                    record_audit(
                        action="AUTH_SESSION_REVOKED",
                        summary=f"Sesión revocada para {profile.display_nickname}: ya no pertenece al servidor AOD.",
                        request=request,
                        target_type="auth",
                    )
                    blacklist_refresh_cookie(request)
                    logout(request)
                    resp = Response(
                        {
                            "detail": "Acceso revocado: su cuenta ya no pertenece al servidor de Angels of Death (AOD).",
                            "code": "not_aod_member",
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )
                    clear_jwt_cookies(resp)
                    return resp

                if record.get("in_guild"):
                    server_nick = str(record.get("nick") or "").strip()
                    if (
                        server_nick
                        and not request.session.get("manual_nick_override")
                        and profile.nickname != server_nick
                    ):
                        profile.nickname = server_nick
                        update_fields.append("nickname")

                    try:
                        guild_roles = DiscordGuildService.fetch_aod_guild_roles()
                    except DiscordGuildError:
                        guild_roles = []

                    if guild_roles:
                        role_eval = DiscordGuildService.evaluate_member_roles(
                            profile.discord_id,
                            record.get("role_ids") or [],
                            guild_roles,
                            is_aod_admin=is_admin,
                        )
                        if profile.discord_role_ids != role_eval["role_ids"]:
                            profile.discord_role_ids = role_eval["role_ids"]
                            update_fields.append("discord_role_ids")
                        if profile.discord_roles != role_eval["roles"]:
                            profile.discord_roles = role_eval["roles"]
                            update_fields.append("discord_roles")
                        if profile.highest_role_name != role_eval["highest_role_name"]:
                            profile.highest_role_name = role_eval["highest_role_name"]
                            update_fields.append("highest_role_name")
                        if profile.has_required_role != role_eval["has_required_role"]:
                            profile.has_required_role = role_eval["has_required_role"]
                            update_fields.append("has_required_role")

                if update_fields:
                    profile.save(update_fields=update_fields)

                if (
                    not is_admin
                    and settings.DISCORD_AOD_REQUIRE_ROLE
                    and not profile.has_required_role
                ):
                    record_audit(
                        action="AUTH_SESSION_REVOKED",
                        summary=f"Sesión revocada para {profile.display_nickname}: sin rol mínimo de Prospecto en AOD.",
                        request=request,
                        target_type="auth",
                        metadata={
                            "roles": [r.get("name") for r in (profile.discord_roles or [])]
                        },
                    )
                    blacklist_refresh_cookie(request)
                    logout(request)
                    resp = Response(
                        {
                            "detail": "Acceso revocado: necesita al menos el rol «Prospecto» en el Discord de Angels of Death (AOD).",
                            "code": "missing_aod_role",
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )
                    clear_jwt_cookies(resp)
                    return resp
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


class JWTRefreshView(APIView):
    """Rotates the HttpOnly JWT refresh token (blacklisting the old one) and issues a new short-lived access token."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_login"

    def post(self, request):
        raw_refresh = (
            request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
            or str(request.data.get("refresh") or "").strip()
        )
        if not raw_refresh:
            resp = Response(
                {"detail": "No se encontró token de actualización."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_jwt_cookies(resp)
            return resp

        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get(settings.SIMPLE_JWT["USER_ID_CLAIM"])
            user = User.objects.filter(pk=user_id, is_active=True).first()
            if not user:
                raise TokenError("Usuario inactivo o inexistente.")

            profile = getattr(user, "discord_profile", None)
            if profile is not None:
                is_admin = sync_profile_admin_status(profile)
                if not is_admin:
                    if not profile.is_aod_member:
                        raise TokenError("El usuario ya no pertenece a AOD.")
                    if settings.DISCORD_AOD_REQUIRE_ROLE and not profile.has_required_role:
                        raise TokenError("El usuario ya no cuenta con el rol mínimo requerido.")

            # Blacklist old refresh token (rotation protection against token replay)
            old_refresh.blacklist()
        except TokenError:
            resp = Response(
                {"detail": "Sesión expirada o revocada. Inicie sesión nuevamente."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_jwt_cookies(resp)
            return resp

        response = Response({"detail": "Token actualizado correctamente."})
        issue_jwt_cookies(response, user, getattr(user, "discord_profile", None))
        return response


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        if request.user and request.user.is_authenticated:
            record_audit(
                action="AUTH_LOGOUT",
                summary="Cierre de sesión (JWT revocado).",
                request=request,
                target_type="auth",
            )
        blacklist_refresh_cookie(request)
        logout(request)
        response = Response({"detail": "Sesión cerrada correctamente."})
        clear_jwt_cookies(response)
        return response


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
                try:
                    raw_guild_roles = DiscordGuildService.fetch_aod_guild_roles(
                        force_refresh=False
                    )
                except DiscordGuildError:
                    raw_guild_roles = []

                min_role = DiscordGuildService.find_minimum_role(raw_guild_roles)
                min_pos = int(min_role["position"]) if min_role else None
                allowed_ids = set(
                    getattr(settings, "DISCORD_AOD_ALLOWED_ROLE_IDS", []) or []
                )
                role_counts: dict[str, int] = {}

                merged: dict[str, dict] = {}
                restricted: list[dict] = []
                for member in guild_members:
                    clean_member = {
                        k: v
                        for k, v in member.items()
                        if k not in ("server_nick", "_raw_role_ids")
                    }
                    for r in clean_member.get("discord_roles") or []:
                        rid = str(r.get("id") or "")
                        if rid:
                            role_counts[rid] = role_counts.get(rid, 0) + 1

                    # Separate visitors without minimum role from the operational AOD roster
                    if (
                        settings.DISCORD_AOD_REQUIRE_ROLE
                        and member.get("has_required_role") is False
                        and not member.get("is_aod_admin")
                    ):
                        restricted.append(clean_member)
                        continue

                    merged[member["discord_id"]] = clean_member
                    # Keep local DB profile nickname & roles synced with AOD Discord server
                    server_nick = (member.get("server_nick") or "").strip()
                    if member["discord_id"] in local_map:
                        updates: dict = {}
                        local_entry = local_map[member["discord_id"]]
                        if server_nick and local_entry.get("nickname") != server_nick:
                            updates["nickname"] = server_nick
                        if member.get("discord_roles"):
                            updates["discord_role_ids"] = member.get("discord_role_ids", [])
                            updates["discord_roles"] = member.get("discord_roles", [])
                            updates["highest_role_name"] = member.get("highest_role_name", "")
                            updates["has_required_role"] = bool(member.get("has_required_role"))
                        if updates:
                            DiscordProfile.objects.filter(
                                discord_id=member["discord_id"]
                            ).update(**updates)

                for discord_id, local in local_map.items():
                    if discord_id not in merged:
                        merged[discord_id] = local

                sorted_members = sorted(
                    merged.values(),
                    key=lambda m: str(m.get("display_nickname", "")).lower(),
                )
                restricted.sort(
                    key=lambda m: str(m.get("display_nickname", "")).lower()
                )
                visible_roles = [
                    {
                        "id": r["id"],
                        "name": r["name"],
                        "position": r["position"],
                        "color": r["color"],
                        "meets_minimum": (
                            r["id"] in allowed_ids
                            if allowed_ids
                            else (r["position"] >= min_pos if min_pos is not None else True)
                        ),
                        "member_count": role_counts.get(r["id"], 0),
                    }
                    for r in raw_guild_roles
                    if not r.get("managed")
                ]
                return Response(
                    {
                        "members": sorted_members,
                        "restricted_members": restricted,
                        "roles": visible_roles,
                        "min_role_name": (
                            min_role["name"]
                            if min_role
                            else settings.DISCORD_AOD_MIN_ROLE_NAME
                        ),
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
                "restricted_members": [],
                "roles": [],
                "min_role_name": settings.DISCORD_AOD_MIN_ROLE_NAME,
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
                "security_status": {
                    "jwt_httponly_rotation": True,
                    "jwt_access_minutes": settings.JWT_ACCESS_TOKEN_MINUTES,
                    "jwt_refresh_days": settings.JWT_REFRESH_TOKEN_DAYS,
                    "dedicated_jwt_key": bool(
                        settings.JWT_SIGNING_KEY and settings.JWT_SIGNING_KEY != settings.SECRET_KEY
                    ),
                    "field_encryption_active": True,
                    "dedicated_encryption_key": bool(settings.FIELD_ENCRYPTION_KEY),
                    "rate_limiting_active": bool(settings.API_THROTTLE_ENABLED),
                    "https_cookies": bool(settings.SESSION_COOKIE_SECURE),
                    "ssl_redirect": bool(settings.SECURE_SSL_REDIRECT),
                    "hsts_seconds": int(settings.SECURE_HSTS_SECONDS),
                },
                "logs": AuditLogSerializer(queryset[:200], many=True).data,
            }
        )
