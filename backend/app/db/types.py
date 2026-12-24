"""Dialect-aware column types.

`Geography` and `Geometry` render as PostGIS types on PostgreSQL and fall back to
WKT text on SQLite, so the exact same models, migrations and API code run against
both a full PostGIS deployment and a laptop demo without Docker.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import Text, TypeDecorator


def _wkt_point(lon: float, lat: float) -> str:
    return f"POINT({lon} {lat})"


class Geography(TypeDecorator):
    """POINT, SRID 4326. Python side: (lat, lon) tuple."""

    impl = Text
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            from geoalchemy2 import Geography as PGGeography

            return dialect.type_descriptor(PGGeography(geometry_type="POINT", srid=4326))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value: Any, dialect):
        if value is None:
            return None
        lat, lon = value
        if dialect.name == "postgresql":
            return f"SRID=4326;{_wkt_point(lon, lat)}"
        return _wkt_point(lon, lat)

    def process_result_value(self, value: Any, dialect):
        if value is None:
            return None
        if hasattr(value, "desc"):
            from geoalchemy2.shape import to_shape

            point = to_shape(value)
            return (point.y, point.x)
        text = str(value)
        if text.startswith("POINT"):
            lon, lat = text.replace("POINT", "").strip(" ()").split()
            return (float(lat), float(lon))
        return None


class Geometry(TypeDecorator):
    """POLYGON, SRID 4326. Python side: GeoJSON dict."""

    impl = Text
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            from geoalchemy2 import Geometry as PGGeometry

            return dialect.type_descriptor(PGGeometry(geometry_type="POLYGON", srid=4326))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value: Any, dialect):
        if value is None:
            return None
        if isinstance(value, str):
            return value
        coords = value["coordinates"][0]
        ring = ", ".join(f"{lon} {lat}" for lon, lat in coords)
        wkt = f"POLYGON(({ring}))"
        if dialect.name == "postgresql":
            return f"SRID=4326;{wkt}"
        return wkt

    def process_result_value(self, value: Any, dialect):
        if value is None:
            return None
        if hasattr(value, "desc"):
            from geoalchemy2.shape import to_shape

            return to_shape(value).__geo_interface__
        return value
