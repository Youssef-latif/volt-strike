"""
Optional Celery integration.

Define a real Celery task in your worker project and call
``run_device_analysis_upload`` from the task body so this app stays free of a
hard Celery dependency at import time.
"""

from __future__ import annotations

from typing import Any

from apps.devices.services.analysis_service import analyze_device_image


def run_device_analysis_upload(file_obj, *, use_cache: bool = True) -> tuple[dict[str, Any], dict[str, Any]]:
    """Thin wrapper for workers — same contract as the HTTP pipeline."""
    return analyze_device_image(file_obj, use_cache=use_cache)
