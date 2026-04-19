from django.contrib import admin
from django.contrib.auth.models import User
from django.db.models import Count

from .models import AuthEvent, Brand, Device, MeterSnapshot, ReferenceDevice, UserProfile, NotificationLog


@admin.register(Device)
class DeviceAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "owner_user", "device_type", "watt", "hours_per_day", "created_at")
    list_filter = ("device_type", "is_on", "include_in_usage")
    search_fields = ("name", "owner_user__username", "detected_brand", "detected_model")


@admin.register(ReferenceDevice)
class ReferenceDeviceAdmin(admin.ModelAdmin):
    list_display = ("id", "brand", "model_name", "device_type", "typical_watt", "confidence", "source")
    list_filter = ("brand__is_egyptian", "device_type")
    search_fields = ("brand__name", "model_name", "aliases")


@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin):
    list_display = ("name", "country", "is_egyptian")
    search_fields = ("name", "country")


@admin.register(MeterSnapshot)
class MeterSnapshotAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "owner_user", "created_at")
    search_fields = ("name", "owner_user__username")


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "google_sub", "avatar_preview", "updated_at")
    search_fields = ("user__username", "google_sub")
    readonly_fields = ("avatar_preview",)
    
    def avatar_preview(self, obj):
        from django.utils.html import format_html
        if obj.avatar_url:
            return format_html('<img src="{}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;" />', obj.avatar_url)
        return "-"
    avatar_preview.short_description = "Avatar"


@admin.register(AuthEvent)
class AuthEventAdmin(admin.ModelAdmin):
    list_display = ("id", "event_type", "method", "success", "user", "email", "ip_address", "created_at")
    list_filter = ("event_type", "method", "success", "created_at")
    search_fields = ("user__username", "email", "ip_address", "error_message")
    readonly_fields = ("created_at",)


@admin.register(NotificationLog)
class NotificationLogAdmin(admin.ModelAdmin):
    list_display = ("id", "notification_type", "message", "owner_user", "created_at")
    list_filter = ("notification_type", "created_at")
    search_fields = ("owner_user__username", "message")
    readonly_fields = ("created_at",)


_original_admin_index = admin.site.index


def admin_index(request, extra_context=None):
    extra_context = extra_context or {}
    total_users = User.objects.count()
    total_devices = Device.objects.count()
    total_notifications = NotificationLog.objects.count()
    users_with_devices = User.objects.annotate(device_count=Count("device")).filter(device_count__gt=0).count()
    extra_context["vs_stats"] = {
        "total_users": total_users,
        "total_devices": total_devices,
        "total_notifications": total_notifications,
        "users_with_devices": users_with_devices,
        "avg_devices_per_user": round(total_devices / max(1, total_users), 2),
    }
    return _original_admin_index(request, extra_context=extra_context)


admin.site.index = admin_index
