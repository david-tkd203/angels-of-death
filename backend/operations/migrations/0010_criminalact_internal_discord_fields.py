from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0009_story_discord_fields_and_channel_split"),
    ]

    operations = [
        migrations.AddField(
            model_name="criminalact",
            name="aod_internal_channel_id",
            field=models.CharField(blank=True, default="", max_length=32),
        ),
        migrations.AddField(
            model_name="criminalact",
            name="aod_internal_last_error",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="criminalact",
            name="aod_internal_message_id",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="criminalact",
            name="aod_internal_published",
            field=models.BooleanField(default=False),
        ),
    ]
