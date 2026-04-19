"""
Energy estimation: watt resolution, kWh, and cost from configurable tariff.
Priority for watt:
1. OCR-derived watt (explicit rating on the label)
2. Default table by detected device category
3. Safe conservative fallback (``FALLBACK_WATT_DEFAULT``)
"""
from __future__ import annotations
import difflib
import math
from dataclasses import dataclass
from typing import Any
from django.conf import settings
DEVICE_DATA: dict[str, dict[str, float | int]] = {
    "air conditioner": {"watt": 1500, "hours": 6},
    "tv": {"watt": 100, "hours": 4},
    "fan": {"watt": 75, "hours": 8},
    "laptop": {"watt": 65, "hours": 6},
    "refrigerator": {"watt": 200, "hours": 24},
    "microwave": {"watt": 1000, "hours": 0.5},
    "washing machine": {"watt": 500, "hours": 1},
    "unknown device": {"watt": 100, "hours": 4},
}
DEVICE_TIPS: dict[str, list[str]] = {
    "air conditioner": [
        "اضبط المكيف على 24-26° صيفاً مع مروحة مساعدة لتقليل الحمل على الضاغط.",
        "نظف فلاتر المكيف بانتظام لضمان كفاءة التبريد وتقليل استهلاك الطاقة.",
        "تأكد من إغلاق النوافذ والأبواب جيداً لمنع تسرب الهواء البارد.",
    ],
    "tv": [
        "افصل التلفزيون من قابس الكهرباء عند عدم الاستخدام لتجنب استهلاك وضع الاستعداد.",
        "قم بتفعيل وضع توفير الطاقة (Energy Saving) من إعدادات الشاشة.",
        "قلل من سطوع الشاشة (Brightness) لتقليل سحب الكهرباء.",
    ],
    "fan": [
        "أطفئ المروحة عند مغادرة الغرفة، فهي تبرد الأشخاص وليس المكان.",
        "استخدم المراوح المزودة بمحركات التيار المستمر (DC) لتقليل سحب الكهرباء.",
    ],
    "laptop": [
        "افصل الشاحن فور امتلاء البطارية بالكامل للحفاظ عليها وتقليل الاستهلاك.",
        "قم بتفعيل وضع توفير الطاقة وتجنب تشغيل الشاشة بأقصى سطوع دائماً.",
    ],
    "refrigerator": [
        "لا تترك باب الثلاجة مفتوحاً لفترات طويلة لتجنب تسرب البرودة وعمل المحرك بجهد أكبر.",
        "اضبط الثلاجة على 3-4 درجات والفريزر على -18 درجة لحفظ مثالي بأقل طاقة.",
        "اترك مسافة تهوية كافية خلف الثلاجة لضمان كفاءة التبريد.",
    ],
    "microwave": [
        "افصل قابس الميكروويف بعد الانتهاء لأنه يستهلك كهرباء لتشغيل شاشته الرقمية في وضع الاستعداد.",
        "استخدم الميكروويف للتسخين السريع بدلاً من الفرن الكهربائي لتوفير الوقت والطاقة.",
    ],
    "washing machine": [
        "استخدم الغسالة بحمولة كاملة دائماً وتجنب تشغيلها لقطع قليلة لتقليل عدد الغسلات.",
        "اغسل بالماء البارد كلما أمكن، لأن تسخين الماء يستهلك الجزء الأكبر من طاقة الغسالة.",
    ],
}
_SYNONYMS: dict[str, str] = {
    "ac": "air conditioner",
    "a/c": "air conditioner",
    "air conditioning": "air conditioner",
    "air conditioner unit": "air conditioner",
    "television": "tv",
    "telly": "tv",
    "notebook": "laptop",
    "computer": "laptop",
    "pc": "laptop",
    "fridge": "refrigerator",
    "freezer": "refrigerator",
    "washer": "washing machine",
    "unknown electrical device": "unknown device",
}
@dataclass(frozen=True)
class EnergyEstimate:
    watt: int
    hours_per_day: float
    watt_source: str
    daily_kwh: float
    monthly_kwh: float
    estimated_cost: float
    tips: list[str]
def _normalize_label(name: str) -> str:
    return " ".join((name or "").lower().strip().split())
def resolve_device_key(device_name: str) -> str | None:
    """
    Map a free-form AI label to a DEVICE_DATA key, or None if unknown.
    """
    norm = _normalize_label(device_name)
    if not norm:
        return None
    if norm in _SYNONYMS:
        norm = _SYNONYMS[norm]
    if norm in DEVICE_DATA:
        return norm
    keys = list(DEVICE_DATA.keys())
    close = difflib.get_close_matches(norm, keys, n=1, cutoff=0.7)
    if close:
        return close[0]
    for key in DEVICE_DATA:
        if key in norm or norm in key:
            return key
    return None
def _electricity_price_per_kwh() -> float:
    return float(getattr(settings, "ELECTRICITY_PRICE_PER_KWH", 2.0))
def _fallback_watt() -> int:
    return int(getattr(settings, "SAFE_FALLBACK_WATT", 100))
def _fallback_hours() -> float:
    return float(getattr(settings, "FALLBACK_HOURS_PER_DAY", 4.0))
def estimate_energy(
    device_name: str,
    *,
    ocr_watt: int | None,
    ai_estimated_watt: int | None = None,
    ai_confidence: float = 0.0,
    user_hours_per_day: float | None = None,
    detected_brand: str | None = None,
    detected_model: str | None = None,
) -> EnergyEstimate:
    """
    Compute watt (priority: OCR > Catalog Match > AI > device table > fallback), kWh, and cost.
    """
    key = resolve_device_key(device_name)
    table = DEVICE_DATA[key] if key else {}
    default_watt = int(table.get("watt", _fallback_watt()))
    default_hours = float(table.get("hours", _fallback_hours()))
    catalog_watt = None
    if detected_brand and detected_model:
        from core.models import ReferenceDevice
        b_clean = detected_brand.strip()
        m_clean = detected_model.strip()
        if b_clean and m_clean:
            try:
                ref = ReferenceDevice.objects.filter(
                    brand__name__icontains=b_clean,
                    model_name__icontains=m_clean
                ).first()
                if ref and ref.typical_watt > 0:
                    catalog_watt = ref.typical_watt
            except Exception:
                pass
    if ocr_watt is not None and ocr_watt > 0:
        watt = int(ocr_watt)
        watt_source = "ocr"
        hours = default_hours if key else _fallback_hours()
    elif catalog_watt is not None:
        watt = catalog_watt
        hours = default_hours if key else _fallback_hours()
        watt_source = "catalog_match"
    elif ai_estimated_watt is not None and ai_estimated_watt > 0 and float(ai_confidence) > 0.6:
        watt = int(ai_estimated_watt)
        hours = default_hours if key else _fallback_hours()
        watt_source = "ai_estimate"
    elif key:
        watt = default_watt
        hours = default_hours
        watt_source = "device_default"
    else:
        watt = _fallback_watt()
        hours = _fallback_hours()
        watt_source = "fallback"
    if user_hours_per_day is not None:
        try:
            parsed_hours = float(user_hours_per_day)
            if 0.0 <= parsed_hours <= 24.0:
                hours = parsed_hours
        except (TypeError, ValueError):
            pass
    daily_kwh = (watt * hours) / 1000.0
    monthly_kwh = daily_kwh * 30.0
    price = _electricity_price_per_kwh()
    estimated_cost = round(monthly_kwh * price, 2)
    tips = _build_tips(key or "", device_name)
    return EnergyEstimate(
        watt=watt,
        hours_per_day=hours,
        watt_source=watt_source,
        daily_kwh=round(daily_kwh, 2),
        monthly_kwh=round(monthly_kwh, 2),
        estimated_cost=estimated_cost,
        tips=tips,
    )
def _build_tips(device_key: str, raw_name: str) -> list[str]:
    base = [
        "افصل الأجهزة من القابس عند عدم الاستخدام لتجنب الاستهلاك الخفي (خاصة الشواحن).",
        "استبدل الأجهزة القديمة بأخرى ذات كفاءة طاقة أعلى عند الحاجة للتجديد.",
        "التقط صورة لعدادك واحتفظ بها لمقارنة القراءات لاحقاً.",
    ]
    specific = DEVICE_TIPS.get(device_key, [])
    if not specific:
        k = resolve_device_key(raw_name)
        if k:
            specific = DEVICE_TIPS.get(k, [])
    if specific:
        out = list(dict.fromkeys(specific))
        for b in base:
            if b not in out:
                out.append(b)
    else:
        out = list(dict.fromkeys(base))
    return out[:5]
def compare_estimates(a: dict[str, Any], b: dict[str, Any]) -> dict[str, Any]:
    """Compare two analysis result dicts (monthly kWh and cost delta)."""
    ma = float(a.get("monthly_kwh") or 0)
    mb = float(b.get("monthly_kwh") or 0)
    ca = float(a.get("estimated_cost") or 0)
    cb = float(b.get("estimated_cost") or 0)
    higher = "a" if ma >= mb else "b"
    return {
        "monthly_kwh_delta": round(abs(ma - mb), 2),
        "estimated_cost_delta": round(abs(ca - cb), 2),
        "higher_monthly_kwh": higher,
        "a": {"device_name": a.get("device_name"), "monthly_kwh": ma},
        "b": {"device_name": b.get("device_name"), "monthly_kwh": mb},
    }
def round_for_api(value: float) -> float:
    """Consistent rounding for JSON (avoid long floats)."""
    if math.isnan(value) or math.isinf(value):
        return 0.0
    return round(float(value), 2)
