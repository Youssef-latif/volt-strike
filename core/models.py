from __future__ import annotations
from django.utils import timezone
from django.conf import settings
from django.db import models
MAX_DEVICES_PER_ACCOUNT = 100
class Brand(models.Model):
    name = models.CharField(max_length=120, unique=True)
    normalized_name = models.CharField(max_length=120, unique=True)
    country = models.CharField(max_length=80, blank=True, default="")
    is_egyptian = models.BooleanField(default=False)
    class Meta:
        indexes = [models.Index(fields=["normalized_name"]), models.Index(fields=["is_egyptian"])]
    def __str__(self) -> str:
        return self.name
class ReferenceDevice(models.Model):
    brand = models.ForeignKey(Brand, on_delete=models.CASCADE, related_name="reference_devices")
    model_name = models.CharField(max_length=180)
    normalized_model_name = models.CharField(max_length=180)
    device_type = models.CharField(
        max_length=32,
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
    )
    typical_watt = models.PositiveIntegerField(default=0)
    min_watt = models.PositiveIntegerField(default=0)
    max_watt = models.PositiveIntegerField(default=0)
    aliases = models.TextField(blank=True, default="")
    source = models.CharField(max_length=120, blank=True, default="manual")
    confidence = models.FloatField(default=1.0)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["brand", "normalized_model_name"], name="uniq_ref_brand_model")
        ]
        indexes = [
            models.Index(fields=["brand", "normalized_model_name"]),
            models.Index(fields=["device_type"]),
            models.Index(fields=["typical_watt"]),
        ]
    def __str__(self) -> str:
        return f"{self.brand.name} {self.model_name}"
class Device(models.Model):
    class DeviceType(models.TextChoices):
        UNKNOWN = "unknown", "Unknown"
        LIGHTING = "lighting", "Lighting"
        TV = "tv", "TV"
        FRIDGE = "fridge", "Fridge"
        AC = "ac", "Air Conditioner"
        FAN = "fan", "Fan"
        WASHER = "washer", "Washing machine"
        HEATER = "heater", "Heater"
        MICROWAVE = "microwave", "Microwave"
        COMPUTER = "computer", "Computer"
        OTHER = "other", "Other"
    owner_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True
    )
    owner_session_key = models.CharField(max_length=40, blank=True, default="")
    name = models.CharField(max_length=120)
    device_type = models.CharField(
        max_length=32, choices=DeviceType.choices, default=DeviceType.UNKNOWN
    )
    image_data_url = models.TextField(blank=True, default="")
    is_on = models.BooleanField(default=True)
    powered_on_since = models.DateTimeField(default=timezone.now)
    last_long_on_alert_at = models.DateTimeField(null=True, blank=True)
    include_in_usage = models.BooleanField(default=True)
    count = models.PositiveIntegerField(default=1)
    watt = models.PositiveIntegerField(default=0)
    hours_per_day = models.FloatField(default=4.0)
    detected_brand = models.CharField(max_length=120, blank=True, default="")
    detected_model = models.CharField(max_length=180, blank=True, default="")
    detected_confidence = models.FloatField(default=0.0)
    detection_source = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    class Meta:
        indexes = [
            models.Index(fields=["owner_user", "owner_session_key"]),
            models.Index(fields=["created_at"]),
            models.Index(fields=["detected_brand", "detected_model"]),
        ]
    def __str__(self) -> str:
        return self.name
class MeterSnapshot(models.Model):
    owner_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True
    )
    owner_session_key = models.CharField(max_length=40, blank=True, default="")
    name = models.CharField(max_length=120)
    photo_data_url = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        indexes = [models.Index(fields=["owner_user", "owner_session_key"])]
class UserProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    google_sub = models.CharField(max_length=128, unique=True, null=True, blank=True, default=None)
    avatar_url = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    def __str__(self) -> str:
        return f"Profile<{self.user_id}>"
class AuthEvent(models.Model):
    class EventType(models.TextChoices):
        SIGNUP = "signup", "Signup"
        LOGIN = "login", "Login"
        GOOGLE_AUTH = "google_auth", "Google Auth"
        LOGOUT = "logout", "Logout"
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="auth_events",
        null=True,
        blank=True,
    )
    event_type = models.CharField(max_length=32, choices=EventType.choices)
    method = models.CharField(max_length=32, blank=True, default="")
    success = models.BooleanField(default=True)
    error_message = models.CharField(max_length=255, blank=True, default="")
    email = models.CharField(max_length=254, blank=True, default="")
    ip_address = models.CharField(max_length=64, blank=True, default="")
    user_agent = models.CharField(max_length=300, blank=True, default="")
    metadata = models.JSONField(blank=True, default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        indexes = [
            models.Index(fields=["event_type", "created_at"]),
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["email", "created_at"]),
        ]
        ordering = ["-created_at"]
    def __str__(self) -> str:
        who = self.user_id or self.email or "anonymous"
        return f"{self.event_type}:{who}:{'ok' if self.success else 'fail'}"
class NotificationLog(models.Model):
    class NotificationType(models.TextChoices):
        SUCCESS = "success", "Success"
        WARNING = "warning", "Warning"
        DANGER = "danger", "Danger"
        INFO = "info", "Info"
    owner_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True
    )
    owner_session_key = models.CharField(max_length=40, blank=True, default="")
    notification_type = models.CharField(
        max_length=32, choices=NotificationType.choices, default=NotificationType.INFO
    )
    message = models.CharField(max_length=500)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        indexes = [
            models.Index(fields=["owner_user", "owner_session_key"]),
            models.Index(fields=["created_at"]),
        ]
        ordering = ["-created_at"]
    def __str__(self) -> str:
        return f"{self.notification_type}: {self.message}"
