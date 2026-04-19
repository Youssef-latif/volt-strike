from __future__ import annotations

import csv
import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from core.models import Brand, ReferenceDevice
from core.text_utils import normalize_text


class Command(BaseCommand):
    help = "Import large reference device catalogs from CSV/JSONL."

    def add_arguments(self, parser):
        parser.add_argument("--file", required=True, help="Path to CSV or JSONL file")
        parser.add_argument(
            "--egyptian-only",
            action="store_true",
            help="Import only rows marked as Egyptian brands",
        )
        parser.add_argument("--limit", type=int, default=0, help="Optional max rows to import")

    def handle(self, *args, **options):
        path = Path(options["file"])
        if not path.exists():
            raise CommandError(f"File not found: {path}")

        rows = list(self._iter_rows(path))
        created = 0
        updated = 0

        seen_keys: set[tuple[str, str]] = set()
        limit = max(0, int(options.get("limit") or 0))
        processed = 0

        for row in rows:
            if limit and processed >= limit:
                break
            brand_name = str(row.get("brand", "")).strip()
            model_name = str(row.get("model_name") or row.get("model") or "").strip()
            if not brand_name or not model_name:
                continue
            is_egyptian = str(row.get("is_egyptian", "")).lower() in {"1", "true", "yes"}
            if options.get("egyptian_only") and not is_egyptian:
                continue
            model_version = str(row.get("model_version") or "").strip()
            model_label = model_name if not model_version else f"{model_name} {model_version}".strip()

            brand, _ = Brand.objects.get_or_create(
                normalized_name=normalize_text(brand_name),
                defaults={
                    "name": brand_name,
                    "country": str(row.get("country", "")).strip(),
                    "is_egyptian": is_egyptian,
                },
            )
            if is_egyptian and not brand.is_egyptian:
                brand.is_egyptian = True
                brand.save(update_fields=["is_egyptian"])

            key = (brand.normalized_name, normalize_text(model_label))
            if key in seen_keys:
                continue
            seen_keys.add(key)

            ref, was_created = ReferenceDevice.objects.update_or_create(
                brand=brand,
                normalized_model_name=normalize_text(model_label),
                defaults={
                    "model_name": model_label,
                    "device_type": str(row.get("device_type", "unknown")).strip() or "unknown",
                    "typical_watt": max(0, int(float(row.get("typical_watt", 0) or 0))),
                    "min_watt": max(0, int(float(row.get("min_watt", row.get("typical_watt", 0)) or 0))),
                    "max_watt": max(0, int(float(row.get("max_watt", row.get("typical_watt", 0)) or 0))),
                    "aliases": ",".join(
                        [
                            a.strip()
                            for a in str(row.get("aliases", "")).split(",")
                            if a.strip()
                        ]
                    ),
                    "source": str(row.get("source", "import")).strip() or "import",
                    "confidence": float(row.get("confidence", 0.9) or 0.9),
                },
            )
            processed += 1
            if was_created:
                created += 1
            else:
                updated += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Import finished. created={created}, updated={updated}, total_rows={len(rows)}, processed={processed}"
            )
        )

    def _iter_rows(self, path: Path):
        if path.suffix.lower() == ".csv":
            with path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    yield row
            return

        if path.suffix.lower() in {".jsonl", ".ndjson"}:
            with path.open("r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    yield json.loads(line)
            return

        raise CommandError("Supported extensions: .csv, .jsonl, .ndjson")

