"""
Specialized electricity-meter image analysis (OCR + Vision).
Goal: extract a precise meter reading and meter type from photos.
"""
from __future__ import annotations
import json
import logging
import re
from typing import Any
from django.conf import settings
logger = logging.getLogger(__name__)
_READING_RE = re.compile(r"(?<!\d)(\d{4,8}(?:[.,]\d{1,3})?)(?!\d)")
_SERIAL_RE = re.compile(r"\b([A-Z0-9]{6,20})\b", flags=re.IGNORECASE)
def _parse_json(raw: str) -> dict[str, Any]:
    text = (raw or "").strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL | re.IGNORECASE)
    if fence:
        text = fence.group(1).strip()
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        return {}
    return {}
def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(str(value).replace(",", "."))
    except Exception:
        return default
def _best_reading_from_text(text: str) -> float | None:
    best: float | None = None
    for m in _READING_RE.finditer(text or ""):
        val = _to_float(m.group(1), default=-1.0)
        if val < 0:
            continue
        if best is None or val > best:
            best = val
    return best
def _best_serial_from_text(text: str) -> str:
    for m in _SERIAL_RE.finditer(text or ""):
        token = (m.group(1) or "").strip()
        if token.isdigit():
            continue
        if len(token) >= 8:
            return token.upper()
    return ""
def analyze_meter_image(
    image_bytes: bytes,
    mime_type: str,
    *,
    detected_text: str = "",
) -> dict[str, Any]:
    """
    Return a structured, meter-specific response for frontend rendering/autofill.
    """
    reading = _best_reading_from_text(detected_text)
    serial = _best_serial_from_text(detected_text)
    meter_type = "Unknown"
    confidence = 0.5 if reading is not None else 0.35
    source = "ocr_fallback"
    provider = str(getattr(settings, "VOLT_AI_PROVIDER", "openai")).lower().strip()
    use_openai = provider in {"openai", "auto"} and bool(getattr(settings, "OPENAI_API_KEY", "").strip())
    if use_openai:
        try:
            import base64
            from openai import OpenAI
            client = OpenAI(api_key=getattr(settings, "OPENAI_API_KEY", "").strip())
            model = str(getattr(settings, "OPENAI_VISION_MODEL", "gpt-4o-mini")).strip()
            image_data = base64.b64encode(image_bytes).decode("ascii")
            data_url = f"data:{mime_type};base64,{image_data}"
            prompt = (
                "You are analyzing an ELECTRICITY METER photo. "
                "Return only JSON with keys: meter_type, reading_kwh, meter_serial, confidence. "
                "meter_type should be one of: digital, analog, smart, prepaid, unknown. "
                "reading_kwh must be numeric if visible, otherwise null. confidence between 0 and 1. "
                "No markdown."
            )
            response = client.chat.completions.create(
                model=model,
                temperature=0.1,
                max_tokens=220,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": data_url}},
                        ],
                    }
                ],
            )
            parsed = _parse_json((response.choices[0].message.content or "").strip())
            ai_type = str(parsed.get("meter_type") or "").strip().lower()
            ai_reading = parsed.get("reading_kwh")
            ai_serial = str(parsed.get("meter_serial") or "").strip()
            ai_conf = max(0.0, min(1.0, _to_float(parsed.get("confidence"), default=0.0)))
            if ai_type:
                meter_type = ai_type
            if ai_reading is not None:
                maybe = _to_float(ai_reading, default=-1.0)
                if maybe >= 0:
                    reading = maybe
            if ai_serial:
                serial = ai_serial
            if ai_conf > 0:
                confidence = ai_conf
            source = "openai_meter_vision"
        except Exception as exc:
            logger.warning("Meter OpenAI analysis failed, fallback to OCR: %s", exc)
    if meter_type == "Unknown":
        meter_type = "unknown"
    tips: list[str] = []
    if reading is not None:
        tips.append("سجّل القراءة بنفس التاريخ كل شهر للحصول على مقارنة دقيقة.")
        tips.append("راقب أي قفزات غير طبيعية في القراءة لاكتشاف الاستهلاك الزائد مبكراً.")
    else:
        tips.append("أعد تصوير العداد بإضاءة أفضل وبدون انعكاس للحصول على قراءة أدق.")
    return {
        "meter_type": meter_type,
        "confidence": round(confidence, 2),
        "detected_text": (detected_text or "")[:4000],
        "reading_kwh": None if reading is None else round(float(reading), 2),
        "meter_serial": serial[:40],
        "tips": tips,
        "_meta": {"source": source},
    }
