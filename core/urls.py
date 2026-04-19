from django.urls import path

from apps.devices.views import AnalysisCompareView, AnalysisHistoryView, DeviceAnalyzeView

from . import api

urlpatterns = [
    path("csrf/", api.csrf),
    path("me/", api.me),
    path("me/reset-data/", api.reset_account_data),
    path("reference/brands/", api.reference_brands),
    path("reference/search/", api.reference_search),
    path("usage/summary/", api.usage_summary),
    path("notifications/", api.notifications),
    path("notifications/log/", api.record_notification_log),
    path("auth/login/", api.login_view),
    path("auth/signup/", api.signup_view),
    path("auth/google/", api.google_auth_view),
    path("auth/logout/", api.logout_view),
    path("admin/users-auth/", api.admin_users_auth),
    path("devices/analyze/", DeviceAnalyzeView.as_view()),
    path("devices/analysis/history/", AnalysisHistoryView.as_view()),
    path("devices/analysis/compare/", AnalysisCompareView.as_view()),
    path("devices/", api.devices),
    path("devices/<int:device_id>/", api.device_detail),
    path("devices/<int:device_id>/duplicate/", api.device_duplicate),
    path("meter/", api.meter),
    path("meter/analyze/", api.meter_analyze),
    path("meter/recommendation/", api.meter_recommendation),
    path("dashboard/stats/", api.dashboard_stats),
]

