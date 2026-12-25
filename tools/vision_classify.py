#!/usr/bin/env python3
"""CivicMind vision worker: re-classify reports that the keyword fallback handled.

Runs in GitHub Actions on a free runner (2 vCPU, CPU only). For each report whose
`ai.engine` starts with "rules" it downloads the photo, runs the fine-tuned
EfficientNet-B0 TorchScript classifier, maps the model class to the platform's
category vocabulary, recomputes the platform priority formula, and writes the
result back to Supabase.

Idempotent: a report whose engine already names this model is skipped, so running
twice changes nothing. Errors on one report never stop the others.
"""
import io
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

import torch
from PIL import Image, ImageOps

URL = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_KEY"]
EMAIL = os.environ.get("BOT_EMAIL", "")
PASSWORD = os.environ.get("BOT_PASSWORD", "")
MODEL_PATH = os.environ.get("MODEL_PATH", "tools/civicmind_classifier.pt")
MAX_REPORTS = int(os.environ.get("MAX_REPORTS", "12"))
ENGINE = "vision-model-efficientnet-b0"
MODEL_VERSION = "rdd2022+taco+commons/6cls/2026-12-24"
MIN_CONFIDENCE = 0.55

# trained class -> platform category
CLASS_TO_CATEGORY = {
    "road_damage": "pothole",
    "waste_accumulation": "garbage",
    "street_lighting": "lighting",
    # no_issue means "nothing wrong here": keep the report but mark it for a human
    "no_issue": "other",
}

# output order of the exported TorchScript (see artifacts/preprocessing.json)
CLASS_ORDER = ["road_damage", "waste_accumulation", "street_lighting", "no_issue"]

MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]
SIZE = 224
RESIZE_SHORT = 256

URGENT = ["accident", "injury", "child", "school", "hospital", "danger", "urgent",
          "sewage", "collapse", "حريق", "حادث", "إصابة", "أطفال", "مدرسة", "مستشفى",
          "خطر", "عاجل", "صرف صحي", "انهيار"]
MINOR = ["cosmetic", "minor", "small", "paint", "تجميلي", "بسيط", "صغير", "دهان"]


# ---------------------------------------------------------------- HTTP helpers
def request(method, path, body=None, token=None, prefer=None, params=None):
    url = URL + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    headers = {"apikey": KEY, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if prefer:
        headers["Prefer"] = prefer
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        detail = e.read()[:400].decode("utf8", "ignore")
        raise RuntimeError(f"{method} {path} -> {e.code}: {detail}") from None


def sign_in():
    if not EMAIL or not PASSWORD:
        raise SystemExit("CIVICMIND_BOT_EMAIL / CIVICMIND_BOT_PASSWORD are not set")
    res = request("POST", "/auth/v1/token?grant_type=password",
                  {"email": EMAIL, "password": PASSWORD})
    return res["access_token"]


# ------------------------------------------------------------------ inference
def load_model():
    model = torch.jit.load(MODEL_PATH, map_location="cpu").eval()
    torch.set_num_threads(2)
    return model


def preprocess(image):
    image = ImageOps.exif_transpose(image).convert("RGB")
    w, h = image.size
    s = RESIZE_SHORT / min(w, h)
    image = image.resize((max(SIZE, int(round(w * s))), max(SIZE, int(round(h * s)))),
                         Image.BICUBIC)
    w, h = image.size
    left, top = (w - SIZE) // 2, (h - SIZE) // 2
    image = image.crop((left, top, left + SIZE, top + SIZE))
    x = torch.frombuffer(bytearray(image.tobytes()), dtype=torch.uint8)
    x = x.view(SIZE, SIZE, 3).permute(2, 0, 1).float().div(255.0)
    x = (x - torch.tensor(MEAN).view(3, 1, 1)) / torch.tensor(STD).view(3, 1, 1)
    return x.unsqueeze(0)


def classify(model, photo_path, classes):
    url = f"{URL}/storage/v1/object/public/report-photos/{urllib.parse.quote(photo_path)}"
    with urllib.request.urlopen(url, timeout=60) as r:
        image = Image.open(io.BytesIO(r.read()))
    with torch.no_grad():
        logits = model(preprocess(image))[0]
    probs = logits.softmax(0).tolist()
    scored = dict(zip(classes, probs))
    label = max(scored, key=scored.get)
    return label, scored


# ------------------------------------------------------------------- priority
def haversine_m(lat1, lon1, lat2, lon2):
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def priority(token, report, severity, area_m2, base_severity):
    lat, lng = report["lat"], report["lng"]
    # 300 m box, last 30 days
    dlat = 300 / 111320.0
    dlng = 300 / (111320.0 * max(0.2, math.cos(math.radians(lat))))
    nearby_rows = request("GET", "/rest/v1/reports", token=token, params={
        "select": "id,lat,lng,created_at",
        "lat": f"gte.{lat - dlat}", "lng": f"gte.{lng - dlng}",
        "order": "created_at.desc", "limit": "200"})
    count = 0
    for row in nearby_rows or []:
        if row["id"] == report["id"]:
            continue
        if abs(row["lat"] - lat) > dlat or abs(row["lng"] - lng) > dlng:
            continue
        try:
            created = datetime.fromisoformat(row["created_at"].replace("Z", "+00:00"))
        except Exception:
            continue
        age_days = (datetime.now(timezone.utc) - created).total_seconds() / 86400
        if age_days > 30:
            continue
        if haversine_m(lat, lng, row["lat"], row["lng"]) <= 300:
            count += 1

    text = f"{report.get('title') or ''} {report.get('description') or ''}".lower()
    if any(k in text for k in URGENT):
        severity = min(5.0, severity + 1)
    elif any(k in text for k in MINOR):
        severity = max(1.0, severity - 0.5)

    try:
        created = datetime.fromisoformat(report["created_at"].replace("Z", "+00:00"))
        age_days = max(0.0, (datetime.now(timezone.utc) - created).total_seconds() / 86400)
    except Exception:
        age_days = 0.0

    w = {"severity": 0.35, "frequency": 0.25, "affected_area": 0.20, "time": 0.20}
    s = min(1.0, severity / 5.0)
    f = min(1.0, count / 12.0)
    a = min(1.0, area_m2 / 1500.0)
    t = math.exp(-age_days / 45.0)
    score = s * w["severity"] + f * w["frequency"] + a * w["affected_area"] + t * w["time"]
    band = "critical" if score >= 0.70 else "high" if score >= 0.55 else "medium" if score >= 0.40 else "low"
    breakdown = {
        "score": round(score, 3),
        "components": {
            "severity": {"value": round(s, 3), "weight": w["severity"],
                         "contribution": round(s * w["severity"], 3),
                         "reason": f"model class severity (base {base_severity})"},
            "frequency": {"value": round(f, 3), "weight": w["frequency"],
                          "contribution": round(f * w["frequency"], 3),
                          "reason": f"{count} reports within 300 m in the last 30 days"},
            "affected_area": {"value": round(a, 3), "weight": w["affected_area"],
                              "contribution": round(a * w["affected_area"], 3),
                              "reason": f"{round(area_m2)} m² estimated (cap 1500 m²)"},
            "time": {"value": round(t, 3), "weight": w["time"],
                     "contribution": round(t * w["time"], 3),
                     "reason": "recency decay over 45 days"},
        },
        "nearby_report_count": count,
        "weights": w,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }
    return round(score, 3), band, breakdown, severity


# ----------------------------------------------------------------------- main
def main():
    token = sign_in()
    model = load_model()
    classes = CLASS_ORDER
    cats = request("GET", "/rest/v1/categories", token=token,
                   params={"select": "slug,base_severity,department_slug"})
    cat_meta = {c["slug"]: c for c in cats}

    reports = request("GET", "/rest/v1/reports", token=token, params={
        "select": "id,reference,title,description,category_slug,category_confidence,"
                  "lat,lng,photo_path,severity,affected_area_m2,created_at,ai,status",
        "order": "created_at.asc", "limit": "60"})

    pending = [r for r in reports
               if str(((r.get("ai") or {}).get("engine")) or "").startswith("rules")
               and r.get("photo_path")]
    print(f"reports fetched: {len(reports)}, needing the vision model: {len(pending)}")
    done = skipped = failed = 0
    t0 = time.time()

    for rep in pending[:MAX_REPORTS]:
        try:
            label, scores = classify(model, rep["photo_path"], classes)
            category = CLASS_TO_CATEGORY.get(label, "other")
            confidence = float(scores[label])
            base = float((cat_meta.get(category) or {}).get("base_severity") or 3)
            area = float(rep.get("affected_area_m2") or 40)
            score, band, breakdown, severity = priority(token, rep, base, area, base)
            dept = (cat_meta.get(category) or {}).get("department_slug")

            ai = dict(rep.get("ai") or {})
            ai.update({
                "engine": ENGINE,
                "model": "efficientnet_b0-torchscript",
                "model_version": MODEL_VERSION,
                "category": category,
                "confidence": round(confidence, 3),
                "vision_class": label,
                "vision_scores": {k: round(v, 3) for k, v in scores.items()},
                "is_civic_issue": label != "no_issue",
                "requires_review": confidence < MIN_CONFIDENCE or label == "no_issue",
                "previous_engine": ai.get("engine"),
                "previous_category": rep.get("category_slug"),
                "latency_ms": int((time.time() - t0) * 1000),
            })

            request("PATCH", "/rest/v1/reports", token=token,
                    prefer="return=minimal",
                    params={"id": f"eq.{rep['id']}"},
                    body={"category_slug": category,
                          "category_confidence": round(confidence, 3),
                          "department_slug": dept,
                          "severity": int(round(severity)),
                          "priority_score": score,
                          "priority_band": band,
                          "priority_breakdown": breakdown,
                          "ai": ai})
            # report_events insert is denied for this role (sequence grant), so the
            # audit trail is kept inside reports.ai: previous_engine/previous_category.
            print(f"  {rep['reference']}: {label} -> {category} "
                  f"({confidence:.3f}) priority {score} {band}")
            done += 1
        except Exception as e:
            failed += 1
            print(f"  {rep.get('reference')}: FAILED {e}")
    print(f"done={done} failed={failed} skipped={skipped} in {time.time() - t0:.1f}s")
    if failed and not done:
        sys.exit(1)


if __name__ == "__main__":
    main()
