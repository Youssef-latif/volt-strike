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
            name="Device",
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
                ("name", models.CharField(max_length=120)),
                (
                    "device_type",
                    models.CharField(
                        choices=[
                            ("unknown", "Unknown"),
                            ("lighting", "Lighting"),
                            ("tv", "TV"),
                            ("fridge", "Fridge"),
                            ("ac", "Air Conditioner"),
                            ("fan", "Fan"),
                            ("washer", "Washing machine"),
                            ("heater", "Heater"),
                            ("microwave", "Microwave"),
                            ("computer", "Computer"),
                            ("other", "Other"),
                        ],
                        default="unknown",
                        max_length=32,
                    ),
                ),
                ("image_data_url", models.TextField(blank=True, default="")),
                ("is_on", models.BooleanField(default=True)),
                ("include_in_usage", models.BooleanField(default=True)),
                ("count", models.PositiveIntegerField(default=1)),
                ("watt", models.PositiveIntegerField(default=0)),
                ("hours_per_day", models.FloatField(default=4.0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "owner_user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "indexes": [
                    models.Index(
                        fields=["owner_user", "owner_session_key"],
                        name="core_device_owner_u_670a6c_idx",
                    ),
                    models.Index(
                        fields=["created_at"], name="core_device_created_5afe08_idx"
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="MeterSnapshot",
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
                ("name", models.CharField(max_length=120)),
                ("photo_data_url", models.TextField(blank=True, default="")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "owner_user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "indexes": [
                    models.Index(
                        fields=["owner_user", "owner_session_key"],
                        name="core_meters_owner_u_811bd9_idx",
                    )
                ],
            },
        ),
    ]
