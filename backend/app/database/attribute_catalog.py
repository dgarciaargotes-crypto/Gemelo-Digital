"""Catálogo inicial de atributos de DATA_MOTOR.

Define qué se puede registrar, no valores de ningún motor. Los rangos solo
descartan errores de captura: no son límites técnicos ni normativos. La potencia,
tensión, corriente, frecuencia, velocidad y factor de potencia siguen en `assets`
(ADR-014) y por eso no se repiten aquí.
"""

from __future__ import annotations

from typing import Any

ATTRIBUTE_CATALOG: tuple[dict[str, Any], ...] = (
    {"key": "motor_type", "label": "Tipo de motor", "category": "manufacturer",
     "data_type": "text"},
    {"key": "phases", "label": "Número de fases", "category": "electrical",
     "data_type": "integer", "min_value": 1},
    {"key": "poles", "label": "Número de polos", "category": "electrical",
     "data_type": "integer", "min_value": 2},
    {"key": "rated_efficiency_pct", "label": "Eficiencia", "category": "electrical",
     "data_type": "decimal", "unit": "%", "min_value": 0, "max_value": 100},
    {"key": "insulation_class", "label": "Clase de aislamiento", "category": "electrical",
     "data_type": "enum", "allowed_values": ["A", "B", "F", "H"]},
    {"key": "service_factor", "label": "Factor de servicio", "category": "electrical",
     "data_type": "decimal", "min_value": 0},
    {"key": "connection", "label": "Conexión", "category": "electrical", "data_type": "text"},
    {"key": "duty_type", "label": "Tipo de servicio", "category": "electrical",
     "data_type": "text"},
    {"key": "frame", "label": "Carcasa", "category": "mechanical", "data_type": "text"},
    {"key": "ip_rating", "label": "Grado IP", "category": "mechanical", "data_type": "text"},
    {"key": "mounting_type", "label": "Tipo de montaje", "category": "mechanical",
     "data_type": "text"},
    {"key": "cooling_method", "label": "Método de refrigeración", "category": "mechanical",
     "data_type": "text"},
    {"key": "bearing_drive_end", "label": "Rodamiento lado acople (LA)",
     "category": "mechanical", "data_type": "text"},
    {"key": "bearing_non_drive_end", "label": "Rodamiento lado opuesto (LOA)",
     "category": "mechanical", "data_type": "text"},
    {"key": "coupling_type", "label": "Tipo de acoplamiento", "category": "mechanical",
     "data_type": "text"},
    {"key": "dimensions", "label": "Dimensiones", "category": "mechanical",
     "data_type": "text"},
    {"key": "weight_kg", "label": "Peso", "category": "mechanical", "data_type": "decimal",
     "unit": "kg", "min_value": 0},
    {"key": "mechanical_notes", "label": "Información mecánica adicional",
     "category": "mechanical", "data_type": "text"},
    {"key": "installation_date", "label": "Fecha de instalación", "category": "other",
     "data_type": "date"},
)
