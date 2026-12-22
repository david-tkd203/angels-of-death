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
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nickname", "discord_username"]

    def __str__(self) -> str:
        return f"{self.display_nickname} ({self.discord_id})"

    @property
    def display_nickname(self) -> str:
        return self.nickname.strip() or self.discord_username
