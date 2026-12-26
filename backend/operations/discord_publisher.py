import json
import os
import re
import time
import unicodedata
from contextlib import ExitStack
from dataclasses import dataclass

import requests
from django.conf import settings
from django.utils import timezone

from accounts.services import build_bot_headers, normalize_bot_token

from .formatters import format_business_story_discord, format_formal_bitacora
from .models import BusinessStory, CriminalAct, DiscordChannelConfig

DISCORD_API_BASE = "https://discord.com/api/v10"
WEBHOOK_URL_PATTERN = re.compile(
    r"^https://(?:ptb\.|canary\.)?(?:discord\.com|discordapp\.com)/api/webhooks/\d+/[A-Za-z0-9._-]+(?:\?.*)?$"
)
SNOWFLAKE_PATTERN = re.compile(r"^\d{15,22}$")

# Internal Angels of Death (Guild 1572216667205804065) per-crime Bitácora channels
AOD_INTERNAL_CRIME_CHANNELS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("Autos", "1572216669231775775", ("robo a vehiculo", "vehiculo", "auto", "desguace")),
    ("ZR", "1572216669231775776", ("zr", "zona roja")),
    ("Badulaque (24/7)", "1572216669231775777", ("badulaque", "24/7", "tienda")),
    ("Licorería", "1572216669231775778", ("licoreria", "licoleria")),
    ("Casas", "1572216669231775779", ("robo a casa", "casa")),
    ("Fleeca", "1572216669231775780", ("fleeca", "flecca", "banco estado")),
    ("Joyería", "1572216669231775781", ("joyeria",)),
    ("Yate", "1572216669231775782", ("yate",)),
    ("Contenedores", "1572216669231775783", ("container", "contenedor")),
    ("Bobcat", "1572216669231775784", ("bobcat",)),
    ("Banco Paleto", "1572216669382774815", ("paleto",)),
    ("Banco Central", "1572216669382774816", ("banco central",)),
    ("Secuestros PD", "1572216669382774817", ("secuestro pd", "secuestro policia", "secuestro")),
)


def _normalize_crime_key(value: str | None) -> str:
    text = unicodedata.normalize("NFKD", (value or "").strip().lower())
    return "".join(ch for ch in text if not unicodedata.combining(ch))


def resolve_aod_internal_channel(crime_type: str | None) -> tuple[str, str] | None:
    """Maps a crime_type to its dedicated internal Angels of Death Discord (label, channel_id)."""
    norm = _normalize_crime_key(crime_type)
    if not norm:
        return None
    for label, channel_id, keywords in AOD_INTERNAL_CRIME_CHANNELS:
        for kw in keywords:
            if kw == "zr":
                if norm == "zr" or re.search(r"\bzr\b", norm):
                    return label, channel_id
            elif kw in norm:
                return label, channel_id
    return None


class DiscordPublishError(Exception):
    """Raised when sending a message to Discord fails."""


@dataclass(frozen=True)
class DiscordPublishResult:
    message_id: str
    channel_config: DiscordChannelConfig | None
    skipped_duplicate: bool = False


def is_valid_discord_webhook_url(url: str) -> bool:
    return bool(url and WEBHOOK_URL_PATTERN.match(url.strip()))


def is_valid_discord_snowflake(value: str) -> bool:
    return bool(value and SNOWFLAKE_PATTERN.match(value.strip()))


def ensure_default_aod_channel() -> DiscordChannelConfig | None:
    """Seeds the default La Nacion RP OD bitacora channel for OD 2 AOD when no configs exist yet."""
    if DiscordChannelConfig.objects.exists():
        return None
    channel_id = settings.DISCORD_AOD_BITACORA_CHANNEL_ID
    if channel_id and is_valid_discord_snowflake(channel_id):
        return DiscordChannelConfig.objects.create(
            name="Bitácora OD 2 AOD (La Nación RP OD)",
            server_type=DiscordChannelConfig.ServerType.NACION_RP,
            guild_id=settings.DISCORD_NACION_RP_GUILD_ID,
            delivery_mode=DiscordChannelConfig.DeliveryMode.BOT,
            channel_id=channel_id,
            is_default=True,
            is_active=True,
        )
    return None


def resolve_channel_config(config_id: int | None = None) -> DiscordChannelConfig | None:
    ensure_default_aod_channel()
    if config_id:
        return DiscordChannelConfig.objects.filter(pk=config_id, is_active=True).first()
    return (
        DiscordChannelConfig.objects.filter(is_active=True, is_default=True).first()
        or DiscordChannelConfig.objects.filter(is_active=True).first()
    )


def _build_payload(content: str, username: str = "Angels of Death | Bitácoras") -> dict:
    if len(content) <= 2000:
        return {"content": content, "username": username}
    return {
        "username": username,
        "embeds": [
            {
                "title": "BITÁCORA OFICIAL | ANGELS OF DEATH (AOD)",
                "description": content[:4090],
                "color": 0xB91C1C,
            }
        ],
    }


def _send_webhook(webhook_url: str, content: str, image_paths: list[str]) -> str:
    if not is_valid_discord_webhook_url(webhook_url):
        raise DiscordPublishError(
            "La URL del Webhook de Discord no es válida. Debe comenzar con https://discord.com/api/webhooks/."
        )

    separator = "&" if "?" in webhook_url else "?"
    target_url = f"{webhook_url}{separator}wait=true"
    payload = _build_payload(content)

    try:
        if image_paths:
            with ExitStack() as stack:
                files = {}
                for index, path in enumerate(image_paths[:10]):
                    if os.path.isfile(path):
                        handle = stack.enter_context(open(path, "rb"))
                        files[f"files[{index}]"] = (os.path.basename(path), handle)
                response = requests.post(
                    target_url,
                    data={"payload_json": json.dumps(payload)},
                    files=files,
                    timeout=15,
                )
        else:
            response = requests.post(target_url, json=payload, timeout=15)
        response.raise_for_status()
        data = response.json() if response.content else {}
        return str(data.get("id", ""))
    except requests.RequestException as exc:
        raise DiscordPublishError(f"Error al publicar mediante Webhook de Discord: {exc}") from exc


def _send_bot_message(
    channel_id: str,
    content: str,
    image_paths: list[str],
    *,
    nonce: str | None = None,
    thread_title: str | None = None,
) -> str:
    token = normalize_bot_token(settings.DISCORD_BOT_TOKEN)
    if not token:
        raise DiscordPublishError(
            "DISCORD_BOT_TOKEN no está configurado en el servidor para el envío mediante Bot."
        )
    if not is_valid_discord_snowflake(channel_id):
        raise DiscordPublishError("El ID del canal de Discord no es válido.")

    url = f"{DISCORD_API_BASE}/channels/{channel_id}/messages"
    headers = build_bot_headers(token)
    payload = _build_payload(content)
    payload.pop("username", None)
    if nonce:
        payload["nonce"] = str(nonce)[:25]
        payload["enforce_nonce"] = True

    def _post_to(target_url: str, body_payload: dict) -> requests.Response:
        if image_paths:
            with ExitStack() as stack:
                files = {}
                for index, path in enumerate(image_paths[:10]):
                    if os.path.isfile(path):
                        handle = stack.enter_context(open(path, "rb"))
                        files[f"files[{index}]"] = (os.path.basename(path), handle)
                return requests.post(
                    target_url,
                    headers=headers,
                    data={"payload_json": json.dumps(body_payload)},
                    files=files,
                    timeout=15,
                )
        return requests.post(target_url, headers=headers, json=body_payload, timeout=15)

    try:
        response = _post_to(url, payload)
        if not response.ok:
            err_code = None
            err_msg = ""
            try:
                err_data = response.json()
                if isinstance(err_data, dict):
                    err_code = err_data.get("code")
                    err_msg = str(err_data.get("message") or "")
            except ValueError:
                pass

            # Auto-handle Discord Forum channels (type 15 -> code 220001): create a forum post thread instead
            if err_code == 220001:
                forum_payload = {
                    "name": (thread_title or "Registro AOD")[:100],
                    "message": {k: v for k, v in payload.items() if k not in ("nonce", "enforce_nonce")},
                }
                forum_resp = _post_to(f"{DISCORD_API_BASE}/channels/{channel_id}/threads", forum_payload)
                if forum_resp.ok:
                    fdata = forum_resp.json() if forum_resp.content else {}
                    return str(fdata.get("id", ""))

            if response.status_code == 403:
                if err_code == 50001:
                    raise DiscordPublishError(
                        f"Discord rechazó el envío al canal {channel_id} (HTTP 403 · código 50001: Missing Access). "
                        "El Bot no tiene acceso a este canal: si es un canal privado, debe agregar el rol/usuario del Bot con permiso «Ver canal», «Enviar mensajes» y «Adjuntar archivos» en la configuración de ese canal."
                    )
                if err_code == 50013:
                    raise DiscordPublishError(
                        f"Discord rechazó el envío al canal {channel_id} (HTTP 403 · código 50013: Missing Permissions). "
                        "En los permisos del canal/hilo falta otorgar al Bot «Enviar mensajes», «Enviar mensajes en hilos» o «Adjuntar archivos»."
                    )
            detail = f"{response.status_code} ({err_code}: {err_msg})" if err_msg else f"HTTP {response.status_code}"
            raise DiscordPublishError(
                f"Error al publicar mediante Bot de Discord en canal {channel_id}: {detail}"
            )
        data = response.json() if response.content else {}
        return str(data.get("id", ""))
    except DiscordPublishError:
        raise
    except requests.RequestException as exc:
        raise DiscordPublishError(f"Error al publicar mediante Bot de Discord: {exc}") from exc


class DiscordPublisher:
    @staticmethod
    def publish_act_internal(
        act: CriminalAct,
        *,
        force_resend: bool = False,
    ) -> DiscordPublishResult:
        """Publishes a CriminalAct exclusively to its mapped internal Angels of Death Discord channel."""
        internal_target = resolve_aod_internal_channel(act.crime_type)
        if internal_target is None:
            raise DiscordPublishError(
                f"El delito «{act.crime_type}» no tiene un canal interno de Angels of Death asignado."
            )
        internal_label, internal_channel_id = internal_target

        claim_filters: dict = {"pk": act.pk, "discord_publishing": False}
        if not force_resend:
            claim_filters["aod_internal_published"] = False

        claimed = CriminalAct.objects.filter(**claim_filters).update(
            discord_publishing=True
        )
        if not claimed:
            act.refresh_from_db()
            return DiscordPublishResult(
                message_id=act.aod_internal_message_id,
                channel_config=None,
                skipped_duplicate=True,
            )

        try:
            act.refresh_from_db()
            if not act.bitacora_text:
                act.bitacora_text = format_formal_bitacora(act)

            image_paths = [
                ev.image.path
                for ev in act.evidence_images.all()
                if ev.image and getattr(ev.image, "path", None)
            ]
            nonce = (
                f"aod-int-{act.pk}-{int(time.time() // 30)}"
                if force_resend
                else f"aod-int-{act.pk}"
            )
            act.aod_internal_channel_id = internal_channel_id
            try:
                int_msg_id = _send_bot_message(
                    internal_channel_id,
                    act.bitacora_text,
                    image_paths,
                    nonce=nonce,
                    thread_title=f"Bitácora AOD — {internal_label}",
                )
            except DiscordPublishError as exc:
                act.aod_internal_last_error = str(exc)
                act.discord_publishing = False
                act.save(
                    update_fields=[
                        "aod_internal_channel_id",
                        "aod_internal_last_error",
                        "discord_publishing",
                    ]
                )
                raise

            act.aod_internal_published = True
            act.aod_internal_message_id = int_msg_id
            act.aod_internal_last_error = ""
            act.discord_publishing = False
            act.save(
                update_fields=[
                    "bitacora_text",
                    "aod_internal_published",
                    "aod_internal_channel_id",
                    "aod_internal_message_id",
                    "aod_internal_last_error",
                    "discord_publishing",
                ]
            )
            return DiscordPublishResult(
                message_id=int_msg_id,
                channel_config=None,
                skipped_duplicate=False,
            )
        finally:
            CriminalAct.objects.filter(pk=act.pk, discord_publishing=True).update(
                discord_publishing=False
            )

    @staticmethod
    def publish_act(
        act: CriminalAct,
        channel_config: DiscordChannelConfig | None = None,
        *,
        force_resend: bool = False,
        mirror_internal: bool = True,
    ) -> DiscordPublishResult:
        # Atomic DB claim prevents duplicate messages across concurrent requests / workers.
        claim_filters: dict = {"pk": act.pk, "discord_publishing": False}
        if not force_resend:
            claim_filters["discord_published"] = False

        claimed = CriminalAct.objects.filter(**claim_filters).update(
            discord_publishing=True
        )
        if not claimed:
            act.refresh_from_db()
            return DiscordPublishResult(
                message_id=act.discord_message_id,
                channel_config=act.discord_channel_config,
                skipped_duplicate=True,
            )

        try:
            act.refresh_from_db()
            if not act.bitacora_text:
                act.bitacora_text = format_formal_bitacora(act)

            image_paths = [
                ev.image.path
                for ev in act.evidence_images.all()
                if ev.image and getattr(ev.image, "path", None)
            ]

            nonce = (
                f"aod-act-{act.pk}-{int(time.time() // 30)}"
                if force_resend
                else f"aod-act-{act.pk}"
            )

            try:
                if channel_config is not None:
                    if channel_config.delivery_mode == DiscordChannelConfig.DeliveryMode.BOT:
                        message_id = _send_bot_message(
                            channel_config.channel_id,
                            act.bitacora_text,
                            image_paths,
                            nonce=nonce,
                        )
                    else:
                        message_id = _send_webhook(
                            channel_config.webhook_url,
                            act.bitacora_text,
                            image_paths,
                        )
                elif settings.DISCORD_AOD_WEBHOOK_URL:
                    message_id = _send_webhook(
                        settings.DISCORD_AOD_WEBHOOK_URL,
                        act.bitacora_text,
                        image_paths,
                    )
                elif settings.DISCORD_BOT_TOKEN and settings.DISCORD_AOD_BITACORA_CHANNEL_ID:
                    message_id = _send_bot_message(
                        settings.DISCORD_AOD_BITACORA_CHANNEL_ID,
                        act.bitacora_text,
                        image_paths,
                        nonce=nonce,
                    )
                else:
                    raise DiscordPublishError(
                        "No hay ningún canal o Webhook de Discord configurado. "
                        "Configure DISCORD_BOT_TOKEN o un Webhook en la pestaña Discord."
                    )
            except DiscordPublishError as exc:
                act.discord_last_error = str(exc)
                act.discord_publishing = False
                act.save(update_fields=["discord_last_error", "discord_publishing"])
                raise

            act.discord_published = True
            act.discord_published_at = timezone.now()
            act.discord_channel_config = channel_config
            act.discord_message_id = message_id
            act.discord_last_error = ""
            act.discord_publishing = False

            # Mirror bitácora automatically to the dedicated internal AOD Discord channel (if matched)
            primary_channel_id = (
                channel_config.channel_id
                if (channel_config and channel_config.delivery_mode == DiscordChannelConfig.DeliveryMode.BOT)
                else (settings.DISCORD_AOD_BITACORA_CHANNEL_ID if not settings.DISCORD_AOD_WEBHOOK_URL else "")
            )
            internal_target = (
                resolve_aod_internal_channel(act.crime_type) if mirror_internal else None
            )
            if (
                internal_target is not None
                and normalize_bot_token(settings.DISCORD_BOT_TOKEN)
                and (force_resend or not act.aod_internal_published)
            ):
                internal_label, internal_channel_id = internal_target
                if internal_channel_id != primary_channel_id:
                    internal_nonce = (
                        f"aod-int-{act.pk}-{int(time.time() // 30)}"
                        if force_resend
                        else f"aod-int-{act.pk}"
                    )
                    act.aod_internal_channel_id = internal_channel_id
                    try:
                        int_msg_id = _send_bot_message(
                            internal_channel_id,
                            act.bitacora_text,
                            image_paths,
                            nonce=internal_nonce,
                            thread_title=f"Bitácora AOD — {internal_label}",
                        )
                        act.aod_internal_published = True
                        act.aod_internal_message_id = int_msg_id
                        act.aod_internal_last_error = ""
                    except DiscordPublishError as int_exc:
                        act.aod_internal_last_error = str(int_exc)

            act.save(
                update_fields=[
                    "bitacora_text",
                    "discord_published",
                    "discord_published_at",
                    "discord_channel_config",
                    "discord_message_id",
                    "discord_last_error",
                    "discord_publishing",
                    "aod_internal_published",
                    "aod_internal_channel_id",
                    "aod_internal_message_id",
                    "aod_internal_last_error",
                ]
            )
            return DiscordPublishResult(
                message_id=message_id,
                channel_config=channel_config,
                skipped_duplicate=False,
            )
        finally:
            CriminalAct.objects.filter(pk=act.pk, discord_publishing=True).update(
                discord_publishing=False
            )

    @staticmethod
    def send_test_message(channel_config: DiscordChannelConfig) -> str:
        content = (
            "🔔 **VERIFICACIÓN DE CONEXIÓN | ANGELS OF DEATH (AOD)**\n"
            f"Canal configurado correctamente: **{channel_config.name}** "
            f"(Servidor `{channel_config.guild_id or 'N/A'}`).\n"
            "La plataforma operativa AOD se encuentra enlazada para la emisión de bitácoras formales."
        )
        nonce = f"aod-test-{channel_config.pk}-{int(time.time() // 15)}"
        if channel_config.delivery_mode == DiscordChannelConfig.DeliveryMode.BOT:
            return _send_bot_message(
                channel_config.channel_id,
                content,
                [],
                nonce=nonce,
            )
        return _send_webhook(channel_config.webhook_url, content, [])

    @staticmethod
    def publish_story(
        story: BusinessStory,
        *,
        target: str = "historia",
        force_resend: bool = False,
    ) -> DiscordPublishResult:
        target_key = "bitacora" if str(target).lower() == "bitacora" else "historia"
        claim_filters: dict = {"pk": story.pk, "discord_publishing": False}
        if not force_resend:
            claim_filters["discord_published"] = False

        claimed = BusinessStory.objects.filter(**claim_filters).update(
            discord_publishing=True
        )
        if not claimed:
            story.refresh_from_db()
            return DiscordPublishResult(
                message_id=story.discord_message_id,
                channel_config=None,
                skipped_duplicate=True,
            )

        try:
            story.refresh_from_db()
            content = format_business_story_discord(story)
            image_paths = [
                img.image.path
                for img in story.images.all()
                if img.image and getattr(img.image, "path", None)
            ]
            nonce = (
                f"aod-st-{story.pk}-{target_key[:3]}-{int(time.time() // 30)}"
                if force_resend
                else f"aod-st-{story.pk}-{target_key[:3]}"
            )
            title = f"Historia AOD — {story.contact_name} ({story.get_deal_type_display()})"

            try:
                if target_key == "bitacora":
                    cfg = resolve_channel_config(None)
                    if cfg is not None:
                        if cfg.delivery_mode == DiscordChannelConfig.DeliveryMode.BOT:
                            message_id = _send_bot_message(
                                cfg.channel_id,
                                content,
                                image_paths,
                                nonce=nonce,
                                thread_title=title,
                            )
                        else:
                            message_id = _send_webhook(cfg.webhook_url, content, image_paths)
                    elif settings.DISCORD_AOD_WEBHOOK_URL:
                        message_id = _send_webhook(
                            settings.DISCORD_AOD_WEBHOOK_URL, content, image_paths
                        )
                    elif settings.DISCORD_AOD_BITACORA_CHANNEL_ID:
                        message_id = _send_bot_message(
                            settings.DISCORD_AOD_BITACORA_CHANNEL_ID,
                            content,
                            image_paths,
                            nonce=nonce,
                            thread_title=title,
                        )
                    else:
                        raise DiscordPublishError(
                            "No hay canal de Bitácora configurado en Discord."
                        )
                else:
                    webhook_url = (settings.DISCORD_AOD_HISTORIA_WEBHOOK_URL or "").strip()
                    channel_id = settings.DISCORD_AOD_HISTORIA_CHANNEL_ID
                    if webhook_url:
                        message_id = _send_webhook(webhook_url, content, image_paths)
                    elif channel_id and is_valid_discord_snowflake(channel_id):
                        message_id = _send_bot_message(
                            channel_id,
                            content,
                            image_paths,
                            nonce=nonce,
                            thread_title=title,
                        )
                    else:
                        raise DiscordPublishError(
                            "Configure DISCORD_AOD_HISTORIA_CHANNEL_ID (Bot) o DISCORD_AOD_HISTORIA_WEBHOOK_URL (Webhook)."
                        )
            except DiscordPublishError as exc:
                story.discord_last_error = str(exc)
                story.discord_publishing = False
                story.save(update_fields=["discord_last_error", "discord_publishing"])
                raise

            story.discord_published = True
            story.discord_published_at = timezone.now()
            story.discord_message_id = message_id
            story.discord_last_error = ""
            story.discord_publishing = False
            story.save(
                update_fields=[
                    "discord_published",
                    "discord_published_at",
                    "discord_message_id",
                    "discord_last_error",
                    "discord_publishing",
                ]
            )
            return DiscordPublishResult(
                message_id=message_id,
                channel_config=None,
                skipped_duplicate=False,
            )
        finally:
            BusinessStory.objects.filter(pk=story.pk, discord_publishing=True).update(
                discord_publishing=False
            )
