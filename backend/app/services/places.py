"""Pilot city definition: Minya, Egypt.

Districts are the real markaz/neighbourhoods of Minya city and its surroundings.
Centroids are used for district attribution and for the region analytics view.
"""
from __future__ import annotations

PILOT_CITY = {
    "name_ar": "المنيا",
    "name_en": "Minya",
    "country": "Egypt",
    "center_lat": 28.0997,
    "center_lon": 30.7525,
    "default_zoom": 12,
    "timezone": "Africa/Cairo",
    # Simplified boundary polygon around Minya city (lon, lat order).
    "boundary": {
        "type": "Polygon",
        "coordinates": [[
            [30.690, 28.060], [30.815, 28.060], [30.835, 28.115],
            [30.805, 28.165], [30.700, 28.165], [30.675, 28.110], [30.690, 28.060],
        ]],
    },
}

AREAS = [
    {"name_en": "Minya City Center", "name_ar": "وسط المدينة", "lat": 28.0997, "lon": 30.7525},
    {"name_en": "Shalaby", "name_ar": "شلبي", "lat": 28.1080, "lon": 30.7420},
    {"name_en": "Al-Hussainiya", "name_ar": "الحسينية", "lat": 28.0930, "lon": 30.7610},
    {"name_en": "New Minya", "name_ar": "المنيا الجديدة", "lat": 28.0870, "lon": 30.8030},
    {"name_en": "Bani Mazar", "name_ar": "بني مزار", "lat": 28.5030, "lon": 30.8030},
    {"name_en": "Matay", "name_ar": "مطاي", "lat": 28.4190, "lon": 30.7790},
    {"name_en": "Samalut", "name_ar": "سمالوط", "lat": 28.3100, "lon": 30.7120},
    {"name_en": "Abu Qirqas", "name_ar": "أبو قرقاص", "lat": 27.9310, "lon": 30.8380},
    {"name_en": "Mallawi", "name_ar": "ملوي", "lat": 27.7310, "lon": 30.8400},
    {"name_en": "Nile Corniche", "name_ar": "كورنيش النيل", "lat": 28.1060, "lon": 30.7345},
]

DISTRICT_NAMES_EN = [a["name_en"] for a in AREAS]
