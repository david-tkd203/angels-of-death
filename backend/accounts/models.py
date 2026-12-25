from django.contrib.auth.models import User
from django.db import models


class DiscordProfile(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="discord_profile",
    )
    discord_id = models.CharField(max_length=32, unique=True, db_index=True)
    discord_username = models.CharField(max_length=100)
    nickname = models.CharField(max_length=100, blank=True)
    avatar_url = models.URLField(max_length=500, blank=True)
    is_aod_member = models.BooleanField(default=False)
    is_nacion_rp_member = models.BooleanField(default=False)
    is_aod_admin = models.BooleanField(default=False)
    discord_role_ids = models.JSONField(default=list, blank=True)
    discord_roles = models.JSONField(default=list, blank=True)
    highest_role_name = models.CharField(max_length=100, blank=True)
    has_required_role = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nickname", "discord_username"]

    def __str__(self) -> str:
        return f"{self.display_nickname} ({self.discord_id})"

    @property
    def display_nickname(self) -> str:
        return self.nickname.strip() or self.discord_username


class AuditLog(models.Model):
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    actor_discord_id = models.CharField(max_length=32, blank=True, db_index=True)
    actor_nickname = models.CharField(max_length=120, blank=True)
    action = models.CharField(max_length=64, db_index=True)
    target_type = models.CharField(max_length=64, blank=True)
    target_id = models.CharField(max_length=64, blank=True)
    summary = models.CharField(max_length=300)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"[{self.action}] {self.actor_nickname or self.actor_discord_id}: {self.summary}"
