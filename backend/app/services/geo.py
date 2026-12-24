"""Small geodesy helpers shared by duplicate detection, clustering and the API."""
from __future__ import annotations

import hashlib
import math

EARTH_RADIUS_M = 6_371_008.8


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = p2 - p1
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(a)))


def bbox_for_radius(lat: float, lon: float, radius_m: float) -> tuple[float, float, float, float]:
    """(min_lat, max_lat, min_lon, max_lon) for a radius in metres."""
    dlat = radius_m / 111_320.0
    dlon = radius_m / (111_320.0 * max(0.15, math.cos(math.radians(lat))))
    return lat - dlat, lat + dlat, lon - dlon, lon + dlon


def fuzz_location(lat: float, lon: float, radius_m: float, seed: str) -> tuple[float, float]:
    """Deterministically offset a coordinate by up to `radius_m` (privacy for public views)."""
    if radius_m <= 0:
        return lat, lon
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    angle = int.from_bytes(digest[:4], "big") / 2**32 * 2 * math.pi
    distance = (0.35 + 0.65 * int.from_bytes(digest[4:8], "big") / 2**32) * radius_m
    dlat = (distance * math.cos(angle)) / 111_320.0
    dlon = (distance * math.sin(angle)) / (111_320.0 * max(0.15, math.cos(math.radians(lat))))
    return round(lat + dlat, 5), round(lon + dlon, 5)


def point_in_polygon(lat: float, lon: float, polygon: dict | None) -> bool:
    if not polygon:
        return False
    ring = polygon.get("coordinates", [[]])[0]
    inside = False
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i][0], ring[i][1]
        x2, y2 = ring[(i + 1) % n][0], ring[(i + 1) % n][1]
        if (y1 > lat) != (y2 > lat):
            x_intersect = (x2 - x1) * (lat - y1) / (y2 - y1 + 1e-12) + x1
            if lon < x_intersect:
                inside = not inside
    return inside


def nearest_area(lat: float, lon: float, areas: list[dict]) -> str | None:
    """Name of the nearest area centroid (used for district attribution)."""
    best, best_d = None, float("inf")
    for area in areas:
        d = haversine_m(lat, lon, area["lat"], area["lon"])
        if d < best_d:
            best, best_d = area["name_en"], d
    return best
