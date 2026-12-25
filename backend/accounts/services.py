import time
import unicodedata
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.core.cache import cache

DISCORD_API_BASE = "https://discord.com/api/v10"
DISCORD_AUTHORIZE_URL = "https://discord.com/oauth2/authorize"
DISCORD_BOT_USER_AGENT = "DiscordBot (https://angels-of-death.local, 1.0)"
AOD_MEMBERS_CACHE_KEY = "discord:aod_guild_members"
AOD_ROLES_CACHE_KEY = "discord:aod_guild_roles"
AOD_MEMBER_RECORD_CACHE_PREFIX = "discord:aod_member_record:"
AOD_MEMBERS_CACHE_TTL = 300


def _normalize_role_name(name: str | None) -> str:
    text = unicodedata.normalize("NFKD", (name or "").strip().lower())
    return "".join(ch for ch in text if not unicodedata.combining(ch))


def _discord_color_hex(color_int: Any) -> str:
    try:
        value = int(color_int or 0)
    except (TypeError, ValueError):
        return ""
    if value <= 0:
        return ""
    return f"#{value:06x}"


def normalize_bot_token(raw_token: str | None) -> str:
    """Normalizes DISCORD_BOT_TOKEN by stripping whitespace, quotes, and accidental 'Bot ' prefix."""
    token = (raw_token or "").strip().strip('"').strip("'").strip()
    if token.lower().startswith("bot "):
        token = token[4:].strip()
    return token


def build_bot_headers(raw_token: str | None = None) -> dict[str, str]:
    token = normalize_bot_token(
        raw_token if raw_token is not None else settings.DISCORD_BOT_TOKEN
    )
    return {
        "Authorization": f"Bot {token}",
        "User-Agent": DISCORD_BOT_USER_AGENT,
    }


def _extract_discord_error(response: requests.Response) -> tuple[int | None, str]:
    try:
        payload = response.json()
        if isinstance(payload, dict):
            code = payload.get("code")
            msg = str(payload.get("message") or "").strip()
            return (int(code) if isinstance(code, int) else None), msg
    except ValueError:
        pass
    return None, (response.text or "").strip()[:160]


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
        return bool(
            normalize_bot_token(settings.DISCORD_BOT_TOKEN)
            and settings.DISCORD_AOD_GUILD_ID
        )

    @staticmethod
    def _fetch_bot_guilds(headers: dict[str, str]) -> list[dict[str, str]] | None:
        try:
            resp = requests.get(
                f"{DISCORD_API_BASE}/users/@me/guilds",
                headers=headers,
                timeout=8,
            )
            if not resp.ok:
                return None
            raw_guilds = resp.json()
            if not isinstance(raw_guilds, list):
                return None
            return [
                {
                    "id": str(g.get("id", "")),
                    "name": str(g.get("name", "")),
                }
                for g in raw_guilds
                if isinstance(g, dict) and g.get("id")
            ]
        except (requests.RequestException, ValueError):
            return None

    @staticmethod
    def fetch_aod_guild_roles(force_refresh: bool = False) -> list[dict[str, Any]]:
        """Fetches all non-@everyone roles of the internal Angels of Death Discord guild, sorted highest position first."""
        token = normalize_bot_token(settings.DISCORD_BOT_TOKEN)
        guild_id = settings.DISCORD_AOD_GUILD_ID
        if not token or not guild_id:
            raise DiscordGuildError(
                "DISCORD_BOT_TOKEN no está configurado para consultar los roles de Angels of Death."
            )

        if not force_refresh:
            cached = cache.get(AOD_ROLES_CACHE_KEY)
            if cached is not None:
                return cached

        try:
            response = requests.get(
                f"{DISCORD_API_BASE}/guilds/{guild_id}/roles",
                headers=build_bot_headers(token),
                timeout=10,
            )
        except requests.RequestException as exc:
            raise DiscordGuildError(
                f"No se pudo conectar con Discord para obtener los roles del servidor AOD: {exc}"
            ) from exc

        if not response.ok:
            err_code, err_msg = _extract_discord_error(response)
            raise DiscordGuildError(
                f"Discord rechazó la consulta de roles (HTTP {response.status_code}"
                f"{f', código {err_code}' if err_code else ''}: {err_msg or 'error desconocido'})."
            )

        raw_roles = response.json()
        if not isinstance(raw_roles, list):
            return []

        roles: list[dict[str, Any]] = []
        for raw in raw_roles:
            if not isinstance(raw, dict):
                continue
            role_id = str(raw.get("id") or "").strip()
            name = str(raw.get("name") or "").strip()
            if not role_id or role_id == guild_id or name == "@everyone":
                continue
            roles.append(
                {
                    "id": role_id,
                    "name": name,
                    "position": int(raw.get("position") or 0),
                    "color": _discord_color_hex(raw.get("color")),
                    "managed": bool(raw.get("managed")),
                }
            )

        roles.sort(key=lambda r: (-r["position"], r["name"].lower()))
        cache.set(AOD_ROLES_CACHE_KEY, roles, AOD_MEMBERS_CACHE_TTL)
        return roles

    @staticmethod
    def find_minimum_role(guild_roles: list[dict[str, Any]]) -> dict[str, Any] | None:
        """Resolves the configured minimum role (default: Prospecto) inside the AOD Discord guild."""
        if not guild_roles:
            return None

        explicit_id = str(getattr(settings, "DISCORD_AOD_MIN_ROLE_ID", "") or "").strip()
        if explicit_id:
            for role in guild_roles:
                if role.get("id") == explicit_id:
                    return role

        target_raw = str(
            getattr(settings, "DISCORD_AOD_MIN_ROLE_NAME", "prospecto") or "prospecto"
        )
        target = _normalize_role_name(target_raw)
        if not target:
            return None

        aliases = [target]
        if target == "prospecto":
            aliases.append("prospect")

        eligible = [r for r in guild_roles if not r.get("managed")]
        exact_matches = [
            r for r in eligible if _normalize_role_name(r.get("name")) in aliases
        ]
        if exact_matches:
            return min(exact_matches, key=lambda r: int(r.get("position") or 0))

        substring_matches = [
            r
            for r in eligible
            if any(alias in _normalize_role_name(r.get("name")) for alias in aliases)
        ]
        if substring_matches:
            return min(substring_matches, key=lambda r: int(r.get("position") or 0))
        return None

    @staticmethod
    def evaluate_member_roles(
        discord_user_id: str,
        member_role_ids: list[str],
        guild_roles: list[dict[str, Any]],
        *,
        is_aod_admin: bool = False,
    ) -> dict[str, Any]:
        """Evaluates a member's AOD Discord roles against the minimum required role (Prospecto)."""
        role_id_set = {str(rid).strip() for rid in (member_role_ids or []) if str(rid).strip()}
        role_map = {str(r.get("id")): r for r in (guild_roles or []) if r.get("id")}

        member_roles = [
            {
                "id": str(role_map[rid]["id"]),
                "name": str(role_map[rid]["name"]),
                "position": int(role_map[rid].get("position") or 0),
                "color": str(role_map[rid].get("color") or ""),
            }
            for rid in role_id_set
            if rid in role_map and not role_map[rid].get("managed")
        ]
        member_roles.sort(key=lambda r: (-r["position"], r["name"].lower()))

        highest_role_name = member_roles[0]["name"] if member_roles else ""
        min_role = DiscordGuildService.find_minimum_role(guild_roles)
        min_role_name = (
            str(min_role["name"])
            if min_role
            else str(getattr(settings, "DISCORD_AOD_MIN_ROLE_NAME", "Prospecto") or "Prospecto")
        )
        allowed_role_ids = set(getattr(settings, "DISCORD_AOD_ALLOWED_ROLE_IDS", []) or [])

        if is_aod_admin:
            has_required_role = True
            reason = "admin_override"
        elif not member_roles:
            has_required_role = False
            reason = "no_aod_roles"
        elif allowed_role_ids:
            has_required_role = any(r["id"] in allowed_role_ids for r in member_roles)
            reason = "allowed_role_match" if has_required_role else "role_below_minimum"
        elif min_role is not None:
            min_pos = int(min_role.get("position") or 0)
            has_required_role = any(r["position"] >= min_pos for r in member_roles)
            reason = "meets_minimum_role" if has_required_role else "role_below_minimum"
        else:
            # No role named 'Prospecto' exists yet on the server, so any real AOD role grants access
            has_required_role = True
            reason = "has_aod_role_fallback"

        return {
            "discord_id": str(discord_user_id),
            "roles": member_roles,
            "role_ids": [r["id"] for r in member_roles],
            "highest_role_name": highest_role_name,
            "has_required_role": has_required_role,
            "min_role_name": min_role_name,
            "min_role_position": int(min_role["position"]) if min_role else None,
            "reason": reason,
        }

    @staticmethod
    def fetch_aod_guild_members(force_refresh: bool = False) -> list[dict[str, Any]]:
        token = normalize_bot_token(settings.DISCORD_BOT_TOKEN)
        if not token or not settings.DISCORD_AOD_GUILD_ID:
            raise DiscordGuildError(
                "DISCORD_BOT_TOKEN no está configurado en el servidor para consultar los integrantes de AOD."
            )

        if not force_refresh:
            cached = cache.get(AOD_MEMBERS_CACHE_KEY)
            if cached:
                return cached

        guild_id = settings.DISCORD_AOD_GUILD_ID
        headers = build_bot_headers(token)
        admin_ids = set(settings.DISCORD_ADMIN_USER_IDS)

        try:
            guild_roles = DiscordGuildService.fetch_aod_guild_roles(
                force_refresh=force_refresh
            )
        except DiscordGuildError:
            guild_roles = []

        members: list[dict[str, Any]] = []
        after: str | None = None

        for _ in range(10):  # Up to 10,000 members safety cap
            params: dict[str, Any] = {"limit": 1000}
            if after:
                params["after"] = after

            response = None
            for attempt in range(2):
                try:
                    response = requests.get(
                        f"{DISCORD_API_BASE}/guilds/{guild_id}/members",
                        headers=headers,
                        params=params,
                        timeout=12,
                    )
                except requests.RequestException as exc:
                    raise DiscordGuildError(
                        f"No se pudo conectar con la API de Discord para obtener los integrantes: {exc}"
                    ) from exc

                if response.status_code == 429 and attempt == 0:
                    try:
                        retry_after = float((response.json() or {}).get("retry_after", 1))
                    except (ValueError, TypeError):
                        retry_after = 1.0
                    if retry_after <= 3.0:
                        time.sleep(max(0.2, retry_after))
                        continue
                break

            assert response is not None

            if response.status_code == 401:
                raise DiscordGuildError(
                    "El DISCORD_BOT_TOKEN es inválido o fue revocado (HTTP 401). "
                    "Verifique que esté pegado el Token del Bot (Discord Portal → Bot → Reset Token) y no el Client Secret."
                )

            if response.status_code in (403, 404):
                err_code, err_msg = _extract_discord_error(response)
                bot_guilds = DiscordGuildService._fetch_bot_guilds(headers)
                if bot_guilds is not None:
                    guild_ids = {g["id"] for g in bot_guilds}
                    if guild_id not in guild_ids:
                        found = (
                            ", ".join(f"{g['name']} ({g['id']})" for g in bot_guilds)
                            if bot_guilds
                            else "ningún servidor"
                        )
                        raise DiscordGuildError(
                            f"El Bot NO está dentro del servidor Angels of Death ({guild_id}). "
                            f"Servidores donde está actualmente: {found}."
                        )
                    raise DiscordGuildError(
                        f"El Bot SÍ está en el servidor AOD ({guild_id}), pero Discord bloqueó la lista de miembros "
                        f"(HTTP {response.status_code}{f', código {err_code}' if err_code else ''}: {err_msg or 'Missing Access'}). "
                        "Active «Server Members Intent» en Discord Developer Portal → tu App → Bot → Privileged Gateway Intents → Save Changes."
                    )

                detail = f" (HTTP {response.status_code}{f', código {err_code}' if err_code else ''}: {err_msg})" if err_msg else ""
                raise DiscordGuildError(
                    f"El Bot no tiene permisos para listar integrantes del servidor AOD ({guild_id}){detail}. "
                    "Asegúrese de invitar el Bot al servidor y activar «Server Members Intent» en Discord Developer Portal → Bot."
                )

            if not response.ok:
                err_code, err_msg = _extract_discord_error(response)
                raise DiscordGuildError(
                    f"Discord devolvió error HTTP {response.status_code}"
                    f"{f' (código {err_code})' if err_code else ''}: {err_msg or 'error desconocido'}."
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
                raw_role_ids = [str(r) for r in (raw.get("roles") or []) if r]
                is_admin = user_id in admin_ids

                if guild_roles:
                    role_eval = DiscordGuildService.evaluate_member_roles(
                        user_id, raw_role_ids, guild_roles, is_aod_admin=is_admin
                    )
                else:
                    role_eval = {
                        "roles": [],
                        "role_ids": raw_role_ids,
                        "highest_role_name": "",
                        "has_required_role": True if (is_admin or raw_role_ids) else True,
                    }

                members.append(
                    {
                        "discord_id": user_id,
                        "discord_username": username,
                        "server_nick": server_nick,
                        "nickname": server_nick or global_name,
                        "display_nickname": display,
                        "avatar_url": DiscordOAuthService.build_avatar_url(user),
                        "is_aod_admin": is_admin,
                        "discord_role_ids": role_eval["role_ids"],
                        "discord_roles": role_eval["roles"],
                        "highest_role_name": role_eval["highest_role_name"],
                        "has_required_role": role_eval["has_required_role"],
                        "_raw_role_ids": raw_role_ids,
                    }
                )

            if len(batch) < 1000 or last_id == after:
                break
            after = last_id

        members.sort(key=lambda item: item["display_nickname"].lower())
        if members:
            cache.set(AOD_MEMBERS_CACHE_KEY, members, AOD_MEMBERS_CACHE_TTL)
            for item in members:
                if item.get("server_nick"):
                    cache.set(
                        f"discord:aod_member_nick:{item['discord_id']}",
                        item["server_nick"],
                        AOD_MEMBERS_CACHE_TTL,
                    )
                cache.set(
                    f"{AOD_MEMBER_RECORD_CACHE_PREFIX}{item['discord_id']}",
                    {
                        "in_guild": True,
                        "nick": item.get("server_nick", ""),
                        "role_ids": item.get("_raw_role_ids", []),
                    },
                    AOD_MEMBERS_CACHE_TTL,
                )
        return members

    @staticmethod
    def fetch_aod_member_record(
        discord_user_id: str,
        *,
        force_refresh: bool = False,
    ) -> dict[str, Any] | None:
        """Fetches a single AOD guild member's server nickname and Discord role IDs."""
        user_id = str(discord_user_id or "").strip()
        token = normalize_bot_token(settings.DISCORD_BOT_TOKEN)
        guild_id = settings.DISCORD_AOD_GUILD_ID
        if not user_id or not token or not guild_id:
            return None

        cache_key = f"{AOD_MEMBER_RECORD_CACHE_PREFIX}{user_id}"
        if not force_refresh:
            cached_rec = cache.get(cache_key)
            if cached_rec is not None:
                return cached_rec
            cached_members = cache.get(AOD_MEMBERS_CACHE_KEY)
            if cached_members:
                for item in cached_members:
                    if str(item.get("discord_id")) == user_id:
                        rec = {
                            "in_guild": True,
                            "nick": str(item.get("server_nick") or "").strip(),
                            "role_ids": list(item.get("_raw_role_ids") or item.get("discord_role_ids") or []),
                        }
                        cache.set(cache_key, rec, AOD_MEMBERS_CACHE_TTL)
                        return rec

        try:
            resp = requests.get(
                f"{DISCORD_API_BASE}/guilds/{guild_id}/members/{user_id}",
                headers=build_bot_headers(token),
                timeout=8,
            )
            if resp.status_code == 404:
                rec = {"in_guild": False, "nick": "", "role_ids": []}
                cache.set(cache_key, rec, 60)
                return rec
            if not resp.ok:
                return None
            raw = resp.json() if resp.content else {}
            if not isinstance(raw, dict):
                return None
            nick = str(raw.get("nick") or "").strip()
            role_ids = [str(r) for r in (raw.get("roles") or []) if r]
            rec = {"in_guild": True, "nick": nick, "role_ids": role_ids}
            cache.set(cache_key, rec, AOD_MEMBERS_CACHE_TTL)
            cache.set(f"discord:aod_member_nick:{user_id}", nick, AOD_MEMBERS_CACHE_TTL)
            return rec
        except (requests.RequestException, ValueError):
            return None

    @staticmethod
    def fetch_aod_member_server_nick(
        discord_user_id: str,
        *,
        force_refresh: bool = False,
    ) -> str:
        """Returns the member's server-specific nickname inside Angels of Death Discord (empty if none)."""
        user_id = str(discord_user_id or "").strip()
        if not force_refresh and user_id:
            cached_nick = cache.get(f"discord:aod_member_nick:{user_id}")
            if cached_nick is not None:
                return str(cached_nick)
        record = DiscordGuildService.fetch_aod_member_record(
            user_id, force_refresh=force_refresh
        )
        if not record or not record.get("in_guild"):
            return ""
        return str(record.get("nick") or "").strip()

    @staticmethod
    def diagnose_aod_bot() -> dict[str, Any]:
        """Runs a live step-by-step diagnostic of the Discord Bot token, guilds, and Server Members Intent."""
        token = normalize_bot_token(settings.DISCORD_BOT_TOKEN)
        aod_guild_id = settings.DISCORD_AOD_GUILD_ID
        nacion_guild_id = settings.DISCORD_NACION_RP_GUILD_ID

        result: dict[str, Any] = {
            "bot_configured": bool(token),
            "token_valid": False,
            "bot_user": None,
            "aod_guild_id": aod_guild_id,
            "nacion_rp_guild_id": nacion_guild_id,
            "guilds": [],
            "in_aod_guild": False,
            "in_nacion_rp_guild": False,
            "members_intent_ok": False,
            "members_count": 0,
            "sample_members": [],
            "error": "",
        }

        if not token:
            result["error"] = (
                "La variable DISCORD_BOT_TOKEN está vacía en el servidor (Dokploy → Environment)."
            )
            return result

        headers = build_bot_headers(token)

        # Step 1: Validate bot token via /users/@me
        try:
            me_resp = requests.get(
                f"{DISCORD_API_BASE}/users/@me",
                headers=headers,
                timeout=10,
            )
        except requests.RequestException as exc:
            result["error"] = f"Error de red conectando con Discord API: {exc}"
            return result

        if not me_resp.ok:
            err_code, err_msg = _extract_discord_error(me_resp)
            result["error"] = (
                f"DISCORD_BOT_TOKEN rechazado por Discord (HTTP {me_resp.status_code}"
                f"{f', código {err_code}' if err_code else ''}: {err_msg or 'Unauthorized'}). "
                "Revise que sea el Bot Token (Bot → Reset Token) y no el Client Secret."
            )
            return result

        me_data = me_resp.json() if me_resp.content else {}
        result["token_valid"] = True
        result["bot_user"] = {
            "id": str(me_data.get("id", "")),
            "username": str(me_data.get("username", "")),
        }

        # Step 2: Check which guilds the bot is actually in
        guilds = DiscordGuildService._fetch_bot_guilds(headers) or []
        result["guilds"] = guilds
        guild_ids = {g["id"] for g in guilds}
        result["in_aod_guild"] = aod_guild_id in guild_ids
        result["in_nacion_rp_guild"] = nacion_guild_id in guild_ids

        # Step 3: Attempt to fetch AOD guild members (tests Server Members Intent) & roles
        try:
            members = DiscordGuildService.fetch_aod_guild_members(force_refresh=True)
            result["members_intent_ok"] = True
            result["members_count"] = len(members)
            result["sample_members"] = [m["display_nickname"] for m in members[:12]]
        except DiscordGuildError as exc:
            result["error"] = str(exc)

        try:
            guild_roles = DiscordGuildService.fetch_aod_guild_roles(force_refresh=False)
            min_role = DiscordGuildService.find_minimum_role(guild_roles)
            min_pos = int(min_role["position"]) if min_role else None
            allowed_ids = set(getattr(settings, "DISCORD_AOD_ALLOWED_ROLE_IDS", []) or [])
            visible_roles = [r for r in guild_roles if not r.get("managed")]
            result["roles_count"] = len(visible_roles)
            result["min_role_name"] = settings.DISCORD_AOD_MIN_ROLE_NAME
            result["min_role_matched"] = (
                {
                    "id": min_role["id"],
                    "name": min_role["name"],
                    "position": min_role["position"],
                    "color": min_role["color"],
                }
                if min_role
                else None
            )
            result["roles"] = [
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
                }
                for r in visible_roles
            ]
        except DiscordGuildError:
            result["roles_count"] = 0
            result["min_role_name"] = settings.DISCORD_AOD_MIN_ROLE_NAME
            result["min_role_matched"] = None
            result["roles"] = []

        # Step 4: Inspect Bitácora and Historia channels
        channel_type_names = {
            0: "Texto",
            2: "Voz",
            4: "Categoría",
            5: "Anuncios",
            11: "Hilo público",
            12: "Hilo privado",
            15: "Foro",
        }
        channels_check: list[dict[str, Any]] = []
        for label, ch_id in [
            ("Bitácora", settings.DISCORD_AOD_BITACORA_CHANNEL_ID),
            ("Historia", settings.DISCORD_AOD_HISTORIA_CHANNEL_ID),
        ]:
            if not ch_id:
                continue
            entry: dict[str, Any] = {
                "label": label,
                "channel_id": ch_id,
                "accessible": False,
                "name": "",
                "type_name": "",
                "guild_id": "",
                "error": "",
            }
            try:
                ch_resp = requests.get(
                    f"{DISCORD_API_BASE}/channels/{ch_id}",
                    headers=headers,
                    timeout=8,
                )
                if ch_resp.ok:
                    ch_data = ch_resp.json() if ch_resp.content else {}
                    ch_type = ch_data.get("type")
                    entry["accessible"] = True
                    entry["name"] = str(ch_data.get("name") or "")
                    entry["type_name"] = channel_type_names.get(ch_type, f"Tipo {ch_type}")
                    entry["guild_id"] = str(ch_data.get("guild_id") or "")
                else:
                    code, msg = _extract_discord_error(ch_resp)
                    entry["error"] = (
                        f"HTTP {ch_resp.status_code}"
                        f"{f' (código {code})' if code else ''}: {msg or 'Sin acceso'}"
                    )
            except requests.RequestException as exc:
                entry["error"] = str(exc)
            channels_check.append(entry)

        result["channels_check"] = channels_check
        return result
