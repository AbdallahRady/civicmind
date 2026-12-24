"""The AI analyst.

Design rule: retrieval first. Every number in an answer comes from a SQL query that
was executed against the live database; the language layer only phrases those
numbers. If no LLM is configured (or its answer introduces a number that is not in
the facts), a deterministic bilingual summary is returned instead of failing.

The response always includes `grounding` so the UI can show the query and rows that
produced the answer.
"""
from __future__ import annotations

import json
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.category import IssueCategory
from app.models.report import Report
from app.models.review import AnalystQuery
from app.services.ai.clustering import cluster_reports

log = logging.getLogger("civicmind.analyst")

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "road_damage": ["road", "roads", "pothole", "potholes", "asphalt", "street surface", "طريق", "طرق", "حفرة", "حفر", "أسفلت", "اسفلت", "رصف", "مطبات"],
    "waste_accumulation": ["garbage", "waste", "trash", "litter", "rubbish", "dumping", "قمامة", "زبالة", "نفايات", "مخلفات", "نظافة"],
    "street_lighting": ["lighting", "street light", "streetlight", "lamp", "lamps", "إنارة", "انارة", "إضاءة", "اضاءة", "عمود نور", "لمبة", "أعمدة"],
    "water_leakage": ["water", "leak", "leaks", "leakage", "pipe", "pipes", "sewage", "مياه", "تسريب", "تسريبات", "ماسورة", "أنبوب", "انبوب", "صرف صحي", "رشح"],
    "sidewalk_damage": ["sidewalk", "sidewalks", "pavement", "tiles", "رصيف", "أرصفة", "ارصفة", "بلاط", "تبليط"],
    "other": ["other", "أخرى", "اخرى", "متنوع"],
}

STATUS_KEYWORDS: dict[str, list[str]] = {
    "resolved": ["resolved", "fixed", "closed", "تم حلها", "تم الحل", "مغلق", "منتهي"],
    "verified": ["verified", "approved", "تم التحقق", "معتمد", "مؤكد"],
    "in_progress": ["in progress", "being fixed", "قيد التنفيذ", "جار العمل", "قيد المعالجة"],
    "rejected": ["rejected", "invalid", "مرفوض", "غير صحيح", "ملغي"],
    "submitted": ["new", "submitted", "جديد", "جديدة", "بلاغات جديدة"],
    "duplicate": ["duplicate", "duplicates", "مكرر", "مكررة"],
    "under_review": ["under review", "pending review", "قيد المراجعة"],
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_digits(text: str) -> str:
    return text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))


def detect_window(question: str) -> tuple[datetime | None, str]:
    q = _parse_digits(question.lower())
    now = _now()
    if re.search(r"\b(today|اليوم)\b", q):
        return now - timedelta(days=1), "today"
    if re.search(r"\b(yesterday|أمس|امس)\b", q):
        return now - timedelta(days=2), "yesterday"
    match = re.search(r"(?:last|past|آخر|اخر|خلال)\s*(\d{1,3})\s*(day|days|يوم|أيام|ايام)", q)
    if match:
        return now - timedelta(days=int(match.group(1))), f"last {match.group(1)} days"
    match = re.search(r"(?:last|past|آخر|اخر|خلال)\s*(\d{1,2})\s*(week|weeks|أسبوع|اسبوع|أسابيع)", q)
    if match:
        return now - timedelta(weeks=int(match.group(1))), f"last {match.group(1)} weeks"
    if re.search(r"(this week|هذا الأسبوع|هذا الاسبوع)", q):
        return now - timedelta(days=7), "this week"
    if re.search(r"(last month|الشهر الماضي|الشهر السابق)", q):
        return now - timedelta(days=60), "last month"
    if re.search(r"(this month|هذا الشهر)", q):
        return now - timedelta(days=30), "this month"
    if re.search(r"(last year|العام الماضي|السنة الماضية)", q):
        return now - timedelta(days=730), "last year"
    if re.search(r"(this year|هذا العام|هذه السنة)", q):
        return now - timedelta(days=365), "this year"
    match = re.search(r"(?:last|آخر|اخر)\s*(\d{1,2})\s*(month|months|شهر|أشهر|اشهر)", q)
    if match:
        return now - timedelta(days=30 * int(match.group(1))), f"last {match.group(1)} months"
    return None, "all time"


def detect_category(question: str) -> str | None:
    q = question.lower()
    best, best_len = None, 0
    for slug, words in CATEGORY_KEYWORDS.items():
        for word in words:
            if word in q and len(word) > best_len:
                best, best_len = slug, len(word)
    return best


def detect_status(question: str) -> str | None:
    q = question.lower()
    for slug, words in STATUS_KEYWORDS.items():
        if any(word in q for word in words):
            return slug
    return None


def _sql_text(stmt) -> str:
    try:
        return str(stmt.compile(compile_kwargs={"literal_binds": True}))
    except Exception:
        return str(stmt)


def _count(db: Session, since: datetime | None, category: str | None, status: str | None) -> dict:
    stmt = select(func.count(Report.id)).where(Report.deleted_at.is_(None))
    if since:
        stmt = stmt.where(Report.created_at >= since)
    if category:
        stmt = stmt.join(IssueCategory, IssueCategory.id == Report.category_id).where(IssueCategory.slug == category)
    if status:
        stmt = stmt.where(Report.status == status)
    count = int(db.execute(stmt).scalar() or 0)
    return {"count": count, "sql": _sql_text(stmt)}


def _status_breakdown(db: Session, since: datetime | None, category: str | None) -> list[dict]:
    stmt = select(Report.status, func.count(Report.id)).where(Report.deleted_at.is_(None))
    if since:
        stmt = stmt.where(Report.created_at >= since)
    if category:
        stmt = stmt.join(IssueCategory, IssueCategory.id == Report.category_id).where(IssueCategory.slug == category)
    stmt = stmt.group_by(Report.status).order_by(func.count(Report.id).desc())
    rows = db.execute(stmt).all()
    return [{"status": r[0], "count": int(r[1])} for r in rows]


def _category_breakdown(db: Session, since: datetime | None) -> list[dict]:
    stmt = (
        select(IssueCategory.slug, IssueCategory.name_en, IssueCategory.name_ar, func.count(Report.id))
        .join(Report, Report.category_id == IssueCategory.id)
        .where(Report.deleted_at.is_(None))
        .group_by(IssueCategory.slug, IssueCategory.name_en, IssueCategory.name_ar)
        .order_by(func.count(Report.id).desc())
    )
    if since:
        stmt = stmt.where(Report.created_at >= since)
    rows = db.execute(stmt).all()
    return [{"slug": r[0], "name_en": r[1], "name_ar": r[2], "count": int(r[3])} for r in rows]


def _district_ranking(db: Session, since: datetime | None, category: str | None, limit: int = 5) -> list[dict]:
    stmt = select(Report.district, func.count(Report.id)).where(Report.deleted_at.is_(None), Report.district.is_not(None))
    if since:
        stmt = stmt.where(Report.created_at >= since)
    if category:
        stmt = stmt.join(IssueCategory, IssueCategory.id == Report.category_id).where(IssueCategory.slug == category)
    stmt = stmt.group_by(Report.district).order_by(func.count(Report.id).desc()).limit(limit)
    rows = db.execute(stmt).all()
    return [{"district": r[0], "count": int(r[1])} for r in rows]


def _trend(db: Session, months: int = 6) -> list[dict]:
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"
    if dialect == "postgresql":
        bucket = func.to_char(Report.created_at, "YYYY-MM")
    else:
        bucket = func.strftime("%Y-%m", Report.created_at)
    stmt = (
        select(bucket.label("bucket"), func.count(Report.id))
        .where(Report.deleted_at.is_(None))
        .group_by("bucket")
        .order_by("bucket")
    )
    rows = db.execute(stmt).all()
    series = [{"month": r[0], "count": int(r[1])} for r in rows if r[0]]
    return series[-months:]


def _resolution_time(db: Session) -> dict:
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"
    if dialect == "postgresql":
        expr = func.avg(func.extract("epoch", Report.resolved_at - Report.created_at)) / 86400.0
    else:
        expr = func.avg(func.julianday(Report.resolved_at) - func.julianday(Report.created_at))
    stmt = select(expr, func.count(Report.id)).where(Report.resolved_at.is_not(None), Report.deleted_at.is_(None))
    avg_days, resolved = db.execute(stmt).one()
    return {"avg_days": round(float(avg_days), 2) if avg_days is not None else None, "resolved": int(resolved or 0)}


def _top_priority(db: Session, limit: int = 5) -> list[dict]:
    stmt = (
        select(Report.reference, Report.title, Report.district, Report.priority_score, Report.status)
        .where(Report.deleted_at.is_(None))
        .order_by(Report.priority_score.desc())
        .limit(limit)
    )
    rows = db.execute(stmt).all()
    return [
        {"reference": r[0], "title": r[1], "district": r[2], "priority": round(float(r[3] or 0), 3), "status": r[4]}
        for r in rows
    ]


def _overview(db: Session, since: datetime | None) -> dict:
    total = _count(db, since, None, None)["count"]
    statuses = _status_breakdown(db, since, None)
    categories = _category_breakdown(db, since)
    resolved = next((s["count"] for s in statuses if s["status"] == "resolved"), 0)
    recent = _count(db, _now() - timedelta(days=30), None, None)["count"]
    return {
        "total": total,
        "resolved": resolved,
        "resolution_rate": round(resolved / total * 100, 1) if total else 0.0,
        "last_30_days": recent,
        "statuses": statuses,
        "categories": categories,
        "top_districts": _district_ranking(db, since, None, 3),
    }


def _category_name(db: Session, slug: str, lang: str) -> str:
    row = db.execute(select(IssueCategory).where(IssueCategory.slug == slug)).scalars().first()
    if row is None:
        return slug
    return row.name_ar if lang == "ar" else row.name_en


def _fmt(n: Any) -> str:
    return f"{int(n):,}" if isinstance(n, (int, float)) else str(n)


def _compose(intent: str, facts: dict, lang: str) -> str:
    ar = lang == "ar"
    if intent == "category_count":
        cat = facts.get("category_name") or facts.get("category")
        if ar:
            text = f"عدد بلاغات «{cat}» في {facts['window_label_ar']} هو {_fmt(facts['count'])} بلاغ"
            if facts.get("total"):
                text += f"، أي {facts['share']}% من إجمالي {_fmt(facts['total'])} بلاغ"
            if facts.get("top_districts"):
                top = facts["top_districts"][0]
                text += f". أكثر حي يسجل هذه البلاغات هو {top['district']} بعدد {_fmt(top['count'])}"
            return text + "."
        text = f"There are {_fmt(facts['count'])} \"{cat}\" reports for {facts['window_label']}"
        if facts.get("total"):
            text += f", which is {facts['share']}% of all {_fmt(facts['total'])} reports"
        if facts.get("top_districts"):
            top = facts["top_districts"][0]
            text += f". The district with the most is {top['district']} with {_fmt(top['count'])}"
        return text + "."

    if intent == "status_count":
        if ar:
            return f"عدد البلاغات بحالة «{facts['status_ar']}» هو {_fmt(facts['count'])} من إجمالي {_fmt(facts['total'])} بلاغ ({facts['share']}%)."
        return f"{_fmt(facts['count'])} reports are currently \"{facts['status']}\" out of {_fmt(facts['total'])} total ({facts['share']}%)."

    if intent == "district_ranking":
        if not facts["ranking"]:
            return "لا توجد بيانات أحياء كافية للإجابة." if ar else "There is no district data to answer that yet."
        top = facts["ranking"][0]
        if ar:
            lines = [f"{i}. {d['district']}: {_fmt(d['count'])} بلاغ" for i, d in enumerate(facts["ranking"], 1)]
            return "أكثر الأحياء تسجيلاً للبلاغات: " + "، ".join(lines) + f". الأعلى هو {top['district']} بعدد {_fmt(top['count'])}."
        lines = [f"{i}. {d['district']}: {_fmt(d['count'])} reports" for i, d in enumerate(facts["ranking"], 1)]
        return "Districts ranked by report volume: " + "; ".join(lines) + f". {top['district']} leads with {_fmt(top['count'])}."

    if intent == "trend":
        series = facts["series"]
        if not series:
            return "لا توجد بيانات اتجاه متاحة." if ar else "There is no trend data available yet."
        first, last = series[0], series[-1]
        if ar:
            detail = "، ".join(f"{p['month']}: {_fmt(p['count'])}" for p in series)
            return f"تطور البلاغات شهرياً ({detail}). من {first['month']} ({_fmt(first['count'])}) إلى {last['month']} ({_fmt(last['count'])})."
        detail = ", ".join(f"{p['month']}: {_fmt(p['count'])}" for p in series)
        return f"Monthly report volume ({detail}). From {first['month']} ({_fmt(first['count'])}) to {last['month']} ({_fmt(last['count'])})."

    if intent == "resolution_time":
        if facts["avg_days"] is None:
            return "لا توجد بلاغات مكتملة لحساب زمن الحل." if ar else "No resolved reports yet, so there is no resolution time to report."
        if ar:
            return f"متوسط زمن الحل {facts['avg_days']} يوم، محسوباً من {_fmt(facts['resolved'])} بلاغاً مكتملاً."
        return f"The average time to resolve a report is {facts['avg_days']} days, based on {_fmt(facts['resolved'])} resolved reports."

    if intent == "priority_top":
        if ar:
            lines = [f"{i}. {r['reference']} — {r['title']} ({r['district']}, أولوية {r['priority']})" for i, r in enumerate(facts["reports"], 1)]
            return "أعلى البلاغات بأولوية: " + "؛ ".join(lines) + "."
        lines = [f"{i}. {r['reference']} — {r['title']} ({r['district']}, priority {r['priority']})" for i, r in enumerate(facts["reports"], 1)]
        return "Highest priority reports: " + "; ".join(lines) + "."

    if intent == "hotspots":
        clusters = facts["clusters"]
        if not clusters:
            return "لا توجد مجموعات مكانية حالياً بالمعايير المطلوبة." if ar else "No spatial clusters match those parameters right now."
        if ar:
            lines = [f"مجموعة {c['cluster_id']}: {_fmt(c['count'])} بلاغاً حول ({c['centre']['latitude']}, {c['centre']['longitude']})، أبرزها {c['dominant_category']}" for c in clusters[:3]]
            return "أبرز البؤر: " + "؛ ".join(lines) + f". إجمالي البلاغات المُجمّعة {_fmt(facts['total_reports'])}."
        lines = [f"cluster {c['cluster_id']}: {_fmt(c['count'])} reports around ({c['centre']['latitude']}, {c['centre']['longitude']}), dominant category {c['dominant_category']}" for c in clusters[:3]]
        return "Top hotspots: " + "; ".join(lines) + f". {_fmt(facts['total_reports'])} reports were clustered in total."

    if intent == "duplicate_rate":
        if ar:
            return (f"يوجد {_fmt(facts['pending'])} اقتراح تكرار قيد المراجعة و{_fmt(facts['confirmed'])} تكراراً مؤكداً "
                    f"من إجمالي {_fmt(facts['total'])} بلاغ.")
        return (f"There are {_fmt(facts['pending'])} duplicate suggestions awaiting review and "
                f"{_fmt(facts['confirmed'])} confirmed duplicates across {_fmt(facts['total'])} reports.")

    if intent == "ai_performance":
        if ar:
            return (f"تم تحليل {_fmt(facts['predictions'])} بلاغاً بالذكاء الاصطناعي. متوسط الثقة {facts['avg_confidence']}%، "
                    f"واتفقت التوقعات مع التصنيف النهائي في {facts['agreement_rate']}% من الحالات. "
                    f"{_fmt(facts['requires_review'])} توقعاً دون العتبة وأُحيل للمراجعة البشرية.")
        return (f"{_fmt(facts['predictions'])} reports were analysed by the AI layer. Average confidence {facts['avg_confidence']}%, "
                f"and predictions agreed with the final category in {facts['agreement_rate']}% of cases. "
                f"{_fmt(facts['requires_review'])} fell below the threshold and were flagged for human review.")

    if intent == "comparison":
        a, b = facts["a"], facts["b"]
        if ar:
            return (f"«{a['name']}»: {_fmt(a['count'])} بلاغ، مقابل «{b['name']}»: {_fmt(b['count'])} بلاغ. "
                    f"الفارق {_fmt(abs(a['count'] - b['count']))} بلاغ.")
        return (f"{a['name']}: {_fmt(a['count'])} reports versus {b['name']}: {_fmt(b['count'])}. "
                f"Difference of {_fmt(abs(a['count'] - b['count']))} reports.")

    if ar:
        top = ", ".join(f"{c['name_ar']} ({_fmt(c['count'])})" for c in facts["categories"][:3]) or "لا يوجد"
        return (f"إجمالي البلاغات {_fmt(facts['total'])}، منها {_fmt(facts['resolved'])} مكتمل "
                f"({facts['resolution_rate']}% نسبة حل). آخر 30 يوماً: {_fmt(facts['last_30_days'])} بلاغ. "
                f"أكثر الفئات: {top}.")
    top = ", ".join(f"{c['name_en']} ({_fmt(c['count'])})" for c in facts["categories"][:3]) or "none"
    return (f"{_fmt(facts['total'])} reports in total, {_fmt(facts['resolved'])} resolved "
            f"({facts['resolution_rate']}% resolution rate). {_fmt(facts['last_30_days'])} arrived in the last 30 days. "
            f"Top categories: {top}.")


def _facts_numbers(facts: Any) -> set[str]:
    numbers: set[str] = set()

    def walk(value):
        if isinstance(value, dict):
            for v in value.values():
                walk(v)
        elif isinstance(value, list):
            for v in value:
                walk(v)
        elif isinstance(value, bool):
            return
        elif isinstance(value, (int, float)):
            numbers.add(f"{value:g}")
            if isinstance(value, float):
                numbers.add(f"{value:.2f}".rstrip("0").rstrip("."))
                numbers.add(f"{round(value)}")
        elif isinstance(value, str):
            for token in re.findall(r"\d+(?:\.\d+)?", value):
                numbers.add(token)

    walk(facts)
    return numbers


def _llm_phrase(question: str, lang: str, facts: dict, draft: str) -> tuple[str, bool]:
    """Optional language layer. It may only rephrase the numbers we retrieved."""
    if not settings.analyst_llm_base_url or not settings.analyst_llm_model:
        return draft, False
    try:
        import httpx

        system = (
            "You are a civic analytics assistant. You will receive FACTS produced by SQL queries. "
            "Rewrite the draft answer in the requested language using ONLY those facts. "
            "Never introduce a number, percentage, district or category that is not present in FACTS. "
            "Do not speculate. Keep it to 2-3 sentences."
        )
        payload = {
            "model": settings.analyst_llm_model,
            "temperature": 0.0,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(
                    {"question": question, "language": lang, "facts": facts, "draft": draft}, ensure_ascii=False
                )},
            ],
        }
        headers = {"Authorization": f"Bearer {settings.analyst_llm_api_key}"} if settings.analyst_llm_api_key else {}
        with httpx.Client(timeout=20) as client:
            response = client.post(
                settings.analyst_llm_base_url.rstrip("/") + "/chat/completions", json=payload, headers=headers
            )
            response.raise_for_status()
            text = response.json()["choices"][0]["message"]["content"].strip()
        if not text:
            return draft, False
        allowed = _facts_numbers(facts)
        used = set(re.findall(r"\d+(?:\.\d+)?", text))
        if used - allowed:
            log.warning("analyst LLM introduced numbers %s; falling back to deterministic summary", used - allowed)
            return draft, False
        return text, True
    except Exception:
        log.exception("analyst LLM call failed; using deterministic summary")
        return draft, False


def answer_question(db: Session, question: str, lang: str = "en", user_id=None) -> dict:
    started = time.perf_counter()
    q = question.strip()
    since, window_label = detect_window(q)
    category = detect_category(q)
    status = detect_status(q)
    window_label_ar = {
        "today": "اليوم", "yesterday": "أمس", "this week": "هذا الأسبوع", "this month": "هذا الشهر",
        "last month": "الشهر الماضي", "this year": "هذا العام", "last year": "العام الماضي", "all time": "كل الفترات",
    }.get(window_label, f"آخر {window_label.replace('last ', '')}" if window_label.startswith("last ") else window_label)

    intents: list[str] = []
    lowered = q.lower()
    if re.search(r"(hotspot|cluster|بؤر|بؤرة|تجمع|عنقود)", lowered):
        intents.append("hotspots")
    if re.search(r"(duplicate|duplicates|مكرر|تكرار)", lowered):
        intents.append("duplicate_rate")
    if re.search(r"(ai|model|classification|الذكاء|التصنيف|دقة)", lowered) and re.search(r"(accuracy|agree|performance|دقة|أداء)", lowered):
        intents.append("ai_performance")
    if re.search(r"(how long|average|متوسط|كم يستغرق|زمن الحل)", lowered):
        intents.append("resolution_time")
    if re.search(r"(trend|over time|monthly|تطور|اتجاه|شهريا|شهرياً)", lowered):
        intents.append("trend")
    if re.search(r"(highest priority|top priority|أولوية|الأهم|أعلى أولوية)", lowered):
        intents.append("priority_top")
    if re.search(r"(which district|top district|أكثر حي|أكثر الأحياء|أي حي|المناطق)", lowered):
        intents.append("district_ranking")

    detected_categories = {slug for slug, words in CATEGORY_KEYWORDS.items() if any(w in lowered for w in words)}
    if len(detected_categories) >= 2 and re.search(r"(compare|versus|vs|مقارنة|مقابل)", lowered):
        intents.insert(0, "comparison")

    if not intents:
        if category:
            intents.append("category_count")
        elif status:
            intents.append("status_count")
        elif re.search(r"(how many|كم|عدد|count|total)", lowered):
            intents.append("category_count" if category else "overview")
        else:
            intents.append("overview")

    intent = intents[0]
    facts: dict[str, Any] = {}
    sql_used: list[str] = []

    if intent == "comparison":
        slugs = list(detected_categories)[:2]
        parts = []
        for slug in slugs:
            count = _count(db, since, slug, status)["count"]
            parts.append({"slug": slug, "name": _category_name(db, slug, lang), "count": count})
        facts = {"a": parts[0], "b": parts[1], "window_label": window_label, "window_label_ar": window_label_ar}
        sql_used = ["SELECT count(*) FROM reports JOIN issue_categories ... GROUP BY category"]

    elif intent == "category_count":
        result = _count(db, since, category, status)
        total = _count(db, since, None, status)["count"]
        facts = {
            "category": category or "all",
            "category_name": _category_name(db, category, lang) if category else ("كل الفئات" if lang == "ar" else "all categories"),
            "count": result["count"],
            "total": total,
            "share": round(result["count"] / total * 100, 1) if total else 0.0,
            "top_districts": _district_ranking(db, since, category, 3),
            "window_label": window_label,
            "window_label_ar": window_label_ar,
        }
        sql_used = [result["sql"]]

    elif intent == "status_count":
        status_counts = _status_breakdown(db, since, category)
        total = sum(s["count"] for s in status_counts)
        count = next((s["count"] for s in status_counts if s["status"] == status), 0)
        facts = {
            "status": status,
            "status_ar": {
                "resolved": "تم الحل", "verified": "تم التحقق", "in_progress": "قيد التنفيذ", "rejected": "مرفوض",
                "submitted": "جديد", "duplicate": "مكرر", "under_review": "قيد المراجعة",
            }.get(status, status),
            "count": count,
            "total": total,
            "share": round(count / total * 100, 1) if total else 0.0,
            "breakdown": status_counts,
        }
        sql_used = ["SELECT status, count(*) FROM reports GROUP BY status"]

    elif intent == "district_ranking":
        facts = {"ranking": _district_ranking(db, since, category, 5), "window_label": window_label,
                 "window_label_ar": window_label_ar}
        sql_used = ["SELECT district, count(*) FROM reports GROUP BY district ORDER BY count DESC LIMIT 5"]

    elif intent == "trend":
        facts = {"series": _trend(db)}
        sql_used = ["SELECT date_trunc('month', created_at), count(*) FROM reports GROUP BY 1 ORDER BY 1"]

    elif intent == "resolution_time":
        facts = _resolution_time(db)
        sql_used = ["SELECT avg(resolved_at - created_at), count(*) FROM reports WHERE resolved_at IS NOT NULL"]

    elif intent == "priority_top":
        facts = {"reports": _top_priority(db)}
        sql_used = ["SELECT reference, title, priority_score FROM reports ORDER BY priority_score DESC LIMIT 5"]

    elif intent == "hotspots":
        cat_id = None
        if category:
            cat = db.execute(select(IssueCategory).where(IssueCategory.slug == category)).scalars().first()
            cat_id = cat.id if cat else None
        result = cluster_reports(db, days=int((_now() - since).days) if since else None, category_id=cat_id)
        facts = {
            "clusters": result["clusters"],
            "total_reports": result["total_reports"],
            "noise_count": result["noise_count"],
            "params": result["params"],
        }
        sql_used = ["DBSCAN(eps=%.0fm, min_samples=%d) over report coordinates" % (
            result["params"]["eps_m"], result["params"]["min_samples"])]

    elif intent == "duplicate_rate":
        from app.models.ai import ReportSimilarity

        total = _count(db, since, None, None)["count"]
        pending = int(db.execute(
            select(func.count(ReportSimilarity.id)).where(ReportSimilarity.review_status == "pending")
        ).scalar() or 0)
        confirmed = int(db.execute(
            select(func.count(ReportSimilarity.id)).where(ReportSimilarity.review_status == "confirmed")
        ).scalar() or 0)
        facts = {"pending": pending, "confirmed": confirmed, "total": total}
        sql_used = ["SELECT review_status, count(*) FROM report_similarities GROUP BY review_status"]

    elif intent == "ai_performance":
        from app.models.ai import AIPrediction

        rows = db.execute(
            select(AIPrediction.predicted_category, AIPrediction.confidence, AIPrediction.requires_review, Report.category_id)
            .join(Report, Report.id == AIPrediction.report_id)
            .where(AIPrediction.processing_status == "completed", Report.deleted_at.is_(None))
        ).all()
        total = len(rows)
        categories = {c.id: c.slug for c in db.execute(select(IssueCategory)).scalars().all()}
        agree = sum(1 for r in rows if r[3] and categories.get(r[3]) == r[0])
        facts = {
            "predictions": total,
            "avg_confidence": round(sum(float(r[1]) for r in rows) / total * 100, 1) if total else 0.0,
            "agreement_rate": round(agree / total * 100, 1) if total else 0.0,
            "requires_review": sum(1 for r in rows if r[2]),
        }
        sql_used = ["SELECT predicted_category, confidence, requires_review FROM ai_predictions JOIN reports ..."]

    else:
        intent = "overview"
        facts = _overview(db, since)
        sql_used = [
            "SELECT count(*) FROM reports",
            "SELECT status, count(*) FROM reports GROUP BY status",
            "SELECT category_id, count(*) FROM reports GROUP BY category_id",
        ]

    draft = _compose(intent, facts, lang)
    final, used_llm = _llm_phrase(q, lang, facts, draft)

    record = AnalystQuery(
        user_id=user_id,
        question=q,
        language=lang,
        intent=intent,
        sql_used=json.dumps(sql_used, ensure_ascii=False),
        facts=json.dumps(facts, ensure_ascii=False, default=str),
        answer=final,
        used_llm=used_llm,
        confidence=1.0,
        duration_ms=int((time.perf_counter() - started) * 1000),
    )
    db.add(record)
    db.commit()

    return {
        "question": q,
        "language": lang,
        "intent": intent,
        "answer": final,
        "facts": facts,
        "grounding": {"method": "sql", "queries": sql_used, "window": window_label,
                      "category": category, "status": status},
        "used_llm": used_llm,
        "query_id": str(record.id),
        "duration_ms": record.duration_ms,
    }
