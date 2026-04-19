from __future__ import annotations

from django.conf import settings
from django.db import models


def _empty_json_list():
    return []


class DeviceAnalysis(models.Model):
    """
    Persisted snapshot of an image analysis (history / comparison).

    Does not store raw image bytes by default — only structured results.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="device_analyses",
    )
    owner_session_key = models.CharField(max_length=40, blank=True, default="")

    device_name = models.CharField(max_length=180)
    confidence = models.FloatField(default=0.0)
    detected_text = models.TextField(blank=True, default="")
    watt = models.PositiveIntegerField(default=0)
    daily_kwh = models.FloatField(default=0.0)
    monthly_kwh = models.FloatField(default=0.0)
    estimated_cost = models.FloatField(default=0.0)
    tips = models.JSONField(blank=True, default=_empty_json_list)

    vision_provider = models.CharField(max_length=64, blank=True, default="")
    watt_source = models.CharField(max_length=32, blank=True, default="")
    image_sha256 = models.CharField(max_length=64, blank=True, default="", db_index=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "owner_session_key", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.device_name} @ {self.created_at:%Y-%m-%d}"
