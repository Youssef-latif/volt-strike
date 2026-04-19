import django.db.models.deletion
from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
    ]
    operations = [
        migrations.CreateModel(
            name="Brand",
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
                ("name", models.CharField(max_length=120, unique=True)),
                ("normalized_name", models.CharField(max_length=120, unique=True)),
                ("country", models.CharField(blank=True, default="", max_length=80)),
                ("is_egyptian", models.BooleanField(default=False)),
            ],
            options={
                "indexes": [
                    models.Index(
                        fields=["normalized_name"], name="core_brand_normali_fa9415_idx"
                    ),
                    models.Index(
                        fields=["is_egyptian"], name="core_brand_is_egyp_fefa69_idx"
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="ReferenceDevice",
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
                ("model_name", models.CharField(max_length=180)),
                ("normalized_model_name", models.CharField(max_length=180)),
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
                ("typical_watt", models.PositiveIntegerField(default=0)),
                ("min_watt", models.PositiveIntegerField(default=0)),
                ("max_watt", models.PositiveIntegerField(default=0)),
                ("aliases", models.TextField(blank=True, default="")),
                (
                    "source",
                    models.CharField(blank=True, default="manual", max_length=120),
                ),
                ("confidence", models.FloatField(default=1.0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "brand",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="reference_devices",
                        to="core.brand",
                    ),
                ),
            ],
            options={
                "indexes": [
                    models.Index(
                        fields=["brand", "normalized_model_name"],
                        name="core_refere_brand_i_86e9dc_idx",
                    ),
                    models.Index(
                        fields=["device_type"], name="core_refere_device__56e7a1_idx"
                    ),
                    models.Index(
                        fields=["typical_watt"], name="core_refere_typical_8d9f16_idx"
                    ),
                ],
                "constraints": [
                    models.UniqueConstraint(
                        fields=("brand", "normalized_model_name"),
                        name="uniq_ref_brand_model",
                    )
                ],
            },
        ),
    ]
