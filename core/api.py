from __future__ import annotations
import json
import os
import urllib.parse
import urllib.request
from datetime import timedelta
from typing import Any
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.models import User
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_http_methods
from apps.devices.services.analysis_service import InvalidImageError, validate_and_load_image
from apps.devices.services.meter_ai_service import analyze_meter_image
from apps.devices.services.ocr_service import extract_from_image
from .models import AuthEvent, MAX_DEVICES_PER_ACCOUNT, Brand, Device, MeterSnapshot, ReferenceDevice, UserProfile, NotificationLog
from .text_utils import normalize_text
def _ensure_session(request: HttpRequest) -> str:
    if not request.session.session_key:
        request.session.save()
    return request.session.session_key or ""
def _owner_q(request: HttpRequest) -> Q:
    if request.user.is_authenticated:
        return Q(owner_user=request.user)
    return Q(owner_session_key=_ensure_session(request))
def _json(request: HttpRequest) -> dict[str, Any]:
    try:
        body = (request.body or b"").decode("utf-8")
        return json.loads(body) if body else {}
    except Exception:
        return {}
def _api_login_required(view_func):
    def wrapped_view(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"ok": False, "error": "Unauthorized. Please log in."}, status=401)
        return view_func(request, *args, **kwargs)
    return wrapped_view
def _safe_int(value: Any, default: int = 0, minimum: int | None = None, maximum: int | None = None) -> int:
    try:
        parsed = int(float(value))
    except Exception:
        parsed = default
    if minimum is not None:
        parsed = max(minimum, parsed)
    if maximum is not None:
        parsed = min(maximum, parsed)
    return parsed
def _safe_float(
    value: Any, default: float = 0.0, minimum: float | None = None, maximum: float | None = None
) -> float:
    try:
        parsed = float(value)
    except Exception:
        parsed = default
    if minimum is not None:
        parsed = max(minimum, parsed)
    if maximum is not None:
        parsed = min(maximum, parsed)
    return parsed
def _period_days(period: str) -> int:
    if period == "week":
        return 7
    if period == "year":
        return 365
    return 30
def _device_kwh_for_days(device: Device, days: int) -> float:
    if not device.is_on:
        return 0.0
    return (
        max(0.0, float(device.watt) / 1000.0)
        * max(0.0, float(device.hours_per_day))
        * max(1.0, float(days))
        * max(1, int(device.count))
    )
def _owner_devices_count(request: HttpRequest) -> int:
    return Device.objects.filter(_owner_q(request)).count()
def _is_device_limit_reached(request: HttpRequest) -> bool:
    return _owner_devices_count(request) >= MAX_DEVICES_PER_ACCOUNT
def _ensure_profile(user: User) -> UserProfile:
    profile, _ = UserProfile.objects.get_or_create(user=user)
    return profile
def _client_ip(request: HttpRequest) -> str:
    xf = str(request.META.get("HTTP_X_FORWARDED_FOR") or "").strip()
    if xf:
        return xf.split(",")[0].strip()[:64]
    return str(request.META.get("REMOTE_ADDR") or "")[:64]
def _record_auth_event(
    request: HttpRequest,
    *,
    event_type: str,
    method: str,
    success: bool,
    user: User | None = None,
    email: str = "",
    error_message: str = "",
    metadata: dict[str, Any] | None = None,
) -> None:
    try:
        AuthEvent.objects.create(
            user=user,
            event_type=event_type,
            method=method[:32],
            success=bool(success),
            error_message=str(error_message or "")[:255],
            email=str(email or "")[:254],
            ip_address=_client_ip(request),
            user_agent=str(request.META.get("HTTP_USER_AGENT") or "")[:300],
            metadata=metadata or {},
        )
    except Exception:
        pass
def _user_public_payload(user: User) -> dict[str, Any]:
    profile = _ensure_profile(user)
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "firstName": user.first_name,
        "isStaff": bool(user.is_staff),
        "isSuperuser": bool(user.is_superuser),
        "lastLogin": user.last_login.isoformat() if user.last_login else None,
        "googleLinked": bool(profile.google_sub),
        "avatarUrl": profile.avatar_url,
    }
def _verify_google_id_token(id_token: str) -> dict[str, Any]:
    token = (id_token or "").strip()
    if not token:
        raise ValueError("Missing id token")
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    if not client_id:
        raise ValueError("GOOGLE_CLIENT_ID is not configured")
    url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": token})
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=12) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    aud = str(payload.get("aud") or "")
    if aud != client_id:
        raise ValueError("Google client mismatch")
    email = str(payload.get("email") or "").strip().lower()
    if not email:
        raise ValueError("Google account has no email")
    return payload
def _device_to_dict(d: Device) -> dict[str, Any]:
    return {
        "id": d.id,
        "name": d.name,
        "deviceType": d.device_type,
        "image": d.image_data_url,
        "isOn": d.is_on,
        "includeInUsage": d.include_in_usage,
        "count": d.count,
        "watt": d.watt,
        "hours": d.hours_per_day,
        "detectedBrand": d.detected_brand,
        "detectedModel": d.detected_model,
        "detectedConfidence": d.detected_confidence,
        "detectionSource": d.detection_source,
        "poweredOnSince": d.powered_on_since.isoformat() if d.powered_on_since else None,
        "createdAt": d.created_at.isoformat(),
        "updatedAt": d.updated_at.isoformat(),
    }
def _monthly_kwh(device: Device) -> float:
    if not device.is_on:
        return 0.0
    return max(0.0, float(device.watt) / 1000.0) * max(0.0, float(device.hours_per_day)) * 30.0 * max(1, int(device.count))
def _egypt_residential_cost(kwh: float) -> float:
    r = max(0.0, float(kwh))
    cost = 0.0
    def take(chunk: float, price: float):
        nonlocal r, cost
        if r <= 0:
            return
        c = min(r, chunk)
        cost += c * price
        r -= c
    take(50, 0.48)
    take(50, 0.58)
    take(100, 0.77)
    take(150, 1.06)
    take(300, 1.28)
    take(350, 1.35)
    if r > 0:
        cost += r * 1.45
    return cost
@ensure_csrf_cookie
@require_GET
def csrf(request: HttpRequest) -> JsonResponse:
    return JsonResponse({"csrfToken": get_token(request)})
@require_http_methods(["GET", "PATCH"])
def me(request: HttpRequest) -> JsonResponse:
    if request.method == "PATCH":
        if not request.user.is_authenticated:
            return JsonResponse({"ok": False, "error": "Unauthorized"}, status=401)
        data = _json(request)
        user = request.user
        if "firstName" in data:
            user.first_name = str(data["firstName"]).strip()[:150]
        if "email" in data:
            new_email = str(data["email"]).strip().lower()
            if new_email and User.objects.filter(email=new_email).exclude(id=user.id).exists():
                return JsonResponse({"ok": False, "error": "Email already in use"}, status=400)
            if new_email:
                user.email = new_email
                user.username = new_email
        if "password" in data:
            pwd = str(data["password"])
            if len(pwd) >= 6:
                user.set_password(pwd)
        user.save()
        if "password" in data and len(str(data["password"])) >= 6:
            update_session_auth_hash(request, user)
        if "avatarUrl" in data:
            profile = _ensure_profile(user)
            profile.avatar_url = str(data["avatarUrl"])
            profile.save(update_fields=["avatar_url", "updated_at"])
        return JsonResponse({"ok": True, "user": _user_public_payload(user)})
    device_count = _owner_devices_count(request)
    payload = {
        "isAuthenticated": bool(request.user.is_authenticated),
        "username": request.user.get_username() if request.user.is_authenticated else "",
        "deviceCount": device_count,
        "deviceLimit": MAX_DEVICES_PER_ACCOUNT,
        "canAddDevice": device_count < MAX_DEVICES_PER_ACCOUNT,
        "googleConfigured": bool(os.getenv("GOOGLE_CLIENT_ID", "").strip()),
    }
    if request.user.is_authenticated:
        payload["user"] = _user_public_payload(request.user)
    return JsonResponse(payload)
@csrf_exempt
@require_http_methods(["POST"])
@_api_login_required
def reset_account_data(request: HttpRequest) -> JsonResponse:
    Device.objects.filter(_owner_q(request)).delete()
    MeterSnapshot.objects.filter(_owner_q(request)).delete()
    return JsonResponse({"ok": True})
@require_GET
def reference_brands(request: HttpRequest) -> JsonResponse:
    items = (
        Brand.objects.all()
        .order_by("-is_egyptian", "name")
        .values("name", "country", "is_egyptian")[:2000]
    )
    return JsonResponse({"items": list(items)})
@require_GET
def reference_search(request: HttpRequest) -> JsonResponse:
    q = normalize_text(str(request.GET.get("q") or ""))
    if not q:
        return JsonResponse({"items": []})
    refs = (
        ReferenceDevice.objects.select_related("brand")
        .filter(normalized_model_name__contains=q)
        .order_by("-confidence", "brand__name", "model_name")[:50]
    )
    return JsonResponse(
        {
            "items": [
                {
                    "brand": r.brand.name,
                    "modelName": r.model_name,
                    "deviceType": r.device_type,
                    "watt": r.typical_watt,
                    "confidence": r.confidence,
                }
                for r in refs
            ]
        }
    )
@csrf_exempt
@require_http_methods(["POST"])
def login_view(request: HttpRequest) -> JsonResponse:
    data = _json(request)
    email_or_username = str(data.get("username") or data.get("email") or "").strip()
    password = str(data.get("password") or "").strip()
    user = authenticate(request, username=email_or_username, password=password)
    if user is None:
        _record_auth_event(
            request,
            event_type=AuthEvent.EventType.LOGIN,
            method="password",
            success=False,
            email=email_or_username.lower(),
            error_message="Invalid credentials",
        )
        return JsonResponse({"ok": False, "error": "Invalid credentials"}, status=400)
    login(request, user)
    _record_auth_event(
        request,
        event_type=AuthEvent.EventType.LOGIN,
        method="password",
        success=True,
        user=user,
        email=user.email or user.username,
    )
    return JsonResponse({"ok": True, "user": _user_public_payload(user)})
@csrf_exempt
@require_http_methods(["POST"])
def signup_view(request: HttpRequest) -> JsonResponse:
    data = _json(request)
    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    avatar = str(data.get("avatar") or "").strip()
    if not name or not email or len(password) < 6:
        _record_auth_event(
            request,
            event_type=AuthEvent.EventType.SIGNUP,
            method="password",
            success=False,
            email=email,
            error_message="Name, email and password (6+ chars) required",
        )
        return JsonResponse({"ok": False, "error": "Name, email and password (6+ chars) required"}, status=400)
    if User.objects.filter(username=email).exists():
        _record_auth_event(
            request,
            event_type=AuthEvent.EventType.SIGNUP,
            method="password",
            success=False,
            email=email,
            error_message="Email already exists",
        )
        return JsonResponse({"ok": False, "error": "Email already exists"}, status=400)
    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
        first_name=name[:150],
    )
    profile, _ = UserProfile.objects.get_or_create(user=user)
    if avatar:
        profile.avatar_url = avatar
        profile.save(update_fields=["avatar_url", "updated_at"])
    login(request, user)
    _record_auth_event(
        request,
        event_type=AuthEvent.EventType.SIGNUP,
        method="password",
        success=True,
        user=user,
        email=user.email,
    )
    return JsonResponse({"ok": True, "username": user.username, "user": _user_public_payload(user)})
@csrf_exempt
@require_http_methods(["POST"])
def google_auth_view(request: HttpRequest) -> JsonResponse:
    data = _json(request)
    token = str(data.get("credential") or "")
    try:
        payload = _verify_google_id_token(token)
    except Exception as exc:
        _record_auth_event(
            request,
            event_type=AuthEvent.EventType.GOOGLE_AUTH,
            method="google_oauth",
            success=False,
            error_message=f"Google auth failed: {exc}",
        )
        return JsonResponse({"ok": False, "error": f"Google auth failed: {exc}"}, status=400)
    email = str(payload.get("email") or "").strip().lower()
    first_name = str(payload.get("given_name") or payload.get("name") or "").strip()[:150]
    google_sub = str(payload.get("sub") or "").strip()
    user, created = User.objects.get_or_create(
        username=email,
        defaults={"email": email, "first_name": first_name},
    )
    changed = False
    if not user.email:
        user.email = email
        changed = True
    if first_name and not user.first_name:
        user.first_name = first_name
        changed = True
    if changed:
        user.save(update_fields=["email", "first_name"])
    profile = _ensure_profile(user)
    if google_sub and profile.google_sub != google_sub:
        profile.google_sub = google_sub
        profile.avatar_url = str(payload.get("picture") or "")
        profile.save(update_fields=["google_sub", "avatar_url", "updated_at"])
    login(request, user)
    _record_auth_event(
        request,
        event_type=AuthEvent.EventType.GOOGLE_AUTH,
        method="google_oauth",
        success=True,
        user=user,
        email=user.email,
        metadata={"created": created, "google_sub": bool(google_sub)},
    )
    return JsonResponse({"ok": True, "created": created, "username": user.username, "user": _user_public_payload(user)})
@csrf_exempt
@require_http_methods(["POST"])
def logout_view(request: HttpRequest) -> JsonResponse:
    if request.user.is_authenticated:
        _record_auth_event(
            request,
            event_type=AuthEvent.EventType.LOGOUT,
            method="session",
            success=True,
            user=request.user,
            email=request.user.email or request.user.username,
        )
    logout(request)
    return JsonResponse({"ok": True})
@require_GET
def admin_users_auth(request: HttpRequest) -> JsonResponse:
    if not request.user.is_authenticated or not request.user.is_staff:
        return JsonResponse({"ok": False, "error": "Forbidden"}, status=403)
    limit = max(1, min(500, _safe_int(request.GET.get("limit"), default=100, minimum=1, maximum=500)))
    users_qs = User.objects.all().order_by("-date_joined")[:limit]
    users = []
    for u in users_qs:
        profile = UserProfile.objects.filter(user=u).first()
        last_events = list(
            AuthEvent.objects.filter(user=u)
            .order_by("-created_at")
            .values("event_type", "method", "success", "error_message", "ip_address", "created_at")[:20]
        )
        users.append(
            {
                "id": u.id,
                "username": u.username,
                "email": u.email,
                "firstName": u.first_name,
                "isActive": bool(u.is_active),
                "isStaff": bool(u.is_staff),
                "isSuperuser": bool(u.is_superuser),
                "dateJoined": u.date_joined.isoformat() if u.date_joined else None,
                "lastLogin": u.last_login.isoformat() if u.last_login else None,
                "googleSub": profile.google_sub if profile else "",
                "avatarUrl": profile.avatar_url if profile else "",
                "events": [
                    {
                        **e,
                        "created_at": e["created_at"].isoformat() if e.get("created_at") else None,
                    }
                    for e in last_events
                ],
            }
        )
    recent_events = list(
        AuthEvent.objects.select_related("user")
        .order_by("-created_at")
        .values(
            "id",
            "event_type",
            "method",
            "success",
            "error_message",
            "email",
            "ip_address",
            "created_at",
            "user__id",
            "user__username",
        )[:200]
    )
    return JsonResponse(
        {
            "ok": True,
            "totalUsers": User.objects.count(),
            "totalAuthEvents": AuthEvent.objects.count(),
            "users": users,
            "recentAuthEvents": [
                {
                    **e,
                    "created_at": e["created_at"].isoformat() if e.get("created_at") else None,
                }
                for e in recent_events
            ],
        }
    )
@require_http_methods(["GET", "POST"])
@_api_login_required
def devices(request: HttpRequest) -> JsonResponse:
    if request.method == "GET":
        qs = Device.objects.filter(_owner_q(request)).order_by("-created_at")
        return JsonResponse(
            {
                "items": [_device_to_dict(d) for d in qs],
                "deviceCount": qs.count(),
                "deviceLimit": MAX_DEVICES_PER_ACCOUNT,
            }
        )
    data = _json(request)
    name = str(data.get("name") or "").strip()
    if not name:
        return JsonResponse({"ok": False, "error": "Name required"}, status=400)
    if _is_device_limit_reached(request):
        return JsonResponse(
            {"ok": False, "error": f"Device limit reached ({MAX_DEVICES_PER_ACCOUNT})"},
            status=400,
        )
    hours = _safe_float(data.get("hours"), default=4.0, minimum=0.0, maximum=24.0)
    d = Device(
        owner_user=request.user,
        owner_session_key="",
        name=name,
        device_type=str(data.get("deviceType") or Device.DeviceType.UNKNOWN),
        image_data_url=str(data.get("image") or ""),
        is_on=bool(data.get("isOn", True)),
        powered_on_since=timezone.now(),
        include_in_usage=bool(data.get("includeInUsage", True)),
        count=_safe_int(data.get("count"), default=1, minimum=1, maximum=100),
        watt=_safe_int(data.get("watt"), default=0, minimum=0, maximum=15000),
        hours_per_day=hours,
        detected_brand=str(data.get("detectedBrand") or "")[:120],
        detected_model=str(data.get("detectedModel") or "")[:180],
        detected_confidence=_safe_float(data.get("detectedConfidence"), default=0.0, minimum=0.0, maximum=1.0),
        detection_source=str(data.get("detectionSource") or "")[:64],
    )
    d.save()
    return JsonResponse({"ok": True, "item": _device_to_dict(d)}, status=201)
@require_http_methods(["PATCH", "DELETE"])
@_api_login_required
def device_detail(request: HttpRequest, device_id: int) -> JsonResponse:
    try:
        d = Device.objects.get(_owner_q(request), id=device_id)
    except Device.DoesNotExist:
        return JsonResponse({"ok": False, "error": "Not found"}, status=404)
    if request.method == "DELETE":
        d.delete()
        return JsonResponse({"ok": True})
    data = _json(request)
    if "name" in data:
        d.name = str(data["name"] or "").strip() or d.name
    if "deviceType" in data:
        d.device_type = str(data["deviceType"] or d.device_type)
    if "image" in data:
        d.image_data_url = str(data["image"] or "")
    if "isOn" in data:
        new_state = bool(data["isOn"])
        if new_state and not d.is_on:
            d.powered_on_since = timezone.now()
            d.last_long_on_alert_at = None
        if not new_state:
            d.last_long_on_alert_at = None
        d.is_on = new_state
    if "includeInUsage" in data:
        d.include_in_usage = bool(data["includeInUsage"])
    if "count" in data:
        d.count = _safe_int(data["count"], default=d.count, minimum=1, maximum=100)
    if "watt" in data:
        d.watt = _safe_int(data["watt"], default=d.watt, minimum=0, maximum=15000)
    if "hours" in data:
        d.hours_per_day = _safe_float(data["hours"], default=d.hours_per_day, minimum=0.0, maximum=24.0)
    if "detectedBrand" in data:
        d.detected_brand = str(data["detectedBrand"] or "")[:120]
    if "detectedModel" in data:
        d.detected_model = str(data["detectedModel"] or "")[:180]
    if "detectedConfidence" in data:
        d.detected_confidence = _safe_float(data["detectedConfidence"], default=0.0, minimum=0.0, maximum=1.0)
    if "detectionSource" in data:
        d.detection_source = str(data["detectionSource"] or "")[:64]
    d.save()
    return JsonResponse({"ok": True, "item": _device_to_dict(d)})
@csrf_exempt
@require_http_methods(["POST"])
@_api_login_required
def device_duplicate(request: HttpRequest, device_id: int) -> JsonResponse:
    if _is_device_limit_reached(request):
        return JsonResponse(
            {"ok": False, "error": f"Device limit reached ({MAX_DEVICES_PER_ACCOUNT})"},
            status=400,
        )
    try:
        src = Device.objects.get(_owner_q(request), id=device_id)
    except Device.DoesNotExist:
        return JsonResponse({"ok": False, "error": "Not found"}, status=404)
    duplicate = Device.objects.create(
        owner_user=src.owner_user,
        owner_session_key="",
        name=src.name,
        device_type=src.device_type,
        image_data_url=src.image_data_url,
        is_on=src.is_on,
        powered_on_since=timezone.now() if src.is_on else src.powered_on_since,
        include_in_usage=src.include_in_usage,
        count=src.count,
        watt=src.watt,
        hours_per_day=src.hours_per_day,
    )
    return JsonResponse({"ok": True, "item": _device_to_dict(duplicate)}, status=201)
@require_http_methods(["GET", "POST"])
@_api_login_required
def meter(request: HttpRequest) -> JsonResponse:
    if request.method == "GET":
        snap = (
            MeterSnapshot.objects.filter(_owner_q(request)).order_by("-created_at").first()
        )
        return JsonResponse(
            {
                "item": None
                if not snap
                else {"name": snap.name, "photo": snap.photo_data_url, "createdAt": snap.created_at.isoformat()}
            }
        )
    data = _json(request)
    name = str(data.get("name") or "").strip()
    if not name:
        return JsonResponse({"ok": False, "error": "Name required"}, status=400)
    snap = MeterSnapshot(
        owner_user=request.user,
        owner_session_key="",
        name=name,
        photo_data_url=str(data.get("photo") or ""),
    )
    snap.save()
    return JsonResponse({"ok": True})
@require_http_methods(["POST"])
@_api_login_required
def meter_analyze(request: HttpRequest) -> JsonResponse:
    upload = request.FILES.get("image")
    if not upload:
        return JsonResponse({"ok": False, "error": "Image file is required"}, status=400)
    try:
        image_bytes, mime = validate_and_load_image(upload)
        ocr = extract_from_image(image_bytes)
        result = analyze_meter_image(
            image_bytes,
            mime,
            detected_text=ocr.extracted_text,
        )
        return JsonResponse(
            {
                "meter_type": result.get("meter_type", "unknown"),
                "confidence": result.get("confidence", 0.0),
                "detected_text": result.get("detected_text", ""),
                "reading_kwh": result.get("reading_kwh"),
                "meter_serial": result.get("meter_serial", ""),
                "tips": result.get("tips", []),
            }
        )
    except InvalidImageError as exc:
        return JsonResponse({"ok": False, "error": str(exc)}, status=400)
    except Exception:
        return JsonResponse({"ok": False, "error": "Failed to analyze meter image"}, status=502)
@require_GET
@_api_login_required
def usage_summary(request: HttpRequest) -> JsonResponse:
    period = str(request.GET.get("period") or "month").strip().lower()
    days = _period_days(period)
    devices = list(Device.objects.filter(_owner_q(request)))
    included = [d for d in devices if d.include_in_usage]
    total_kwh = sum(_device_kwh_for_days(d, days) for d in included)
    total_cost = _egypt_residential_cost(total_kwh)
    by_device = []
    for d in included:
        kwh = _device_kwh_for_days(d, days)
        by_device.append(
            {
                "id": d.id,
                "name": d.name,
                "kwh": round(kwh, 2),
                "watt": d.watt,
                "hours": d.hours_per_day,
                "count": d.count,
            }
        )
    by_device.sort(key=lambda x: x["kwh"], reverse=True)
    return JsonResponse(
        {
            "period": period,
            "days": days,
            "deviceCount": len(devices),
            "includedCount": len(included),
            "kwh": round(total_kwh, 2),
            "costEgp": round(total_cost, 2),
            "byDevice": by_device,
        }
    )
@require_GET
@_api_login_required
def meter_recommendation(request: HttpRequest) -> JsonResponse:
    days = max(1, min(90, int(request.GET.get("days", "30"))))
    devices = [d for d in Device.objects.filter(_owner_q(request)) if d.include_in_usage]
    period = str(request.GET.get("period") or "").strip().lower()
    base_days = _period_days(period) if period in {"week", "month", "year"} else 30
    period_kwh = sum(_device_kwh_for_days(d, base_days) for d in devices)
    period_cost = _egypt_residential_cost(period_kwh)
    daily_avg_cost = period_cost / max(1, base_days)
    recommended = daily_avg_cost * days
    return JsonResponse(
        {
            "days": days,
            "period": period or "month",
            "periodDays": base_days,
            "periodKwh": round(period_kwh, 2),
            "periodCostEgp": round(period_cost, 2),
            "recommendedRechargeEgp": round(recommended, 2),
            "dailyAverageCostEgp": round(daily_avg_cost, 2),
            "explain": "Based on active included devices, runtime hours and Egyptian residential tariff estimate.",
        }
    )
@require_http_methods(["GET", "POST"])
@_api_login_required
def notifications(request: HttpRequest) -> JsonResponse:
    threshold_hours = max(1, min(72, int(request.GET.get("hours", "6"))))
    now = timezone.now()
    cutoff = now - timedelta(hours=threshold_hours)
    queryset = Device.objects.filter(_owner_q(request), is_on=True, powered_on_since__lte=cutoff)
    items = []
    for d in queryset:
        if d.last_long_on_alert_at and d.last_long_on_alert_at >= cutoff:
            continue
        running_hours = int((now - d.powered_on_since).total_seconds() // 3600)
        items.append(
            {
                "id": d.id,
                "title": f"Device still ON: {d.name}",
                "message": f"{d.name} has been ON for {running_hours} hours. Consider turning it off.",
                "runningHours": running_hours,
                "severity": "warning",
            }
        )
    if request.method == "POST":
        data = _json(request)
        device_id = int(data.get("deviceId") or 0)
        if device_id:
            Device.objects.filter(_owner_q(request), id=device_id).update(last_long_on_alert_at=now)
        return JsonResponse({"ok": True})
    return JsonResponse({"items": items})
@require_GET
def dashboard_stats(request: HttpRequest) -> JsonResponse:
    if not request.user.is_authenticated or not request.user.is_staff:
        return JsonResponse({"ok": False, "error": "Forbidden"}, status=403)
    total_users = User.objects.count()
    total_devices = Device.objects.count()
    users_with_devices = User.objects.filter(device__isnull=False).distinct().count()
    avg_devices_per_user = round(total_devices / max(1, total_users), 2)
    users = list(
        User.objects.annotate(device_count=Count("device"))
        .order_by("-device_count", "username")
        .values("username", "email", "device_count", "is_staff")[:100]
    )
    return JsonResponse(
        {
            "ok": True,
            "totalUsers": total_users,
            "totalDevices": total_devices,
            "usersWithDevices": users_with_devices,
            "avgDevicesPerUser": avg_devices_per_user,
            "deviceLimit": MAX_DEVICES_PER_ACCOUNT,
            "users": users,
        }
    )
@require_http_methods(["POST"])
def record_notification_log(request: HttpRequest) -> JsonResponse:
    data = _json(request)
    notif_type = str(data.get("type", "info")).strip()[:32]
    msg = str(data.get("message", "")).strip()[:500]
    if not msg:
        return JsonResponse({"ok": False, "error": "Message is required"}, status=400)
    owner_user = request.user if request.user.is_authenticated else None
    owner_session_key = "" if owner_user else _ensure_session(request)
    NotificationLog.objects.create(
        owner_user=owner_user,
        owner_session_key=owner_session_key,
        notification_type=notif_type,
        message=msg
    )
    return JsonResponse({"ok": True})
