from typing import Any

from django.conf import settings
from django.http import HttpResponseBase
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck, SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import RefreshToken


def _enforce_csrf(request) -> None:
    check = CSRFCheck(lambda req: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF Failed: {reason}")


def issue_jwt_cookies(response: HttpResponseBase, user, profile=None) -> dict[str, str]:
    """Generates signed rotating JWT refresh + short-lived access tokens and attaches them as HttpOnly cookies."""
    refresh = RefreshToken.for_user(user)
    if profile is not None:
        refresh["discord_id"] = str(profile.discord_id)
        refresh["is_aod_admin"] = bool(profile.is_aod_admin)
        if getattr(profile, "highest_role_name", ""):
            refresh["role"] = str(profile.highest_role_name)

    access_token = str(refresh.access_token)
    refresh_token = str(refresh)

    access_max_age = int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds())
    refresh_max_age = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())

    cookie_kwargs: dict[str, Any] = {
        "httponly": True,
        "secure": settings.SESSION_COOKIE_SECURE,
        "samesite": settings.SESSION_COOKIE_SAMESITE,
    }

    response.set_cookie(
        settings.JWT_ACCESS_COOKIE_NAME,
        access_token,
        max_age=access_max_age,
        path="/api/",
        **cookie_kwargs,
    )
    # Scope refresh token strictly to /api/auth/ so it is never sent on regular operational requests
    response.set_cookie(
        settings.JWT_REFRESH_COOKIE_NAME,
        refresh_token,
        max_age=refresh_max_age,
        path="/api/auth/",
        **cookie_kwargs,
    )
    return {"access": access_token, "refresh": refresh_token}


def clear_jwt_cookies(response: HttpResponseBase) -> None:
    response.delete_cookie(
        settings.JWT_ACCESS_COOKIE_NAME,
        path="/api/",
        samesite=settings.SESSION_COOKIE_SAMESITE,
    )
    response.delete_cookie(
        settings.JWT_REFRESH_COOKIE_NAME,
        path="/api/auth/",
        samesite=settings.SESSION_COOKIE_SAMESITE,
    )


def blacklist_refresh_cookie(request) -> bool:
    """Blacklists the refresh token present in the HttpOnly cookie (if any) so it cannot be reused."""
    raw_refresh = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
    if not raw_refresh:
        return False
    try:
        token = RefreshToken(raw_refresh)
        token.blacklist()
        return True
    except TokenError:
        return False


class CookieJWTAuthentication(JWTAuthentication):
    """Authenticates requests via Authorization: Bearer <jwt> OR HttpOnly JWT access cookie (with CSRF check on mutations)."""

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            if raw_token is None:
                return None
            validated_token = self.get_validated_token(raw_token)
            return self.get_user(validated_token), validated_token

        raw_cookie = request.COOKIES.get(settings.JWT_ACCESS_COOKIE_NAME)
        if not raw_cookie:
            return None

        try:
            validated_token = self.get_validated_token(raw_cookie)
        except (InvalidToken, TokenError):
            # Mark expired/invalid JWT cookie so AllowAny endpoints (like token/refresh) still work,
            # while protected endpoints fall through cleanly to 401 Unauthorized.
            request._jwt_cookie_invalid = True
            return None

        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            _enforce_csrf(request)

        return self.get_user(validated_token), validated_token


class SafeSessionAuthentication(SessionAuthentication):
    """Session fallback that yields to JWT expiration whenever a browser has active JWT cookies."""

    def authenticate(self, request):
        if getattr(request, "_jwt_cookie_invalid", False) or (
            settings.JWT_REFRESH_COOKIE_NAME in request.COOKIES
            and settings.JWT_ACCESS_COOKIE_NAME not in request.COOKIES
        ):
            return None
        return super().authenticate(request)
