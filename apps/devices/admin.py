from django.contrib import admin

from apps.devices.models import DeviceAnalysis


@admin.register(DeviceAnalysis)
class DeviceAnalysisAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "device_name",
        "watt",
        "monthly_kwh",
        "estimated_cost",
        "vision_provider",
        "user",
        "created_at",
    )
    list_filter = ("vision_provider", "watt_source", "created_at")
    search_fields = ("device_name", "detected_text", "owner_session_key", "user__username", "user__email")
    readonly_fields = ("created_at",)
