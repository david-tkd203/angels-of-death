from io import BytesIO

from django.conf import settings
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}


class SecurityHeadersMiddleware:
    """Adds defense-in-depth HTTP security headers and prevents caching of API responses."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response.setdefault("X-Content-Type-Options", "nosniff")
        response.setdefault("X-Frame-Options", "DENY")
        response.setdefault(
            "Referrer-Policy",
            getattr(settings, "SECURE_REFERRER_POLICY", "same-origin"),
        )
        response.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
        )
        if request.path.startswith("/api/"):
            response["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
            response["Pragma"] = "no-cache"
        return response


def validate_uploaded_image(uploaded_file) -> None:
    """Validates image size and actual binary signature using Pillow (rejects spoofed files & scripts)."""
    if uploaded_file is None:
        return

    max_mb = int(getattr(settings, "MAX_IMAGE_UPLOAD_MB", 10) or 10)
    max_bytes = max_mb * 1024 * 1024
    file_size = getattr(uploaded_file, "size", None)
    if file_size is not None and file_size > max_bytes:
        raise serializers.ValidationError(
            f"La imagen supera el límite permitido de {max_mb} MB."
        )

    pos = uploaded_file.tell() if hasattr(uploaded_file, "tell") else None
    try:
        raw_bytes = uploaded_file.read()
        if len(raw_bytes) > max_bytes:
            raise serializers.ValidationError(
                f"La imagen supera el límite permitido de {max_mb} MB."
            )
        with Image.open(BytesIO(raw_bytes)) as img:
            img_format = (img.format or "").upper()
            img.verify()
        if img_format not in ALLOWED_IMAGE_FORMATS:
            raise serializers.ValidationError(
                "Formato de imagen no permitido. Solo se aceptan PNG, JPG, WEBP o GIF."
            )
    except serializers.ValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise serializers.ValidationError(
            "El archivo subido no es una imagen válida o está corrupto."
        ) from exc
    finally:
        if pos is not None and hasattr(uploaded_file, "seek"):
            uploaded_file.seek(pos)
