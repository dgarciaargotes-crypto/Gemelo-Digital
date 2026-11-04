"""Enumeraciones persistidas del módulo de activos."""

from __future__ import annotations

from enum import StrEnum


class AssetStatus(StrEnum):
    IN_SERVICE = "in_service"
    OUT_OF_SERVICE = "out_of_service"
    MAINTENANCE = "maintenance"
    RESERVE = "reserve"
    RETIRED = "retired"


class VerificationStatus(StrEnum):
    PENDING = "pending"
    PARTIAL = "partial"
    VERIFIED = "verified"
    REJECTED = "rejected"


class AliasStatus(StrEnum):
    PENDING = "pending"
    VERIFIED = "verified"
    REJECTED = "rejected"


class ImportBatchStatus(StrEnum):
    PREVIEW_READY = "preview_ready"
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    FAILED = "failed"


class ImportRowStatus(StrEnum):
    VALID = "valid"
    INVALID = "invalid"
    DUPLICATE = "duplicate"
    EXCLUDED = "excluded"
    IMPORTED = "imported"


ASSET_STATUS_VALUES = tuple(status.value for status in AssetStatus)
VERIFICATION_STATUS_VALUES = tuple(status.value for status in VerificationStatus)
ALIAS_STATUS_VALUES = tuple(status.value for status in AliasStatus)
