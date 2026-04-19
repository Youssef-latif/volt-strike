"""
OCR extraction using Tesseract. Requires the ``tesseract`` binary on PATH
(Windows: install from https://github.com/UB-Mannheim/tesseract/wiki).
Failures degrade gracefully: empty text and no parsed watt.
"""
from __future__ import annotations
import io
import logging
import re
from dataclasses import dataclass
from django.conf import settings
logger = logging.getLogger(__name__)
@dataclass(frozen=True)
class OCRResult:
    extracted_text: str
    parsed_watt: int | None
    parsed_voltage: int | None
_WATT_RE = re.compile(
    r"(?P<num>\d{1,5}(?:[.,]\d+)?)\s*(?:w|watt|watts)\b",
    flags=re.IGNORECASE,
)
_VOLT_RE = re.compile(
    r"(?P<num>\d{2,3}(?:[.,]\d+)?)\s*v(?:olt|olts)?\b",
    flags=re.IGNORECASE,
)
def _to_int(num: str) -> int | None:
    try:
        cleaned = num.replace(",", ".")
        return int(round(float(cleaned)))
    except (TypeError, ValueError):
        return None
def parse_watt_from_text(text: str) -> int | None:
    """Pick the largest plausible watt rating mentioned in OCR text."""
    best: int | None = None
    for m in _WATT_RE.finditer(text or ""):
        val = _to_int(m.group("num"))
        if val is None or val <= 0 or val > 50000:
            continue
        if best is None or val > best:
            best = val
    return best
def parse_voltage_from_text(text: str) -> int | None:
    """Best-effort voltage parse (e.g. 220V)."""
    for m in _VOLT_RE.finditer(text or ""):
        val = _to_int(m.group("num"))
        if val is None:
            continue
        if 100 <= val <= 480:
            return val
    return None
def extract_from_image(image_bytes: bytes) -> OCRResult:
    """
    Run Tesseract OCR on image bytes. Returns empty text if Tesseract is missing
    or the image cannot be decoded.
    """
    try:
        from PIL import Image
        import pytesseract
    except ImportError as exc:
        logger.warning("OCR dependencies missing: %s", exc)
        return OCRResult(extracted_text="", parsed_watt=None, parsed_voltage=None)
    tesseract_cmd = getattr(settings, "TESSERACT_CMD", None)
    if tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = str(tesseract_cmd)
    try:
        with Image.open(io.BytesIO(image_bytes)) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
            if max(w, h) < 1200:
                scale = 1200 / max(w, h)
                rgb = rgb.resize((int(w * scale), int(h * scale)))
            raw_text = pytesseract.image_to_string(rgb, lang=getattr(settings, "TESSERACT_LANG", "eng"))
    except Exception as exc:
        logger.warning("OCR failed: %s", exc)
        return OCRResult(extracted_text="", parsed_watt=None, parsed_voltage=None)
    text = (raw_text or "").strip()
    watt = parse_watt_from_text(text)
    voltage = parse_voltage_from_text(text)
    return OCRResult(extracted_text=text, parsed_watt=watt, parsed_voltage=voltage)
