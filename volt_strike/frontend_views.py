from __future__ import annotations

import os

from django.http import HttpRequest, HttpResponse
from django.shortcuts import redirect, render
from django.template import TemplateDoesNotExist


def index(request: HttpRequest) -> HttpResponse:
    return redirect("frontend-page", page="index.html")


def frontend_page(request: HttpRequest, page: str) -> HttpResponse:
    if not page.endswith(".html"):
        raise TemplateDoesNotExist(page)

    try:
        return render(
            request,
            page,
            {
                "google_client_id": os.getenv("GOOGLE_CLIENT_ID", ""),
            },
        )
    except TemplateDoesNotExist as exc:
        raise TemplateDoesNotExist(page) from exc

