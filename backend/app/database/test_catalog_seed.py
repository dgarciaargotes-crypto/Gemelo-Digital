"""Catálogo eléctrico inicial de PRUEBA_MOTOR (Fase 3, Hito 3B).

Origen: secciones 5.1 y 5.2 del prompt de la Fase 3 entregado por el usuario
el 2026-11-08, y `docs/NORMAS_TECNICAS.md` para las referencias.

Reglas aplicadas:
- Todo tipo queda con validación técnica **pendiente** hasta que Servicios
  Técnicos Eléctricos confirme parámetros y procedimientos.
- No hay rangos informativos, límites ni criterios de aceptación.
- Las referencias normativas son propuestas del proyecto con aplicabilidad por
  validar; los ensayos sin norma asignada citan el procedimiento de planta.
- Las unidades por defecto son solo sugerencias del formulario: cada medición
  conserva la unidad del informe.
- La carga es idempotente: un tipo cuyo código ya existe no se modifica.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.test import TestType
from app.schemas.test import TestTypeCreate
from app.services import test_catalog

ACTOR = "semilla-catalogo-electrico"

PENDING = "Referencia propuesta; aplicabilidad pendiente de validación técnica. "
PLANT_PROCEDURE = (
    "Sin norma asignada automáticamente: registrar el procedimiento de planta, del fabricante "
    "del motor o del instrumento (docs/NORMAS_TECNICAS.md)."
)


def p(code: str, name: str, data_type: str = "decimal", **extra) -> dict:
    return {"code": code, "name": name, "data_type": data_type, **extra}


def ir(required: bool = True, **extra) -> dict:
    return p(
        "IR",
        "Resistencia de aislamiento",
        quantity="resistance",
        default_unit="MΩ",
        is_required=required,
        uses_phase=True,
        uses_elapsed_time=True,
        description="Una lectura por fase o devanado y por tiempo de lectura.",
        **extra,
    )


TEST_VOLTAGE = p("TEST_VOLTAGE", "Tensión de prueba", quantity="voltage", default_unit="V")
WINDING_TEMPERATURE = p(
    "WINDING_TEMPERATURE",
    "Temperatura del devanado",
    quantity="temperature",
    default_unit="°C",
    uses_phase=True,
)
TEST_FREQUENCY = p(
    "TEST_FREQUENCY", "Frecuencia de prueba", quantity="frequency", default_unit="Hz"
)
METHOD = p("METHOD", "Método", "text")


@dataclass(frozen=True)
class SeedSummary:
    created: list[str]
    skipped: list[str]


ELECTRICAL_CATALOG: list[dict] = [
    # --- OFFLINE ---------------------------------------------------------------
    {
        "code": "IR",
        "name": "Resistencia de aislamiento (IR)",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING + "IEC 60034-27-4:2018. Admite varias lecturas y tiempos por fase.",
        "parameters": [ir(), {**TEST_VOLTAGE, "is_required": True}, WINDING_TEMPERATURE],
    },
    {
        "code": "PI",
        "name": "Índice de polarización (PI)",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING
        + "IEC 60034-27-4:2018. PI = IR(10 min) / IR(1 min); se calcula solo con ambas "
        "lecturas registradas y se conservan los valores originales.",
        "parameters": [
            ir(),
            {**TEST_VOLTAGE, "is_required": True},
            WINDING_TEMPERATURE,
            p(
                "PI",
                "Índice de polarización",
                quantity="dimensionless",
                value_kind="calculated",
                uses_phase=True,
            ),
        ],
    },
    {
        "code": "DAR",
        "name": "Relación de absorción dieléctrica (DAR)",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING
        + "Los tiempos de lectura dependen del procedimiento aplicado y se indican en cada "
        "cálculo; el sistema no asume tiempos por defecto.",
        "parameters": [
            ir(),
            {**TEST_VOLTAGE, "is_required": True},
            WINDING_TEMPERATURE,
            p(
                "DAR",
                "Relación de absorción dieléctrica",
                quantity="dimensionless",
                value_kind="calculated",
                uses_phase=True,
            ),
        ],
    },
    {
        "code": "STEP_VOLTAGE",
        "name": "Escalón de tensión (Step Voltage)",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING + PLANT_PROCEDURE,
        "parameters": [
            p(
                "STEP_IR",
                "Resistencia por escalón de tensión",
                quantity="resistance",
                default_unit="MΩ",
                series_x_quantity="voltage",
                series_x_label="Tensión aplicada",
                series_x_default_unit="kV",
                is_required=True,
                uses_phase=True,
                description="Tabla de puntos: tensión de cada escalón, resistencia y, si se "
                "registra, tiempo de cada lectura.",
            ),
            WINDING_TEMPERATURE,
        ],
    },
    {
        "code": "WINDING_RESISTANCE",
        "name": "Resistencia de devanados",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING + PLANT_PROCEDURE,
        "parameters": [
            p(
                "WINDING_R",
                "Resistencia medida",
                quantity="resistance",
                default_unit="mΩ",
                is_required=True,
                uses_phase=True,
            ),
            WINDING_TEMPERATURE,
            p(
                "STABILIZATION_TIME",
                "Tiempo de estabilización",
                quantity="time",
                default_unit="s",
                uses_phase=True,
            ),
            METHOD,
            p(
                "CORRECTED_R",
                "Resistencia corregida por temperatura",
                quantity="resistance",
                default_unit="mΩ",
                value_kind="calculated",
                uses_phase=True,
                description="Resultado corregido, separado de la medición original. Se "
                "registra transcrito con su fuente; el sistema no aplica la corrección.",
            ),
            p(
                "REFERENCE_TEMPERATURE",
                "Temperatura de referencia de la corrección",
                quantity="temperature",
                default_unit="°C",
            ),
        ],
    },
    {
        "code": "IMPEDANCE_INDUCTANCE",
        "name": "Impedancia e inductancia",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING + PLANT_PROCEDURE,
        "parameters": [
            p("IMPEDANCE", "Impedancia", quantity="resistance", default_unit="Ω", uses_phase=True),
            p(
                "INDUCTANCE",
                "Inductancia",
                quantity="inductance",
                default_unit="mH",
                uses_phase=True,
            ),
            TEST_FREQUENCY,
            TEST_VOLTAGE,
            p("TEST_CURRENT", "Corriente de prueba", quantity="current", default_unit="mA"),
            METHOD,
        ],
    },
    {
        "code": "TAN_DELTA_CAPACITANCE",
        "name": "Factor de potencia, tan delta y capacitancia",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING
        + "IEC 60034-27-3:2015 (alcance publicado: devanados de forma bobinada de 6 kV o más "
        "con recubrimientos conductores de ranura; confirmar construcción y procedimiento).",
        "parameters": [
            p(
                "CAPACITANCE",
                "Capacitancia",
                quantity="capacitance",
                default_unit="nF",
                uses_phase=True,
            ),
            p("TAN_DELTA", "Tan delta", quantity="fraction", default_unit="%", uses_phase=True),
            p(
                "POWER_FACTOR",
                "Factor de potencia",
                quantity="fraction",
                default_unit="%",
                uses_phase=True,
            ),
            TEST_VOLTAGE,
            TEST_FREQUENCY,
            WINDING_TEMPERATURE,
            p(
                "TAN_DELTA_STEPS",
                "Tan delta por escalón de tensión",
                quantity="fraction",
                default_unit="%",
                series_x_quantity="voltage",
                series_x_label="Tensión aplicada",
                series_x_default_unit="kV",
                uses_phase=True,
            ),
            p(
                "CAPACITANCE_STEPS",
                "Capacitancia por escalón de tensión",
                quantity="capacitance",
                default_unit="nF",
                series_x_quantity="voltage",
                series_x_label="Tensión aplicada",
                series_x_default_unit="kV",
                uses_phase=True,
            ),
            p(
                "TIP_UP",
                "Tip-Up de tan delta",
                quantity="fraction",
                default_unit="%",
                value_kind="calculated",
                uses_phase=True,
                description="Se registra transcrito del informe. El sistema no lo calcula: "
                "los escalones de referencia dependen del procedimiento.",
            ),
        ],
    },
    {
        "code": "PD_OFFLINE",
        "name": "Descargas parciales OFFLINE",
        "category": "electrical",
        "modality": "offline",
        "description": PENDING
        + "IEC 60034-27-1:2017. Comparar solo resultados con montaje, calibración y "
        "condiciones compatibles. Conservar gráficas PRPD y archivos como evidencia.",
        "parameters": [
            p(
                "PD_MAGNITUDE",
                "Magnitud aparente de descarga",
                quantity="partial_discharge",
                default_unit="pC",
                is_required=True,
                uses_phase=True,
            ),
            TEST_VOLTAGE,
            TEST_FREQUENCY,
            p("PULSE_COUNT", "Cantidad de pulsos", "integer", quantity="count", uses_phase=True),
            p("PRPD_PATTERN", "Patrón PRPD (descripción)", "text", uses_phase=True),
            p("TEST_SETUP", "Configuración del ensayo", "text"),
        ],
    },
    # --- ONLINE ----------------------------------------------------------------
    {
        "code": "ECCENTRICITY",
        "name": "Excentricidad",
        "category": "electrical",
        "modality": "online",
        "description": PENDING
        + "El método de planta no está definido: tipo de análisis y método son configurables. "
        + PLANT_PROCEDURE,
        "parameters": [
            p("ANALYSIS_TYPE", "Tipo de análisis", "text", is_required=True),
            p("TEST_METHOD", "Método de ensayo", "text", is_required=True),
            p("RESULT", "Resultado reportado", "text"),
        ],
    },
    {
        "code": "MCSA",
        "name": "Análisis de firma de corriente del motor (MCSA)",
        "category": "electrical",
        "modality": "online",
        "description": PENDING + PLANT_PROCEDURE,
        "parameters": [
            p("CURRENT", "Corriente medida", quantity="current", default_unit="A", uses_phase=True),
            p(
                "SUPPLY_FREQUENCY",
                "Frecuencia de alimentación",
                quantity="frequency",
                default_unit="Hz",
            ),
            p("LOAD_CONDITION", "Condición de carga", "text"),
            p(
                "CURRENT_SPECTRUM",
                "Espectro de corriente (componentes y amplitudes)",
                quantity="level_db",
                default_unit="dB",
                series_x_quantity="frequency",
                series_x_label="Frecuencia",
                series_x_default_unit="Hz",
                uses_phase=True,
            ),
        ],
    },
    {
        "code": "PD_ONLINE",
        "name": "Descargas parciales ONLINE",
        "category": "electrical",
        "modality": "online",
        "description": PENDING
        + "IEC 60034-27-2:2023 (máquinas no alimentadas por convertidor, 3 kV o más; "
        "comprobar que el motor y el sistema cumplen el alcance).",
        "parameters": [
            p(
                "PD_MAGNITUDE",
                "Magnitud de descarga",
                quantity="partial_discharge",
                default_unit="mV",
                is_required=True,
                uses_phase=True,
                uses_point=True,
            ),
            p("PD_PATTERN", "Patrón de descarga (descripción)", "text", uses_phase=True),
            p("OPERATING_VOLTAGE", "Tensión de operación", quantity="voltage", default_unit="kV"),
            p("MOTOR_CONDITION", "Condiciones del motor", "text"),
        ],
    },
]


def seed_electrical_catalog(session: Session) -> SeedSummary:
    created: list[str] = []
    skipped: list[str] = []
    for definition in ELECTRICAL_CATALOG:
        if session.scalar(select(TestType.id).where(TestType.code == definition["code"])):
            skipped.append(definition["code"])
            continue
        payload = TestTypeCreate.model_validate({**definition, "validation_status": "pending"})
        test_catalog.create_type(session, payload, actor=ACTOR)
        created.append(definition["code"])
    return SeedSummary(created=created, skipped=skipped)
