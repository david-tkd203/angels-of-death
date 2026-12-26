from django.urls import path

from .views import (
    AuditLogListView,
    AuthConfigView,
    CsrfCookieView,
    CurrentUserView,
    DevLoginView,
    DiscordBotStatusView,
    DiscordCallbackView,
    DiscordLoginView,
    JWTRefreshView,
    LogoutView,
    MemberDirectoryView,
)

urlpatterns = [
    path("csrf/", CsrfCookieView.as_view(), name="auth-csrf"),
    path("config/", AuthConfigView.as_view(), name="auth-config"),
    path("discord/login/", DiscordLoginView.as_view(), name="discord-login"),
    path("discord/callback/", DiscordCallbackView.as_view(), name="discord-callback"),
    path("dev-login/", DevLoginView.as_view(), name="dev-login"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
    path("token/refresh/", JWTRefreshView.as_view(), name="token-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("members/", MemberDirectoryView.as_view(), name="auth-members"),
    path("discord/bot-status/", DiscordBotStatusView.as_view(), name="discord-bot-status"),
    path("audit-logs/", AuditLogListView.as_view(), name="auth-audit-logs"),
]
