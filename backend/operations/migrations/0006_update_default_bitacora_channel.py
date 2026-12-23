from django.db import migrations

OLD_CHANNEL_ID = "1509715831066722544"
NEW_CHANNEL_ID = "1491970696446742562"
NACION_RP_GUILD_ID = "1491970695306149898"


def migrate_default_bitacora_channel(apps, schema_editor):
    DiscordChannelConfig = apps.get_model("operations", "DiscordChannelConfig")
    if not DiscordChannelConfig.objects.exists():
        # Fresh database: ensure_default_aod_channel() will seed NEW_CHANNEL_ID on first use.
        return

    existing_new = DiscordChannelConfig.objects.filter(channel_id=NEW_CHANNEL_ID).first()
    if existing_new:
        DiscordChannelConfig.objects.exclude(pk=existing_new.pk).update(is_default=False)
        existing_new.is_default = True
        existing_new.is_active = True
        existing_new.save(update_fields=["is_default", "is_active"])
        return

    old_cfg = DiscordChannelConfig.objects.filter(channel_id=OLD_CHANNEL_ID).first()
    if old_cfg:
        DiscordChannelConfig.objects.exclude(pk=old_cfg.pk).update(is_default=False)
        old_cfg.name = "Bitácora OD 2 AOD (La Nación RP OD)"
        old_cfg.server_type = "NACION_RP"
        old_cfg.guild_id = NACION_RP_GUILD_ID
        old_cfg.delivery_mode = "BOT"
        old_cfg.channel_id = NEW_CHANNEL_ID
        old_cfg.is_default = True
        old_cfg.is_active = True
        old_cfg.save()
        return

    DiscordChannelConfig.objects.update(is_default=False)
    DiscordChannelConfig.objects.create(
        name="Bitácora OD 2 AOD (La Nación RP OD)",
        server_type="NACION_RP",
        guild_id=NACION_RP_GUILD_ID,
        delivery_mode="BOT",
        channel_id=NEW_CHANNEL_ID,
        is_default=True,
        is_active=True,
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0005_businessstory"),
    ]

    operations = [
        migrations.RunPython(migrate_default_bitacora_channel, noop_reverse),
    ]
