from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0006_update_default_bitacora_channel"),
    ]

    operations = [
        migrations.AddField(
            model_name="criminalact",
            name="rival_clothing_color",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
    ]
