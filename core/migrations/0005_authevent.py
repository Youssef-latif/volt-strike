import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies = [
        ("core", "0004_userprofile_device_detected_brand_and_more"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]
    operations = [
        migrations.CreateModel(
            name="AuthEvent",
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
                    "event_type",
                    models.CharField(
                        choices=[
                            ("signup", "Signup"),
                            ("login", "Login"),
                            ("google_auth", "Google Auth"),
                            ("logout", "Logout"),
                        ],
                        max_length=32,
                    ),
                ),
                ("method", models.CharField(blank=True, default="", max_length=32)),
                ("success", models.BooleanField(default=True)),
                (
                    "error_message",
                    models.CharField(blank=True, default="", max_length=255),
                ),
                ("email", models.CharField(blank=True, default="", max_length=254)),
                ("ip_address", models.CharField(blank=True, default="", max_length=64)),
                (
                    "user_agent",
                    models.CharField(blank=True, default="", max_length=300),
                ),
                ("metadata", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="auth_events",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(
                        fields=["event_type", "created_at"],
                        name="core_authev_event_t_90ee95_idx",
                    ),
                    models.Index(
                        fields=["user", "created_at"],
                        name="core_authev_user_id_d8e23b_idx",
                    ),
                    models.Index(
                        fields=["email", "created_at"],
                        name="core_authev_email_99d45f_idx",
                    ),
                ],
            },
        ),
    ]
