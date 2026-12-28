"""Informes de vibraciones: consulta por motor y por unidad, eliminación y datos DEMO.

El lector del PDF («Informe básico») se escribirá cuando haya un archivo real de
ejemplo. Mientras tanto, `seed_vibration_demo` crea datos SINTÉTICOS con la misma
forma, marcados `source = 'demo'`, para revisar la presentación. No describen
ninguna medición real.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.asset import Asset
from app.models.unit import Unit
from app.models.vibration_report import VibrationReport, VibrationReportMachine
from app.services import audit

BOGOTA = timezone(timedelta(hours=-5))

# Puntos del «Informe básico»: 1 y 2 en el motor, 3 y 4 en el equipo accionado.
POINT_SIDES = {
    1: "LADO LIBRE MOTOR",
    2: "LADO ACOPLE MOTOR",
    3: "LADO ACOPLE BOMBA",
    4: "LADO LIBRE BOMBA",
}
DIRECTIONS = {"H": "HORIZONTAL", "V": "VERTICAL", "A": "AXIAL"}


def _unit(session: Session, unit_code: str) -> Unit:
    unit = session.scalar(select(Unit).where(Unit.code == unit_code.upper()))
    if unit is None:
        raise ApiError(404, "unit_not_found", f"No existe la unidad {unit_code}.")
    return unit


def list_for_asset(session: Session, asset_id: str) -> list[VibrationReportMachine]:
    """Lecturas de un motor, de la más antigua a la más reciente (para la tendencia)."""

    if session.get(Asset, asset_id) is None:
        raise ApiError(404, "asset_not_found", "El motor solicitado no existe.")
    return list(
        session.scalars(
            select(VibrationReportMachine)
            .where(VibrationReportMachine.asset_id == asset_id)
            .order_by(VibrationReportMachine.measured_at.asc(), VibrationReportMachine.id)
        ).all()
    )


def list_reports(session: Session, unit_code: str) -> list[VibrationReport]:
    unit = _unit(session, unit_code)
    return list(
        session.scalars(
            select(VibrationReport)
            .where(VibrationReport.unit_id == unit.id)
            .order_by(VibrationReport.report_date.desc(), VibrationReport.uploaded_at.desc())
        ).all()
    )


def delete_report(session: Session, report_id: str, *, actor: str) -> None:
    report = session.get(VibrationReport, report_id)
    if report is None:
        raise ApiError(404, "vibration_report_not_found", "El informe de vibraciones no existe.")
    audit.record(
        session,
        entity_type="vibration_report",
        entity_id=report.id,
        action="vibration_report_deleted",
        actor=actor,
        changes={
            "base": report.base,
            "report_date": report.report_date,
            "source": report.source,
            "machines": len(report.machines),
        },
    )
    session.delete(report)
    session.commit()


def get_result(session: Session, result_id: str) -> VibrationReportMachine:
    row = session.get(VibrationReportMachine, result_id)
    if row is None:
        raise ApiError(404, "vibration_result_not_found", "La lectura de vibraciones no existe.")
    return row


# --- Correlación con las pruebas eléctricas --------------------------------------

# Condiciones del informe eléctrico afines a la vibración: (clave, nombre, ruta en data).
ELECTRICAL_FINDINGS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("rotor", "Evaluación del rotor (ON-LINE)", ("condiciones", "rotor")),
    ("air_gap", "Air gap / excentricidad (ON-LINE)", ("condiciones", "air_gap")),
    ("rotor_anexo", "Rotor: barras (anexo)", ("anexos", "rotor", "condicion")),
    ("excentricidad", "Excentricidad (anexo)", ("anexos", "excentricidad", "condicion")),
    ("demodulacion", "Demodulación (anexo)", ("anexos", "demodulacion", "condicion")),
)

# La clasificación de la norma no se aplica hasta leer su texto completo (AGENTS, regla 43).
NORM_STATUS = {
    "referencia": "ISO 20816-3:2022",
    "estado": "sin_criterio",
    "motivo": (
        "Falta la norma completa: la vista previa en Normativas no incluye la clasificación "
        "por tipo de máquina y potencia (5.2), por cimentación (5.3) ni los límites de zona "
        "del Anexo A."
    ),
}


def _dig(data: Any, path: tuple[str, ...]) -> Any:
    for key in path:
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data


def _number(value: Any) -> float | None:
    return float(value) if isinstance(value, int | float) and not isinstance(value, bool) else None


def vibration_context(session: Session, asset_id: str) -> dict[str, Any]:
    """Datos de las pruebas eléctricas que sirven para leer las vibraciones del motor.

    Placa (potencia, rpm, polos, frecuencia) y condiciones afines del informe eléctrico
    más reciente, frecuencias de referencia calculadas con la placa (1X = rpm/60) y el
    estado del criterio de la norma. No clasifica ni diagnostica.
    """

    from app.services import electrical_reports as electrical

    rows = electrical.list_for_asset(session, asset_id)
    latest = max(
        rows,
        key=lambda row: (
            electrical.motor_test_date(row.data) or row.report.test_date or "",
            row.report.uploaded_at,
        ),
        default=None,
    )
    context: dict[str, Any] = {
        "placa": None,
        "fuente": None,
        "hallazgos": [],
        "frecuencias": [],
        "norma": NORM_STATUS,
        "cimentacion": None,
    }
    if latest is None:
        return context
    placa = latest.data.get("placa") or {}
    context["placa"] = {
        "potencia": _number(placa.get("potencia")),
        "potencia_unidad": placa.get("potencia_unidad"),
        "rpm": _number(placa.get("rpm")),
        "polos": _number(placa.get("polos")),
        "frecuencia_hz": _number(placa.get("frecuencia_hz")),
        "tension_v": _number(placa.get("tension_v")),
        "fabricante": placa.get("fabricante"),
    }
    context["fuente"] = {
        "result_id": latest.id,
        "report_id": latest.report_id,
        "informe": latest.report.name or latest.report.title or latest.report.original_filename,
        "fecha_prueba": electrical.motor_test_date(latest.data) or latest.report.test_date,
    }
    context["hallazgos"] = [
        {"clave": key, "nombre": name, "condicion": _dig(latest.data, path)}
        for key, name, path in ELECTRICAL_FINDINGS
        if _dig(latest.data, path) is not None
    ]
    rpm = context["placa"]["rpm"]
    line = context["placa"]["frecuencia_hz"]
    frequencies = []
    if rpm:
        for order in (1, 2, 3):
            frequencies.append(
                {
                    "clave": f"{order}X",
                    "nombre": f"{order}X velocidad de giro",
                    "hz": rpm * order / 60,
                }
            )
    if line:
        frequencies.append({"clave": "2FL", "nombre": "2 × frecuencia de línea", "hz": 2 * line})
    context["frecuencias"] = [{**item, "hz": round(item["hz"], 3)} for item in frequencies]
    return context


# --- Datos de demostración ----------------------------------------------------

DEMO_ASSET_NAME = "Motor bomba de agua de circulación A – U1"
DEMO_BASE = "DEMO · UNIDAD 1"
DEMO_CAMPAIGNS = 8

# Perfiles SINTÉTICOS: valor base (mm/s) y deriva por campaña de cada punto y dirección.
# Tres motores con criticidades distintas para probar los filtros de los informes.
DEMO_MACHINES: tuple[dict[str, Any], ...] = (
    {
        "asset": DEMO_ASSET_NAME,
        "machine": 'BOMBA DE AGUA DE CIRCULACIÓN "A" UNIDAD 1 (DEMO)',
        "driven": "BOMBA",
        "profile": {
            "1H": (1.8, 0.02),
            "1V": (1.2, 0.01),
            "1A": (0.9, 0.0),
            "2H": (2.1, 0.06),
            "2V": (1.4, 0.03),
            "2A": (1.1, 0.02),
            "3H": (3.2, 0.55),
            "3V": (2.2, 0.12),
            "3A": (3.6, 0.35),
            "4H": (2.6, 0.18),
            "4V": (1.9, 0.09),
            "4A": (2.4, 0.30),
        },
    },
    {
        "asset": "Motor ventilador de aire primario A – U1",
        "machine": 'VENTILADOR AIRE PRIMARIO "A" UNIDAD 1 (DEMO)',
        "driven": "VENTILADOR",
        "profile": {
            "1H": (1.8, 0.0),
            "1V": (1.3, 0.01),
            "1A": (0.95, 0.0),
            "2H": (2.2, 0.02),
            "2V": (1.4, 0.0),
            "2A": (1.2, 0.01),
            "3H": (4.9, 0.12),
            "3V": (2.3, 0.02),
            "3A": (3.9, 0.06),
            "4H": (3.3, 0.05),
            "4V": (2.2, 0.03),
            "4A": (3.0, 0.08),
        },
    },
    {
        "asset": "Motor pulverizador de carbón E – U1",
        "machine": 'PULVERIZADOR DE CARBÓN "E" UNIDAD 1 (DEMO)',
        "driven": "PULVERIZADOR",
        "profile": {
            "1H": (1.1, 0.0),
            "1V": (0.9, 0.0),
            "1A": (0.7, 0.0),
            "2H": (1.5, 0.01),
            "2V": (1.0, 0.0),
            "2A": (0.8, 0.0),
            "3H": (2.3, 0.04),
            "3V": (1.6, 0.01),
            "3A": (1.4, 0.01),
            "4H": (1.7, 0.01),
            "4V": (1.2, 0.0),
            "4A": (1.1, 0.01),
        },
    },
)


def _demo_alarm(value: float) -> str:
    """Color SOLO para la demostración: imita cómo el software pinta las celdas.

    Reproduce la coloración observada en el «Informe básico» real que mostró el
    usuario (cortes en 2,3 / 4,5 / 7,1 mm/s). No es un criterio aprobado ni se
    atribuye a ninguna norma; con informes reales el color se transcribe.
    """

    if value < 2.3:
        return "verde"
    if value < 4.5:
        return "amarillo"
    if value < 7.1:
        return "naranja"
    return "rojo"


SPECTRUM_STEP_HZ = 0.25
SPECTRUM_MAX_HZ = 200.0


def _demo_spectrum(
    rng: random.Random, code: str, overall: float, running_hz: float, line_hz: float
) -> dict[str, Any]:
    """Espectro de velocidad SINTÉTICO cuyo valor global coincide con la lectura.

    Picos en 1X, 2X y 3X de la velocidad de giro, 2× la frecuencia de línea en el
    motor y un paso de álabes (5X) en el equipo accionado, sobre un piso de ruido.
    """

    point, direction = int(code[0]), code[1]
    motor = point in (1, 2)
    peaks: list[tuple[float, float]] = [
        (running_hz, 1.0 if direction != "A" else 0.6),
        (2 * running_hz, 0.35 if direction == "A" else 0.25),
        (3 * running_hz, 0.12),
    ]
    if motor:
        peaks.append((2 * line_hz, 0.30 if direction != "A" else 0.10))
    else:
        peaks.append((5 * running_hz, 0.45))
    weights = [(freq, share * rng.uniform(0.8, 1.2)) for freq, share in peaks]
    scale = overall / math.sqrt(sum(share**2 for _, share in weights))
    count = int(SPECTRUM_MAX_HZ / SPECTRUM_STEP_HZ) + 1
    amplitudes = []
    for index in range(count):
        freq = index * SPECTRUM_STEP_HZ
        value = rng.uniform(0.004, 0.02) * (1 + 2 / (1 + freq))
        for center, share in weights:
            value += share * scale * math.exp(-(((freq - center) / 0.3) ** 2))
        amplitudes.append(round(value, 4))
    return {
        "magnitud": "velocidad RMS",
        "unidad": "mm/s",
        "inicio_hz": 0.0,
        "paso_hz": SPECTRUM_STEP_HZ,
        "amplitudes": amplitudes,
    }


def _nameplate_speed(session: Session, asset_id: str) -> tuple[float, float]:
    """rpm y frecuencia de línea de la placa del informe eléctrico más reciente."""

    context = vibration_context(session, asset_id)
    placa = context["placa"] or {}
    # Sin placa, valores genéricos solo para dibujar la demostración.
    rpm = placa.get("rpm") or 1780.0
    line = placa.get("frecuencia_hz") or 60.0
    return float(rpm) / 60, float(line)


@dataclass(frozen=True)
class DemoSummary:
    reports: int
    removed: int


def _demo_series(
    rng: random.Random, profile: dict[str, tuple[float, float]]
) -> dict[str, list[float]]:
    # Una lectura por campaña y punto, y dos de más al inicio para los valores −2 y −1.
    series: dict[str, list[float]] = {}
    for code, (base, drift) in profile.items():
        values = []
        for index in range(DEMO_CAMPAIGNS + 2):
            noise = rng.uniform(-0.12, 0.12) * base
            values.append(round(max(0.3, base + drift * index + noise), 2))
        series[code] = values
    return series


def seed_vibration_demo(session: Session, *, actor: str = "semilla-demo") -> DemoSummary:
    """Reemplaza los datos DEMO de vibraciones de U1 (idempotente).

    Crea una campaña mensual por informe con las máquinas DEMO cuyo motor exista en
    el inventario. Exige al menos la bomba de circulación A.
    """

    assets = {
        spec["asset"]: session.scalar(select(Asset).where(Asset.name == spec["asset"]))
        for spec in DEMO_MACHINES
    }
    if assets[DEMO_ASSET_NAME] is None:
        raise ApiError(
            404, "asset_not_found", f"No existe el motor «{DEMO_ASSET_NAME}». Cargue antes U1."
        )
    previous = session.scalars(
        select(VibrationReport).where(
            VibrationReport.source == "demo", VibrationReport.base.like("DEMO%")
        )
    ).all()
    for report in previous:
        session.delete(report)
    session.flush()

    rng = random.Random(20261207)
    machines = []
    for spec in DEMO_MACHINES:
        asset = assets[spec["asset"]]
        if asset is None:
            continue
        running_hz, line_hz = _nameplate_speed(session, asset.id)
        machines.append((spec, asset, _demo_series(rng, spec["profile"]), running_hz, line_hz))

    unit_id = assets[DEMO_ASSET_NAME].unit_id
    last = date(2026, 12, 7)
    for campaign in range(DEMO_CAMPAIGNS):
        day = last - timedelta(days=30 * (DEMO_CAMPAIGNS - 1 - campaign))
        report = VibrationReport(
            unit_id=unit_id,
            base=DEMO_BASE,
            report_date=day.isoformat(),
            source="demo",
            extractor="demo/2",
            uploaded_by=actor,
        )
        for position, (spec, asset, series, running_hz, line_hz) in enumerate(machines):
            sides = {
                **POINT_SIDES,
                3: f"LADO ACOPLE {spec['driven']}",
                4: f"LADO LIBRE {spec['driven']}",
            }
            start = datetime(day.year, day.month, day.day, 9, 23 + 6 * position, 36, tzinfo=BOGOTA)
            points = []
            for offset, code in enumerate(spec["profile"]):
                point, direction = int(code[0]), code[1]
                window = series[code][campaign : campaign + 3]
                previous_value, latest = window[1], window[2]
                points.append(
                    {
                        "codigo": code,
                        "punto": point,
                        "direccion": direction,
                        "descripcion": f"{DIRECTIONS[direction]} {sides[point]}",
                        "parametro": "VEL RMS",
                        "fecha_hora": (start + timedelta(seconds=18 * offset)).isoformat(),
                        "valores": window,
                        "alarmas": [_demo_alarm(value) for value in window],
                        "unidad": "mm/s",
                        "variacion_pct": round((latest - previous_value) / previous_value * 100),
                    }
                )
            report.machines.append(
                VibrationReportMachine(
                    asset_id=asset.id,
                    position=position,
                    machine_name=spec["machine"],
                    page=None,
                    measured_at=datetime.fromisoformat(points[-1]["fecha_hora"]).astimezone(UTC),
                    data={
                        "puntos": points,
                        "espectros": {
                            p["codigo"]: _demo_spectrum(
                                rng, p["codigo"], p["valores"][2], running_hz, line_hz
                            )
                            for p in points
                        },
                        "demo": True,
                    },
                )
            )
        session.add(report)
    session.commit()
    return DemoSummary(reports=DEMO_CAMPAIGNS, removed=len(previous))
