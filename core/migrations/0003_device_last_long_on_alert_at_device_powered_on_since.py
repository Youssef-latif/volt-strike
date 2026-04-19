import django.utils.timezone
from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_brand_referencedevice"),
    ]
    operations = [
        migrations.AddField(
            model_name="device",
            name="last_long_on_alert_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="device",
            name="powered_on_since",
            field=models.DateTimeField(default=django.utils.timezone.now),
        ),
    ]
