from django.db import migrations, models

BITACORA_CHANNEL_ID = "1509715831066722544"
HISTORIA_CHANNEL_ID = "1491970696446742562"
NACION_RP_GUILD_ID = "1491970695306149898"


def restore_bitacora_default_channel(apps, schema_editor):
    """Restores 1509715831066722544 as default Bitácora channel; 1491970696446742562 is dedicated to Historia."""
    DiscordChannelConfig = apps.get_model("operations", "DiscordChannelConfig")
    if not DiscordChannelConfig.objects.exists():
        return

    existing_bitacora = DiscordChannelConfig.objects.filter(
        channel_id=BITACORA_CHANNEL_ID
    ).first()
    if existing_bitacora:
        DiscordChannelConfig.objects.exclude(pk=existing_bitacora.pk).update(
            is_default=False
        )
        existing_bitacora.is_default = True
        existing_bitacora.is_active = True
        existing_bitacora.save(update_fields=["is_default", "is_active"])
        return

    # If migration 0006 previously repointed the default Bitácora row to HISTORIA_CHANNEL_ID, restore it
    repointed = DiscordChannelConfig.objects.filter(
        channel_id=HISTORIA_CHANNEL_ID,
        name__icontains="Bitácora",
    ).first()
    if repointed:
        DiscordChannelConfig.objects.exclude(pk=repointed.pk).update(is_default=False)
        repointed.name = "Bitácora OD 2 AOD (La Nación RP OD)"
        repointed.server_type = "NACION_RP"
        repointed.guild_id = NACION_RP_GUILD_ID
        repointed.delivery_mode = "BOT"
        repointed.channel_id = BITACORA_CHANNEL_ID
        repointed.is_default = True
        repointed.is_active = True
        repointed.save()
        return

    DiscordChannelConfig.objects.update(is_default=False)
    DiscordChannelConfig.objects.create(
        name="Bitácora OD 2 AOD (La Nación RP OD)",
        server_type="NACION_RP",
        guild_id=NACION_RP_GUILD_ID,
        delivery_mode="BOT",
        channel_id=BITACORA_CHANNEL_ID,
        is_default=True,
        is_active=True,
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0008_businessstoryimage"),
    ]

    operations = [
        migrations.AddField(
            model_name="businessstory",
            name="discord_last_error",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="businessstory",
            name="discord_message_id",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="businessstory",
            name="discord_published",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="businessstory",
            name="discord_published_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="businessstory",
            name="discord_publishing",
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(restore_bitacora_default_channel, noop_reverse),
    ]
