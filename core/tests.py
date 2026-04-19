import json

from django.contrib.auth.models import User
from django.test import Client, TestCase
from django.utils import timezone

from .models import MAX_DEVICES_PER_ACCOUNT, Device


class ApiTests(TestCase):
    def setUp(self):
        self.client = Client()
        session = self.client.session
        if not session.session_key:
            session.save()
        self.session_key = session.session_key or ""

    def _create_device(self, **overrides):
        defaults = {
            "owner_session_key": self.session_key,
            "name": "TV",
            "watt": 120,
            "hours_per_day": 4,
            "count": 1,
            "is_on": True,
            "powered_on_since": timezone.now(),
        }
        defaults.update(overrides)
        return Device.objects.create(**defaults)

    def test_usage_summary_period_week(self):
        self._create_device(name="A", watt=100, hours_per_day=2)
        resp = self.client.get("/api/usage/summary/?period=week")
        self.assertEqual(resp.status_code, 200)
        payload = resp.json()
        self.assertEqual(payload["period"], "week")
        self.assertEqual(payload["days"], 7)
        self.assertGreater(payload["kwh"], 0)

    def test_device_limit_enforced(self):
        for i in range(MAX_DEVICES_PER_ACCOUNT):
            self._create_device(owner_session_key=self.session_key, name=f"D{i}")
        resp = self.client.post(
            "/api/devices/",
            data=json.dumps({"name": "overflow", "watt": 50, "hours": 2}),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("limit", resp.json().get("error", "").lower())

    def test_dashboard_requires_staff(self):
        user = User.objects.create_user(username="u@e.com", email="u@e.com", password="secret123")
        self.client.force_login(user)
        resp = self.client.get("/api/dashboard/stats/")
        self.assertEqual(resp.status_code, 403)
