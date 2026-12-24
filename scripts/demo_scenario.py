"""End-to-end demonstration scenario against a running CivicMind stack.

Usage: python3 scripts/demo_scenario.py [--base http://127.0.0.1:8000/api/v1]
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
PHOTO = ROOT / "backend" / "seed_assets" / "raw" / "road_damage_2.jpg"
OUT = ROOT / "docs" / "demo-run.json"

CITIZEN = ("citizen@civicmind.gov.eg", "Citizen123!")
REVIEWER = ("hazem.elsayed@civicmind.gov.eg", "Reviewer123!")
ADMIN = ("admin@civicmind.gov.eg", "Admin123!")


def login(client: httpx.Client, email: str, password: str) -> dict:
    response = client.post("/auth/login", json={"email": email, "password": password})
    response.raise_for_status()
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000/api/v1")
    args = parser.parse_args()

    transcript: dict = {"steps": []}
    with httpx.Client(base_url=args.base, timeout=120) as client:
        health = client.get("/health").json()
        transcript["health"] = health
        print("1. API health:", health)

        citizen = login(client, *CITIZEN)
        reviewer = login(client, *REVIEWER)
        admin = login(client, *ADMIN)
        print("2. Logged in as citizen, reviewer and administrator")

        categories = {c["slug"]: c for c in client.get("/categories").json()["items"]}
        payload = {
            "title": "حفرة عميقة في شارع الجمهورية أمام المخبز",
            "description": "حفرة عميقة في منتصف الشارع أمام المخبز تعيق حركة السيارات وتسبب أضراراً للمركبات، وتتجمع فيها المياه بعد المطر.",
            "category_id": categories["road_damage"]["id"],
            "latitude": 28.1006,
            "longitude": 30.7531,
            "severity": 4,
            "affected_area_m2": 130,
            "language": "ar",
        }
        created = client.post("/reports", json=payload, headers=citizen).json()
        report_id = created["id"]
        print(f"3. Citizen submitted report {created['reference']} (priority {created['priority_score']})")

        with PHOTO.open("rb") as handle:
            upload = client.post(
                f"/reports/{report_id}/images",
                files={"file": ("pothole.jpg", handle, "image/jpeg")},
                headers=citizen,
            ).json()
        job_id = upload["ai_job_id"]
        print(f"4. Photo uploaded ({upload['width']}x{upload['height']}), AI job {job_id[:8]} queued")

        job = {}
        for _ in range(90):
            job = client.get(f"/ai/jobs/{job_id}", headers=citizen).json()
            if job["status"] in {"succeeded", "failed"}:
                break
            time.sleep(1)
        print(f"5. AI job {job['status']} in {job.get('duration_ms')} ms:", job.get("result"))

        detail = client.get(f"/reports/{report_id}", headers=reviewer).json()
        prediction = detail["ai_prediction"]
        duplicates = detail["duplicates"]
        print(
            f"6. Classification: {prediction['predicted_category']} "
            f"({prediction['confidence']:.1%}, model {prediction['model_name']}, needs review={prediction['requires_review']})"
        )
        print(f"   Duplicate candidates: {len(duplicates)}")
        for candidate in duplicates[:3]:
            print(f"   - {candidate['reference']} {candidate['similarity_score']:.2f} "
                  f"({candidate['distance_m']} m, {candidate['time_gap_days']} d) {candidate['title'][:50]}")

        clusters = client.get("/analytics/clusters", headers=admin, params={"days": 120}).json()
        containing = [
            c for c in clusters["clusters"] if str(report_id) in c["report_ids"]
        ]
        print(f"7. DBSCAN clusters: {len(clusters['clusters'])}, "
              f"new report landed in cluster {containing[0]['cluster_id'] if containing else 'none'} "
              f"(count {containing[0]['count'] if containing else 0})")

        review = client.post(
            f"/admin/reports/{report_id}/review",
            headers=reviewer,
            json={"action": "verify", "notes": "تم التحقق ميدانياً من الحفرة وتأكيد التصنيف."},
        ).json()
        print(f"8. Reviewer decision: {review['status']} (action {review['action']})")

        status_change = client.patch(
            f"/admin/reports/{report_id}/status",
            headers=reviewer,
            json={"status": "in_progress", "notes": "تم إحالة البلاغ لورشة الطرق."},
        ).json()
        print(f"9. Status moved to {status_change['status']}")

        answers = {}
        for question, language in [
            ("How many road damage reports this month?", "en"),
            ("ما أكثر الأحياء تسجيلاً للبلاغات؟", "ar"),
            ("What are the hotspots?", "en"),
        ]:
            answer = client.post("/analytics/ask", headers=admin, json={"question": question, "language": language}).json()
            answers[question] = answer
            print(f"10. Analyst [{answer['intent']}] {answer['answer']}")

        overview = client.get("/analytics/overview", headers=admin).json()
        print(f"11. Overview: {overview['total_reports']} reports, {overview['resolution_rate']}% resolved, "
              f"{overview['active_clusters']} clusters")

        transcript["steps"] = [
            {"step": "submit", "report": {"id": report_id, "reference": created["reference"]}},
            {"step": "upload", "image": upload},
            {"step": "ai_job", "job": job},
            {"step": "prediction", "prediction": prediction},
            {"step": "duplicates", "candidates": duplicates},
            {"step": "clusters", "count": len(clusters["clusters"]), "containing": containing},
            {"step": "review", "result": review},
            {"step": "status", "result": status_change},
            {"step": "analyst", "answers": answers},
            {"step": "overview", "overview": overview},
        ]
        transcript["report_id"] = report_id

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(transcript, indent=2, ensure_ascii=False))
    print(f"\nTranscript written to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
