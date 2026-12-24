"""Initial CivicMind schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-24

The schema is materialised from the SQLAlchemy metadata so that the PostGIS types
(`geography(Point,4326)`, `geometry(Polygon,4326)`) and the SQLite fallbacks are
rendered exactly as the models define them. PostGIS is enabled first, and the
spatial indexes are created with the GiST access method on PostgreSQL only.
"""
from __future__ import annotations

from alembic import op

from app.db.base import Base
from app import models  # noqa: F401

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name

    if dialect == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    Base.metadata.create_all(bind=bind)

    if dialect == "postgresql":
        op.execute("CREATE INDEX IF NOT EXISTS ix_reports_location_gist ON reports USING GIST (location)")
        op.execute("CREATE INDEX IF NOT EXISTS ix_cities_boundary_gist ON cities USING GIST (boundary)")
        op.execute("CREATE INDEX IF NOT EXISTS ix_reports_created_at ON reports (created_at)")
        op.execute("CREATE INDEX IF NOT EXISTS ix_reports_title_trgm ON reports USING GIN (title gin_trgm_ops)")


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
