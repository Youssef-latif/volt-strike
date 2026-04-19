"""
Orchestrates OCR → AI vision → energy estimation with validation and caching.
"""
from __future__ import annotations
import hashlib
import io
import logging
from typing import Any
from django.conf import settings
from django.core.cache import cache
from . import ai_service, energy_service, ocr_service
from .ocr_service import OCRResult
logger = logging.getLogger(__name__)
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
_PUBLIC_KEYS = (
    "device_name",
    "confidence",
    "detected_text",
    "watt",
    "daily_kwh",
    "monthly_kwh",
    "estimated_cost",
    "tips",
    "brand",
    "model",
    "notes",
    "watt_range",
)
def _public_only(d: dict[str, Any]) -> dict[str, Any]:
    return {k: d[k] for k in _PUBLIC_KEYS if k in d}
def _meta_from_cached(d: dict[str, Any]) -> dict[str, Any]:
    return {
        "vision_provider": str(d.get("vision_provider") or ""),
        "watt_source": str(d.get("watt_source") or ""),
        "ocr_voltage": d.get("ocr_voltage"),
        "ai_estimated_watt": d.get("ai_estimated_watt"),
    }
class InvalidImageError(Exception):
    """Raised when bytes are not a decodable raster image or fail safety checks."""
def _cache_ttl_seconds() -> int:
    return int(getattr(settings, "DEVICE_ANALYSIS_CACHE_TTL", 3600))
def _max_upload_bytes() -> int:
    mb = int(getattr(settings, "DEVICE_IMAGE_UPLOAD_MAX_MB", 10))
    return max(1, mb) * 1024 * 1024
def validate_and_load_image(file_obj) -> tuple[bytes, str]:
    """
    Read upload into memory, enforce size, verify with Pillow, return bytes + MIME.
    ``file_obj`` is a Django UploadedFile or file-like with ``read()``, ``size``, ``content_type``.
    """
    try:
        from PIL import Image
    except ImportError as exc:
        raise InvalidImageError("Pillow is required for image validation") from exc
    content_type = (getattr(file_obj, "content_type", None) or "application/octet-stream").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise InvalidImageError(f"Unsupported file type: {content_type}")
    size_hint = getattr(file_obj, "size", None)
    if size_hint is not None and int(size_hint) > _max_upload_bytes():
        raise InvalidImageError("File too large")
    data = file_obj.read()
    if len(data) > _max_upload_bytes():
        raise InvalidImageError("File too large")
    try:
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
        with Image.open(io.BytesIO(data)) as im2:
            im2.load()
            w, h = im2.size
    except Exception as exc:
        raise InvalidImageError("Invalid or corrupted image") from exc
    max_dim = int(getattr(settings, "DEVICE_IMAGE_MAX_DIMENSION", 8000))
    if w > max_dim or h > max_dim:
        raise InvalidImageError("Image dimensions exceed server limit")
    max_side = int(getattr(settings, "DEVICE_ANALYSIS_MAX_SIDE", 2048))
    if max(w, h) > max_side:
        data = _resize_image_bytes(data, max_side)
        content_type = "image/jpeg"
    return data, content_type
def _resize_image_bytes(data: bytes, max_side: int) -> bytes:
    from PIL import Image
    buf = io.BytesIO()
    with Image.open(io.BytesIO(data)) as im:
        im = im.convert("RGB")
        w, h = im.size
        scale = max_side / max(w, h)
        if scale < 1:
            im = im.resize((int(w * scale), int(h * scale)))
        im.save(buf, format="JPEG", quality=88, optimize=True)
    return buf.getvalue()
def _cache_key(image_bytes: bytes) -> str:
    digest = hashlib.sha256(image_bytes).hexdigest()
    model = str(getattr(settings, "OPENAI_VISION_MODEL", ""))
    return f"volt:device_analyze:{digest}:{model}"
def analyze_image_bytes(
    image_bytes: bytes,
    mime: str,
    *,
    use_cache: bool = True,
    user_hours_per_day: float | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Run OCR → vision → energy on already-validated bytes.
    Returns:
        (public_payload, internal_meta) — meta is for persistence / logging only.
    """
    if use_cache and getattr(settings, "DEVICE_ANALYSIS_CACHE_ENABLED", True):
        ck = _cache_key(image_bytes)
        cached = cache.get(ck)
        if isinstance(cached, dict) and cached.get("device_name"):
            return _public_only(cached), _meta_from_cached(cached)
    ocr: OCRResult = ocr_service.extract_from_image(image_bytes)
    detected_text = ocr.extracted_text
    ocr_watt = ocr.parsed_watt
    detection = ai_service.detect_device(image_bytes, mime, ocr_text_for_fallback=detected_text)
    energy = energy_service.estimate_energy(
        detection.device_name,
        ocr_watt=ocr_watt,
        ai_estimated_watt=detection.estimated_watt,
        ai_confidence=detection.confidence,
        user_hours_per_day=user_hours_per_day,
        detected_brand=detection.brand,
        detected_model=detection.model,
    )
    internal_meta = {
        "vision_provider": detection.provider,
        "watt_source": energy.watt_source,
        "ocr_voltage": ocr.parsed_voltage,
        "ai_estimated_watt": detection.estimated_watt,
    }
    public = {
        "device_name": detection.device_name,
        "brand": detection.brand,
        "model": detection.model,
        "notes": detection.notes,
        "watt_range": detection.watt_range,
        "confidence": round(float(detection.confidence), 2),
        "detected_text": detected_text[:4000] if detected_text else "",
        "watt": int(energy.watt),
        "daily_kwh": energy_service.round_for_api(energy.daily_kwh),
        "monthly_kwh": energy_service.round_for_api(energy.monthly_kwh),
        "estimated_cost": float(energy.estimated_cost),
        "tips": energy.tips,
    }
    if use_cache and getattr(settings, "DEVICE_ANALYSIS_CACHE_ENABLED", True):
        to_store = {**public, **internal_meta}
        cache.set(_cache_key(image_bytes), to_store, _cache_ttl_seconds())
    return public, internal_meta
def analyze_device_image(
    file_obj,
    *,
    use_cache: bool = True,
    user_hours_per_day: float | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Full pipeline from an uploaded file object.
    Raises:
        InvalidImageError: bad upload
    """
    image_bytes, mime = validate_and_load_image(file_obj)
    return analyze_image_bytes(
        image_bytes,
        mime,
        use_cache=use_cache,
        user_hours_per_day=user_hours_per_day,
    )
