from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.core.cache import cache

DISCORD_API_BASE = "https://discord.com/api/v10"
DISCORD_AUTHORIZE_URL = "https://discord.com/oauth2/authorize"
AOD_MEMBERS_CACHE_KEY = "discord:aod_guild_members"
AOD_MEMBERS_CACHE_TTL = 300


class DiscordOAuthError(Exception):
    """Raised when Discord OAuth2 communication fails."""


class DiscordGuildError(Exception):
    """Raised when Discord Bot Guild API calls fail."""


@dataclass(frozen=True)
class DiscordMembershipResult:
    is_aod_member: bool
    is_nacion_rp_member: bool
    is_aod_admin: bool

    @property
    def is_authorized(self) -> bool:
        return self.is_aod_member or self.is_aod_admin


class DiscordOAuthService:
    """Encapsulates Discord OAuth2 authorization and guild membership checks."""

    @staticmethod
    def is_configured() -> bool:
        return bool(settings.DISCORD_CLIENT_ID and settings.DISCORD_CLIENT_SECRET)

    @staticmethod
    def build_authorize_url(state: str) -> str:
        params = urlencode(
            {
                "client_id": settings.DISCORD_CLIENT_ID,
                "redirect_uri": settings.DISCORD_REDIRECT_URI,
                "response_type": "code",
                "scope": "identify guilds",
                "state": state,
                "prompt": "consent",
            }
        )
        return f"{DISCORD_AUTHORIZE_URL}?{params}"

    @staticmethod
    def exchange_code(code: str) -> str:
        payload = {
            "client_id": settings.DISCORD_CLIENT_ID,
            "client_secret": settings.DISCORD_CLIENT_SECRET,
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": settings.DISCORD_REDIRECT_URI,
        }
        try:
            response = requests.post(
                f"{DISCORD_API_BASE}/oauth2/token",
                data=payload,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                timeout=10,
            )
            response.raise_for_status()
            data = response.json()
        except requests.RequestException as exc:
            raise DiscordOAuthError(f"Discord token exchange failed: {exc}") from exc

        access_token = data.get("access_token")
        if not access_token:
            raise DiscordOAuthError("Discord token response did not include access_token.")
        return access_token

    @staticmethod
    def fetch_user(access_token: str) -> dict[str, Any]:
        try:
            response = requests.get(
                f"{DISCORD_API_BASE}/users/@me",
                headers={"Authorization": f"Bearer {access_token}"},
                timeout=10,
            )
            response.raise_for_status()
            return response.json()
        except requests.RequestException as exc:
            raise DiscordOAuthError(f"Failed to fetch Discord user profile: {exc}") from exc

    @staticmethod
    def fetch_guilds(access_token: str) -> list[dict[str, Any]]:
        try:
            response = requests.get(
                f"{DISCORD_API_BASE}/users/@me/guilds",
                headers={"Authorization": f"Bearer {access_token}"},
                timeout=10,
            )
            response.raise_for_status()
            return response.json()
        except requests.RequestException as exc:
            raise DiscordOAuthError(f"Failed to fetch Discord guilds: {exc}") from exc

    @staticmethod
    def build_avatar_url(discord_user: dict[str, Any]) -> str:
        user_id = discord_user.get("id")
        avatar_hash = discord_user.get("avatar")
        if not user_id or not avatar_hash:
            return ""
        ext = "gif" if str(avatar_hash).startswith("a_") else "png"
        return f"https://cdn.discordapp.com/avatars/{user_id}/{avatar_hash}.{ext}?size=128"

    @staticmethod
    def evaluate_membership(
        discord_user_id: str,
        guilds: list[dict[str, Any]],
    ) -> DiscordMembershipResult:
        guild_ids = {str(g.get("id", "")) for g in guilds}
        is_aod_member = bool(
            settings.DISCORD_AOD_GUILD_ID and settings.DISCORD_AOD_GUILD_ID in guild_ids
        )
        is_nacion_rp_member = bool(
            settings.DISCORD_NACION_RP_GUILD_ID
            and settings.DISCORD_NACION_RP_GUILD_ID in guild_ids
        )
        is_aod_admin = str(discord_user_id) in set(settings.DISCORD_ADMIN_USER_IDS)
        return DiscordMembershipResult(
            is_aod_member=is_aod_member,
            is_nacion_rp_member=is_nacion_rp_member,
            is_aod_admin=is_aod_admin,
        )


class DiscordGuildService:
    """Fetches the full member roster of the internal Angels of Death Discord server."""

    @staticmethod
    def is_bot_configured() -> bool:
        return bool(settings.DISCORD_BOT_TOKEN and settings.DISCORD_AOD_GUILD_ID)

    @staticmethod
    def fetch_aod_guild_members(force_refresh: bool = False) -> list[dict[str, Any]]:
        if not DiscordGuildService.is_bot_configured():
            raise DiscordGuildError(
                "DISCORD_BOT_TOKEN no está configurado para consultar los integrantes del servidor AOD."
            )

        if not force_refresh:
            cached = cache.get(AOD_MEMBERS_CACHE_KEY)
            if cached is not None:
                return cached

        guild_id = settings.DISCORD_AOD_GUILD_ID
        headers = {"Authorization": f"Bot {settings.DISCORD_BOT_TOKEN}"}
        admin_ids = set(settings.DISCORD_ADMIN_USER_IDS)
        members: list[dict[str, Any]] = []
        after = "0"

        for _ in range(10):  # Up to 10,000 members safety cap
            try:
                response = requests.get(
                    f"{DISCORD_API_BASE}/guilds/{guild_id}/members",
                    headers=headers,
                    params={"limit": 1000, "after": after},
                    timeout=12,
                )
            except requests.RequestException as exc:
                raise DiscordGuildError(
                    f"No se pudo conectar con la API de Discord para obtener los integrantes: {exc}"
                ) from exc

            if response.status_code == 401:
                raise DiscordGuildError(
                    "El DISCORD_BOT_TOKEN es inválido o fue revocado."
                )
            if response.status_code == 403:
                raise DiscordGuildError(
                    "El Bot no tiene permisos para listar integrantes del servidor AOD. "
                    "Asegúrese de invitar el Bot al servidor 1572216667205804065 y activar "
                    "«Server Members Intent» en Discord Developer Portal → Bot."
                )
            if response.status_code == 404:
                raise DiscordGuildError(
                    "El Bot no se encuentra dentro del servidor de Angels of Death (1572216667205804065)."
                )
            if not response.ok:
                raise DiscordGuildError(
                    f"Discord devolvió error HTTP {response.status_code} al listar integrantes."
                )

            batch = response.json()
            if not isinstance(batch, list) or not batch:
                break

            last_id = after
            for raw in batch:
                user = raw.get("user") or {}
                user_id = str(user.get("id", "")).strip()
                if not user_id:
                    continue
                last_id = user_id
                if user.get("bot"):
                    continue

                username = str(user.get("username") or f"user_{user_id}")
                server_nick = (raw.get("nick") or "").strip()
                global_name = (user.get("global_name") or "").strip()
                display = server_nick or global_name or username

                members.append(
                    {
                        "discord_id": user_id,
                        "discord_username": username,
                        "nickname": server_nick or global_name,
                        "display_nickname": display,
                        "avatar_url": DiscordOAuthService.build_avatar_url(user),
                        "is_aod_admin": user_id in admin_ids,
                    }
                )

            if len(batch) < 1000 or last_id == after:
                break
            after = last_id

        members.sort(key=lambda item: item["display_nickname"].lower())
        cache.set(AOD_MEMBERS_CACHE_KEY, members, AOD_MEMBERS_CACHE_TTL)
        return members
