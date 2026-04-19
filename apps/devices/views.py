"""
DRF views for device image intelligence. Business logic stays in services.
"""
from __future__ import annotations
import hashlib
import logging
from io import BytesIO
from typing import Any
from django.core.files.uploadedfile import InMemoryUploadedFile
from django.db.models import Q
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.devices.models import DeviceAnalysis
from apps.devices.serializers import (
    AnalysisCompareRequestSerializer,
    DeviceAnalysisListSerializer,
    DeviceAnalyzeResponseSerializer,
)
from apps.devices.services.analysis_service import InvalidImageError, analyze_device_image
from apps.devices.services import energy_service
logger = logging.getLogger(__name__)
def _ensure_session(request) -> str:
    if not request.session.session_key:
        request.session.save()
    return request.session.session_key or ""
def _owner_q(request) -> Q:
    if request.user.is_authenticated:
        return Q(user=request.user)
    return Q(user__isnull=True, owner_session_key=_ensure_session(request))
def _parse_hours(value: Any) -> float | None:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if parsed < 0.0 or parsed > 24.0:
        return None
    return parsed
def _save_analysis(request, payload: dict[str, Any], internal: dict[str, Any], image_bytes: bytes) -> DeviceAnalysis:
    digest = hashlib.sha256(image_bytes).hexdigest()
    return DeviceAnalysis.objects.create(
        user=request.user if request.user.is_authenticated else None,
        owner_session_key="" if request.user.is_authenticated else _ensure_session(request),
        device_name=str(payload.get("device_name") or "")[:180],
        confidence=float(payload.get("confidence") or 0.0),
        detected_text=str(payload.get("detected_text") or "")[:100000],
        watt=int(payload.get("watt") or 0),
        daily_kwh=float(payload.get("daily_kwh") or 0.0),
        monthly_kwh=float(payload.get("monthly_kwh") or 0.0),
        estimated_cost=float(payload.get("estimated_cost") or 0.0),
        tips=list(payload.get("tips") or []),
        vision_provider=str(internal.get("vision_provider") or "")[:64],
        watt_source=str(internal.get("watt_source") or "")[:32],
        image_sha256=digest,
    )
class DeviceAnalyzeView(APIView):
    """
    POST /api/devices/analyze/
    multipart/form-data field: ``image`` (JPEG/PNG/WebP).
    """
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]
    def post(self, request):
        upload = request.FILES.get("image")
        if not upload:
            return Response({"detail": "Missing file field 'image'."}, status=status.HTTP_400_BAD_REQUEST)
        user_hours = _parse_hours(request.data.get("hours") or request.data.get("hours_per_day"))
        try:
            raw_read = upload.read()
            replay = InMemoryUploadedFile(
                BytesIO(raw_read),
                field_name=getattr(upload, "field_name", "image"),
                name=getattr(upload, "name", "upload.bin"),
                content_type=getattr(upload, "content_type", "application/octet-stream"),
                size=len(raw_read),
                charset=None,
            )
            public, internal = analyze_device_image(
                replay,
                use_cache=True,
                user_hours_per_day=user_hours,
            )
        except InvalidImageError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            logger.exception("Device analysis failed")
            return Response(
                {"detail": "Analysis failed. Please try another image."},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        try:
            _save_analysis(request, public, internal, raw_read)
        except Exception as exc:
            logger.warning("Could not persist DeviceAnalysis: %s", exc)
        ser = DeviceAnalyzeResponseSerializer(data=public)
        ser.is_valid(raise_exception=True)
        return Response(ser.data, status=status.HTTP_200_OK)
class AnalysisHistoryView(APIView):
    """GET /api/devices/analysis/history/ — recent analyses for this user/session."""
    permission_classes = [AllowAny]
    def get(self, request):
        limit = min(100, max(1, int(request.GET.get("limit", "20"))))
        qs = DeviceAnalysis.objects.filter(_owner_q(request))[:limit]
        data = DeviceAnalysisListSerializer(qs, many=True).data
        return Response({"items": data}, status=status.HTTP_200_OK)
class AnalysisCompareView(APIView):
    """
    POST /api/devices/analysis/compare/
    Body JSON: {"ids": [1, 2, ...]} — analyses must belong to the caller.
    """
    permission_classes = [AllowAny]
    def post(self, request):
        ser_in = AnalysisCompareRequestSerializer(data=request.data)
        if not ser_in.is_valid():
            return Response(ser_in.errors, status=status.HTTP_400_BAD_REQUEST)
        ids = ser_in.validated_data["ids"]
        unique_ids = list(dict.fromkeys(ids))
        if len(unique_ids) < 2:
            return Response({"detail": "Provide at least two distinct ids."}, status=status.HTTP_400_BAD_REQUEST)
        rows = list(DeviceAnalysis.objects.filter(_owner_q(request), id__in=unique_ids))
        by_id = {r.id: r for r in rows}
        if len(by_id) != len(unique_ids):
            return Response({"detail": "One or more ids were not found."}, status=status.HTTP_404_NOT_FOUND)
        ordered = [by_id[i] for i in unique_ids]
        def row_to_payload(r: DeviceAnalysis) -> dict[str, Any]:
            return {
                "id": r.id,
                "device_name": r.device_name,
                "confidence": r.confidence,
                "detected_text": r.detected_text,
                "watt": r.watt,
                "daily_kwh": r.daily_kwh,
                "monthly_kwh": r.monthly_kwh,
                "estimated_cost": r.estimated_cost,
                "tips": r.tips,
            }
        pairs = []
        first = row_to_payload(ordered[0])
        for other in ordered[1:]:
            o_payload = row_to_payload(other)
            pairs.append(
                {
                    "a": first,
                    "b": o_payload,
                    "compare": energy_service.compare_estimates(first, o_payload),
                }
            )
        return Response({"items": pairs}, status=status.HTTP_200_OK)
