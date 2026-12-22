from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

import requests
from django.conf import settings

DISCORD_API_BASE = "https://discord.com/api/v10"
DISCORD_AUTHORIZE_URL = "https://discord.com/oauth2/authorize"


class DiscordOAuthError(Exception):
    """Raised when Discord OAuth2 communication fails."""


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
