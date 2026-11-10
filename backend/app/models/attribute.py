"""Atributos técnicos tipados de DATA_MOTOR."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.database.types import UTCDateTime
from app.models.enums import (
    ATTRIBUTE_CATEGORY_VALUES,
    ATTRIBUTE_DATA_TYPE_VALUES,
    ATTRIBUTE_SOURCE_VALUES,
    ATTRIBUTE_VERIFICATION_VALUES,
)


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_uuid() -> str:
    return str(uuid.uuid4())


def _in_values(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN (" + ", ".join(f"'{value}'" for value in values) + ")"


ONE_VALUE_CHECK = (
    "(CASE WHEN value_decimal IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_integer IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_text IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_boolean IS NULL THEN 0 ELSE 1 END"
    " + CASE WHEN value_date IS NULL THEN 0 ELSE 1 END) = 1"
)


class AttributeDefinition(Base):
    __tablename__ = "attribute_definitions"
    __table_args__ = (
        UniqueConstraint("key", name="uq_attribute_definitions_key"),
        CheckConstraint(_in_values("category", ATTRIBUTE_CATEGORY_VALUES), name="category"),
        CheckConstraint(_in_values("data_type", ATTRIBUTE_DATA_TYPE_VALUES), name="data_type"),
        Index("ix_attribute_definitions_category_order", "category", "sort_order"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    key: Mapped[str] = mapped_column(String(80), nullable=False)
    label: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(20), nullable=False)
    data_type: Mapped[str] = mapped_column(String(20), nullable=False)
    unit: Mapped[str | None] = mapped_column(String(30), nullable=True)
    allowed_values: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    min_value: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    max_value: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    equipment_families: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False, default="demo-local")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)


class AssetAttributeValue(Base):
    __tablename__ = "asset_attribute_values"
    __table_args__ = (
        UniqueConstraint("asset_id", "definition_id", name="uq_asset_attribute_values_asset_def"),
        CheckConstraint(ONE_VALUE_CHECK, name="one_value"),
        CheckConstraint(_in_values("source_type", ATTRIBUTE_SOURCE_VALUES), name="source_type"),
        CheckConstraint(
            _in_values("verification_status", ATTRIBUTE_VERIFICATION_VALUES),
            name="verification_status",
        ),
        CheckConstraint("row_version > 0", name="row_version_positive"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    asset_id: Mapped[str] = mapped_column(
        ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    definition_id: Mapped[str] = mapped_column(
        ForeignKey("attribute_definitions.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    value_decimal: Mapped[Decimal | None] = mapped_column(Numeric(18, 6), nullable=True)
    value_integer: Mapped[int | None] = mapped_column(Integer, nullable=True)
    value_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    value_boolean: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    value_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    original_value: Mapped[str | None] = mapped_column(String(255), nullable=True)
    original_unit: Mapped[str | None] = mapped_column(String(30), nullable=True)
    source_type: Mapped[str] = mapped_column(String(30), nullable=False)
    source_reference: Mapped[str] = mapped_column(Text, nullable=False)
    source_document_id: Mapped[str | None] = mapped_column(
        ForeignKey("documents.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )
    recorded_by: Mapped[str] = mapped_column(String(120), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
    verified_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    definition = relationship("AttributeDefinition", lazy="joined")
    source_document = relationship("Document", lazy="joined")


class AssetAttributeHistory(Base):
    __tablename__ = "asset_attribute_history"
    __table_args__ = (
        Index("ix_asset_attribute_history_value_time", "value_id", "occurred_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    value_id: Mapped[str] = mapped_column(
        ForeignKey("asset_attribute_values.id", ondelete="RESTRICT"), nullable=False
    )
    asset_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    definition_id: Mapped[str] = mapped_column(String(36), nullable=False)
    action: Mapped[str] = mapped_column(String(30), nullable=False)
    before: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    after: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utc_now)
