from __future__ import annotations

from rest_framework import serializers

from apps.devices.models import DeviceAnalysis


class DeviceAnalyzeResponseSerializer(serializers.Serializer):
    """Public shape returned by POST /api/devices/analyze/."""

    device_name = serializers.CharField()
    confidence = serializers.FloatField()
    detected_text = serializers.CharField(allow_blank=True)
    watt = serializers.IntegerField(min_value=0)
    daily_kwh = serializers.FloatField()
    monthly_kwh = serializers.FloatField()
    estimated_cost = serializers.FloatField()
    tips = serializers.ListField(child=serializers.CharField())


class AnalysisCompareRequestSerializer(serializers.Serializer):
    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        min_length=2,
        max_length=10,
    )


class DeviceAnalysisListSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeviceAnalysis
        fields = [
            "id",
            "device_name",
            "confidence",
            "detected_text",
            "watt",
            "daily_kwh",
            "monthly_kwh",
            "estimated_cost",
            "tips",
            "vision_provider",
            "watt_source",
            "created_at",
        ]
