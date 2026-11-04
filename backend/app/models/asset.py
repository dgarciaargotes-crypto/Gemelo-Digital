"""Modelo de activo (motor) y entidades de identidad asociadas."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.enums import (
    ALIAS_STATUS_VALUES,
    ASSET_STATUS_VALUES,
    VERIFICATION_STATUS_VALUES,
)


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Asset(Base):
    __tablename__ = "assets"
    __table_args__ = (
        CheckConstraint(
            "status IS NULL OR status IN ("
            + ", ".join(f"'{value}'" for value in ASSET_STATUS_VALUES)
            + ")",
            name="status",
        ),
        CheckConstraint(
            "verification_status IN ("
            + ", ".join(f"'{value}'" for value in VERIFICATION_STATUS_VALUES)
            + ")",
            name="verification_status",
        ),
        CheckConstraint(
            "manufacturing_year IS NULL OR manufacturing_year >= 1900",
            name="manufacturing_year",
        ),
        CheckConstraint(
            "rated_power_kw IS NULL OR rated_power_kw > 0",
            name="rated_power_kw_positive",
        ),
        CheckConstraint(
            "rated_voltage_v IS NULL OR rated_voltage_v > 0",
            name="rated_voltage_v_positive",
        ),
        CheckConstraint(
            "rated_current_a IS NULL OR rated_current_a > 0",
            name="rated_current_a_positive",
        ),
        CheckConstraint(
            "frequency_hz IS NULL OR frequency_hz > 0",
            name="frequency_hz_positive",
        ),
        CheckConstraint(
            "rated_speed_rpm IS NULL OR rated_speed_rpm > 0",
            name="rated_speed_rpm_positive",
        ),
        CheckConstraint(
            "power_factor IS NULL OR (power_factor > 0 AND power_factor <= 1)",
            name="power_factor_range",
        ),
        CheckConstraint("row_version > 0", name="row_version_positive"),
        Index(
            "uq_assets_active_plant_tag_key",
            "plant_tag_key",
            unique=True,
            sqlite_where=text("retired_at IS NULL"),
            postgresql_where=text("retired_at IS NULL"),
        ),
        Index("ix_assets_unit_status", "unit_id", "status"),
        Index("ix_assets_updated_at", "updated_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    unit_id: Mapped[int] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    equipment_family: Mapped[str | None] = mapped_column(String(160), nullable=True)
    plant_tag: Mapped[str | None] = mapped_column(String(120), nullable=True)
    plant_tag_key: Mapped[str | None] = mapped_column(String(120), nullable=True)
    import_key: Mapped[str | None] = mapped_column(String(120), nullable=True, unique=True)
    manufacturer: Mapped[str | None] = mapped_column(String(160), nullable=True)
    model: Mapped[str | None] = mapped_column(String(160), nullable=True)
    serial_number: Mapped[str | None] = mapped_column(String(160), nullable=True)
    manufacturing_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    rated_power_kw: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    rated_voltage_v: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    rated_current_a: Mapped[Decimal | None] = mapped_column(Numeric(12, 3), nullable=True)
    frequency_hz: Mapped[Decimal | None] = mapped_column(Numeric(8, 3), nullable=True)
    rated_speed_rpm: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    power_factor: Mapped[Decimal | None] = mapped_column(Numeric(5, 3), nullable=True)

    status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )
    retired_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    retirement_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    search_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    unit = relationship("Unit", lazy="joined")
    aliases = relationship(
        "AssetAlias",
        back_populates="asset",
        cascade="save-update, merge",
        order_by="AssetAlias.created_at",
    )


class AssetAlias(Base):
    __tablename__ = "asset_aliases"
    __table_args__ = (
        UniqueConstraint("asset_id", "normalized_value", name="uq_asset_alias_asset_value"),
        CheckConstraint(
            "status IN (" + ", ".join(f"'{value}'" for value in ALIAS_STATUS_VALUES) + ")",
            name="status",
        ),
        Index("ix_asset_aliases_normalized_value", "normalized_value"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    asset_id: Mapped[str] = mapped_column(
        ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    value: Mapped[str] = mapped_column(String(160), nullable=False)
    normalized_value: Mapped[str] = mapped_column(String(160), nullable=False)
    alias_type: Mapped[str] = mapped_column(String(40), nullable=False, default="historical")
    source: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    verified_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    asset = relationship("Asset", back_populates="aliases")


class AssetReplacement(Base):
    __tablename__ = "asset_replacements"
    __table_args__ = (
        UniqueConstraint("predecessor_asset_id", name="uq_asset_replacement_predecessor"),
        UniqueConstraint("successor_asset_id", name="uq_asset_replacement_successor"),
        CheckConstraint(
            "predecessor_asset_id <> successor_asset_id",
            name="different_assets",
        ),
        Index("ix_asset_replacements_successor", "successor_asset_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    predecessor_asset_id: Mapped[str] = mapped_column(
        ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False
    )
    successor_asset_id: Mapped[str] = mapped_column(
        ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False
    )
    replaced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False, default="demo-local")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    predecessor = relationship("Asset", foreign_keys=[predecessor_asset_id], lazy="joined")
    successor = relationship("Asset", foreign_keys=[successor_asset_id], lazy="joined")
