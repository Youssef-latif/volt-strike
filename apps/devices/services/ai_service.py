"""
AI vision layer for electrical device identification.
Designed for pluggable providers: set ``settings.VOLT_AI_PROVIDER`` to ``openai``
or ``fallback``. OpenAI Vision is the primary integration; failures cascade to
heuristic / keyword fallbacks so the API stays available.
"""
from __future__ import annotations
import difflib
import json
import logging
import re
from dataclasses import dataclass
from typing import Any, Protocol
from django.conf import settings
logger = logging.getLogger(__name__)
@dataclass(frozen=True)
class DeviceDetection:
    """Normalized output from any vision provider."""
    device_name: str
    estimated_watt: int | None
    confidence: float
    provider: str
    brand: str = ""
    model: str = ""
    notes: str = ""
    watt_range: tuple[int, int] | None = None
class VisionProvider(Protocol):
    """Contract for swapping AI backends (OpenAI, future Gemini, local models, etc.)."""
    def detect(self, image_bytes: bytes, mime_type: str) -> DeviceDetection: ...
class FallbackVisionProvider:
    """Keyword-based guess from raw OCR text when no cloud model is available."""
    def __init__(self, ocr_hint: str = "") -> None:
        self._ocr_hint = (ocr_hint or "").lower()
    def detect(self, image_bytes: bytes, mime_type: str) -> DeviceDetection:
        text = self._ocr_hint
        name = "Unknown Device"
        estimated_watt: int | None = None
        confidence = 0.25
        rules = [
            (["air condition", " a/c", "ac unit", "inverter ac"], "Air Conditioner", 1500, 0.5),
            (["television", " tv", "led tv", "lcd"], "TV", 100, 0.5),
            (["laptop", "notebook", "macbook"], "Laptop", 65, 0.5),
            (["fan", "ceiling fan"], "Fan", 75, 0.5),
            (["refrigerator", "fridge", "freezer"], "Refrigerator", 200, 0.45),
            (["microwave"], "Microwave", 1000, 0.45),
            (["washer", "washing machine"], "Washing machine", 500, 0.45),
        ]
        for keywords, label, guess_watt, conf in rules:
            if any(k.strip() in text for k in keywords):
                name = label
                estimated_watt = guess_watt
                confidence = conf
                break
        return DeviceDetection(
            device_name=name,
            estimated_watt=estimated_watt,
            confidence=confidence,
            provider="fallback_keywords",
        )
AI_VISION_PROMPT = (
    "You are a professional electrical engineer and product identification system.\n\n"
    "Your goal is to maximize REAL accuracy, not guess.\n\n"
    "====================================\n"
    "RULES\n"
    "=====\n"
    "* NEVER guess blindly\n"
    "* If exact identification is not possible, return:\n"
    "  * best match\n"
    "  * confidence level\n"
    "* Always try to extract model numbers or brand names\n\n"
    "====================================\n"
    "TASK\n"
    "====\n"
    "1. Identify:\n"
    "   * device type\n"
    "   * brand (if visible)\n"
    "   * model (if visible)\n"
    "2. Extract all readable text (labels, watt, voltage)\n"
    "3. If model or brand is detected:\n"
    "   * prioritize real-world estimation based on known specs\n"
    "4. If no exact match:\n"
    "   * provide realistic estimation range\n\n"
    "====================================\n"
    "OUTPUT (JSON)\n"
    "=============\n"
    "{\n"
    '"device_type": "",\n'
    '"brand": "",\n'
    '"model": "",\n'
    '"confidence": 0.0,\n'
    '"watt": {\n'
    '"value": 0,\n'
    '"range": [0, 0],\n'
    '"source": "ocr | estimation"\n'
    "},\n"
    '"notes": "explain how confident and why"\n'
    "}\n\n"
    "====================================\n"
    "GOAL\n"
    "====\n"
    "Maximize realism and reliability, even if confidence is lower.\n"
    "Do NOT fake precision."
)
class OpenAIVisionProvider:
    """OpenAI multimodal chat completion (Vision)."""
    def __init__(self, api_key: str | None = None, model: str | None = None) -> None:
        self._api_key = (api_key or getattr(settings, "OPENAI_API_KEY", "") or "").strip()
        self._model = (model or getattr(settings, "OPENAI_VISION_MODEL", "gpt-4o-mini")).strip()
    def detect(self, image_bytes: bytes, mime_type: str) -> DeviceDetection:
        if not self._api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured")
        import base64
        from openai import OpenAI
        b64 = base64.b64encode(image_bytes).decode("ascii")
        data_url = f"data:{mime_type};base64,{b64}"
        client = OpenAI(api_key=self._api_key)
        prompt = AI_VISION_PROMPT
        response = client.chat.completions.create(
            model=self._model,
            temperature=0.2,
            max_tokens=600,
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
        raw = (response.choices[0].message.content or "").strip()
        parsed = _parse_openai_json(raw)
        name = _normalize_device_name(str(parsed.get("device_type") or parsed.get("device_name") or "Unknown Device"))
        watt_dict = parsed.get("watt")
        if isinstance(watt_dict, dict):
            ai_watt = _clean_watt(watt_dict.get("value"))
            watt_range_raw = watt_dict.get("range")
            if isinstance(watt_range_raw, list) and len(watt_range_raw) == 2:
                try:
                    watt_range = (int(watt_range_raw[0]), int(watt_range_raw[1]))
                except (ValueError, TypeError):
                    watt_range = None
            else:
                watt_range = None
        else:
            ai_watt = _clean_watt(parsed.get("estimated_watt"))
            watt_range = None
        confidence = _clamp_float(parsed.get("confidence"), default=0.5)
        brand = str(parsed.get("brand") or "").strip()
        model_name = str(parsed.get("model") or "").strip()
        notes = str(parsed.get("notes") or "").strip()
        return DeviceDetection(
            device_name=name,
            estimated_watt=ai_watt,
            confidence=confidence,
            provider="openai",
            brand=brand,
            model=model_name,
            notes=notes,
            watt_range=watt_range,
        )
class GeminiVisionProvider:
    """Google Gemini vision integration."""
    def __init__(self, api_key: str | None = None, model: str | None = None) -> None:
        self._api_key = (api_key or getattr(settings, "GEMINI_API_KEY", "") or "").strip()
        self._model = (model or getattr(settings, "GEMINI_VISION_MODEL", "gemini-1.5-flash")).strip()
    def detect(self, image_bytes: bytes, mime_type: str) -> DeviceDetection:
        if not self._api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured")
        import google.generativeai as genai
        genai.configure(api_key=self._api_key)
        model = genai.GenerativeModel(self._model)
        blob = {
            "mime_type": mime_type,
            "data": image_bytes
        }
        response = model.generate_content([AI_VISION_PROMPT, blob])
        raw = (response.text or "").strip()
        parsed = _parse_openai_json(raw)
        name = _normalize_device_name(str(parsed.get("device_type") or parsed.get("device_name") or "Unknown Device"))
        watt_dict = parsed.get("watt")
        if isinstance(watt_dict, dict):
            ai_watt = _clean_watt(watt_dict.get("value"))
            watt_range_raw = watt_dict.get("range")
            if isinstance(watt_range_raw, list) and len(watt_range_raw) == 2:
                try:
                    watt_range = (int(watt_range_raw[0]), int(watt_range_raw[1]))
                except (ValueError, TypeError):
                    watt_range = None
            else:
                watt_range = None
        else:
            ai_watt = _clean_watt(parsed.get("estimated_watt"))
            watt_range = None
        confidence = _clamp_float(parsed.get("confidence"), default=0.5)
        brand = str(parsed.get("brand") or "").strip()
        model_name = str(parsed.get("model") or "").strip()
        notes = str(parsed.get("notes") or "").strip()
        return DeviceDetection(
            device_name=name,
            estimated_watt=ai_watt,
            confidence=confidence,
            provider="gemini",
            brand=brand,
            model=model_name,
            notes=notes,
            watt_range=watt_range,
        )
def _clean_watt(value: Any) -> int | None:
    try:
        watt = int(round(float(str(value).replace(",", "."))))
    except (TypeError, ValueError):
        return None
    if 1 <= watt <= 50000:
        return watt
    return None
def _normalize_device_name(name: str) -> str:
    raw = " ".join((name or "").strip().split())
    if not raw:
        return "Unknown Device"
    aliases = {
        "ac": "Air Conditioner",
        "a/c": "Air Conditioner",
        "air conditioning": "Air Conditioner",
        "television": "TV",
        "fridge": "Refrigerator",
        "washer": "Washing machine",
        "pc": "Laptop",
    }
    lower = raw.lower()
    if lower in aliases:
        return aliases[lower]
    known = [
        "Air Conditioner",
        "Fan",
        "TV",
        "Washing machine",
        "Refrigerator",
        "Laptop",
        "Microwave",
        "Heater",
        "Unknown Device",
    ]
    match = difflib.get_close_matches(raw, known, n=1, cutoff=0.78)
    return match[0] if match else raw
def _clamp_float(value: Any, default: float = 0.0) -> float:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return default
    return max(0.0, min(1.0, v))
def _parse_openai_json(raw: str) -> dict[str, Any]:
    """Strip optional ```json fences and parse JSON object."""
    text = raw.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL | re.IGNORECASE)
    if fence:
        text = fence.group(1).strip()
    try:
        data = json.loads(text)
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        pass
    return {}
def detect_device(
    image_bytes: bytes,
    mime_type: str,
    *,
    ocr_text_for_fallback: str = "",
) -> DeviceDetection:
    """
    Run configured vision provider with automatic fallback.
    Order:
    1. OpenAI (if ``VOLT_AI_PROVIDER`` is ``openai`` and key present)
    2. Keyword fallback using OCR text (if provided) or generic unknown
    """
    provider_name = str(getattr(settings, "VOLT_AI_PROVIDER", "gemini")).lower().strip()
    errors: list[str] = []
    if provider_name in {"gemini", "auto"}:
        try:
            return GeminiVisionProvider().detect(image_bytes, mime_type)
        except Exception as exc:
            errors.append(str(exc))
            logger.warning("Gemini vision failed, trying fallback/openai: %s", exc)
    if provider_name in {"openai", "auto"}:
        try:
            return OpenAIVisionProvider().detect(image_bytes, mime_type)
        except Exception as exc:
            errors.append(str(exc))
            logger.warning("OpenAI vision failed, using fallback: %s", exc)
    try:
        return FallbackVisionProvider(ocr_text_for_fallback).detect(image_bytes, mime_type)
    except Exception as exc:
        errors.append(str(exc))
        logger.exception("Fallback vision failed")
        return DeviceDetection(
            device_name="Unknown Device",
            estimated_watt=None,
            confidence=0.15,
            provider="fallback_safe",
        )
