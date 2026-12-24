"""Download the seed photos referenced by backend/seed_assets/manifest.json.

The photos are CC-licensed Wikimedia Commons files. They are fetched at setup time
rather than committed, so the repository stays free of binary datasets.
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "backend" / "seed_assets" / "manifest.json"
TARGET = ROOT / "backend" / "seed_assets" / "raw"
UA = "CivicMindSeed/1.0 (civic reporting demo)"


def main() -> int:
    entries = json.loads(MANIFEST.read_text())
    TARGET.mkdir(parents=True, exist_ok=True)
    downloaded = 0
    for group in entries.values():
        for item in group:
            name = Path(item["file"]).name
            target = TARGET / name
            if target.exists():
                continue
            page = item.get("page") or ""
            title = urllib.parse.unquote(page.rsplit("/wiki/", 1)[-1]).replace("_", " ")
            url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(title) + "?width=1000"
            try:
                request = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(request, timeout=60) as response:
                    data = response.read()
                if len(data) < 10_000:
                    raise ValueError("response too small")
                target.write_bytes(data)
                downloaded += 1
                print("fetched", name)
            except Exception as exc:  # pragma: no cover - network dependent
                print("failed", name, exc)
    print(f"{downloaded} images downloaded to {TARGET}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
