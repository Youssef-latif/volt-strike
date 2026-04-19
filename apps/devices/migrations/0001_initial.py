import apps.devices.models
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
class Migration(migrations.Migration):
    initial = True
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]
    operations = [
        migrations.CreateModel(
            name="DeviceAnalysis",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "owner_session_key",
                    models.CharField(blank=True, default="", max_length=40),
                ),
                ("device_name", models.CharField(max_length=180)),
                ("confidence", models.FloatField(default=0.0)),
                ("detected_text", models.TextField(blank=True, default="")),
                ("watt", models.PositiveIntegerField(default=0)),
                ("daily_kwh", models.FloatField(default=0.0)),
                ("monthly_kwh", models.FloatField(default=0.0)),
                ("estimated_cost", models.FloatField(default=0.0)),
                (
                    "tips",
                    models.JSONField(
                        blank=True, default=apps.devices.models._empty_json_list
                    ),
                ),
                (
                    "vision_provider",
                    models.CharField(blank=True, default="", max_length=64),
                ),
                (
                    "watt_source",
                    models.CharField(blank=True, default="", max_length=32),
                ),
                (
                    "image_sha256",
                    models.CharField(
                        blank=True, db_index=True, default="", max_length=64
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "owner_user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="device_analyses",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(
                        fields=["owner_user", "owner_session_key", "created_at"],
                        name="devices_dev_owner_u_250944_idx",
                    )
                ],
            },
        ),
    ]
