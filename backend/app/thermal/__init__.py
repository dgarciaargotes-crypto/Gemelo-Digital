"""Lectura controlada de metadatos de imágenes termográficas (Hito 3C, ADR-019).

Solo lee bytes: nunca modifica, recomprime ni reescribe el original.
"""

from app.thermal.reader import (
    EXTRACTION_STATUSES,
    ExtractionCandidate,
    ThermalReading,
    read_image,
)

__all__ = ["EXTRACTION_STATUSES", "ExtractionCandidate", "ThermalReading", "read_image"]
