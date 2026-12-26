import base64
import hashlib
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from django.conf import settings
from django.db import models

ENC_PREFIX = "enc::v1::"


def _normalize_fernet_key(raw_key: str) -> bytes:
    """Accepts either a valid 32-byte urlsafe base64 Fernet key or derives one deterministically via SHA-256."""
    cleaned = raw_key.strip()
    candidate = cleaned.encode("utf-8")
    try:
        Fernet(candidate)
        return candidate
    except Exception:
        digest = hashlib.sha256(b"aod-fernet-v1:" + candidate).digest()
        return base64.urlsafe_b64encode(digest)


def _derive_fallback_key(secret_key: str) -> bytes:
    digest = hashlib.sha256(
        b"aod-field-encryption-fallback-v1:" + secret_key.encode("utf-8")
    ).digest()
    return base64.urlsafe_b64encode(digest)


@lru_cache(maxsize=8)
def _build_cipher(
    primary_key: str, previous_keys_tuple: tuple[str, ...], secret_key: str
) -> MultiFernet:
    keys: list[bytes] = []
    if primary_key.strip():
        keys.append(_normalize_fernet_key(primary_key))
    for prev in previous_keys_tuple:
        if prev.strip():
            keys.append(_normalize_fernet_key(prev))
    # Always append the secret-derived fallback at the end so legacy rows remain readable during key rotation
    fallback = _derive_fallback_key(secret_key)
    if fallback not in keys:
        keys.append(fallback)
    return MultiFernet([Fernet(k) for k in keys])


def get_field_cipher() -> MultiFernet:
    primary = str(getattr(settings, "FIELD_ENCRYPTION_KEY", "") or "")
    previous = tuple(getattr(settings, "FIELD_ENCRYPTION_PREVIOUS_KEYS", []) or [])
    secret = str(getattr(settings, "SECRET_KEY", "") or "")
    return _build_cipher(primary, previous, secret)


def is_encrypted_value(value: str | None) -> bool:
    return bool(isinstance(value, str) and value.startswith(ENC_PREFIX))


def encrypt_value(value: str | None) -> str:
    if value is None:
        return ""
    text = str(value)
    if not text:
        return ""
    if text.startswith(ENC_PREFIX):
        return text
    token = get_field_cipher().encrypt(text.encode("utf-8")).decode("ascii")
    return f"{ENC_PREFIX}{token}"


def decrypt_value(value: str | None) -> str:
    if value is None:
        return ""
    text = str(value)
    if not text:
        return ""
    if not text.startswith(ENC_PREFIX):
        return text
    token = text[len(ENC_PREFIX) :].encode("ascii")
    try:
        return get_field_cipher().decrypt(token).decode("utf-8")
    except InvalidToken:
        # Return empty string rather than leaking ciphertext or crashing reads if a key was lost
        return ""


class EncryptedTextField(models.TextField):
    """Transparently encrypts string data at rest using Fernet (AES-128-CBC + HMAC-SHA256)."""

    def from_db_value(self, value, expression, connection):
        if value is None:
            return value
        return decrypt_value(value)

    def to_python(self, value):
        if value is None or not isinstance(value, str):
            return value
        return decrypt_value(value)

    def get_prep_value(self, value):
        value = super().get_prep_value(value)
        if value is None or value == "":
            return value
        return encrypt_value(value)


class EncryptedCharField(EncryptedTextField):
    """Encrypted string field stored as TEXT in DB so Fernet ciphertext is never truncated."""


class EncryptedURLField(EncryptedTextField):
    """Encrypted URL field (used for sensitive Discord Webhook URLs containing secret tokens)."""
