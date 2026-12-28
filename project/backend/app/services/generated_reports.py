"""Informes generados en PowerPoint: elección de motores por alcance y criticidad.

- Eléctricas: la prueba más reciente de cada motor (por fecha de prueba, AGENTS 38)
  o los motores de una campaña concreta; criticidad = condición global declarada
  por la contratista.
- Vibraciones: la lectura más reciente de cada motor y todo su historial para las
  tendencias; criticidad = alarma máxima que pinta el software en la última lectura.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.asset import Asset
from app.models.electrical_report import ElectricalReport, ElectricalReportMotor
from app.models.unit import Unit
from app.models.vibration_report import VibrationReport, VibrationReportMachine
from app.reports import electrical as electrical_pptx
from app.reports import vibration as vibration_pptx
from app.services import audit
from app.services import electrical_reports as electrical_service
from app.services import vibration_reports as vibration_service
from app.storage.base import StorageProvider

# Sin «No test» ni «No aplica» (pedido del usuario el 2026-12-27): no entran al informe.
ELECTRICAL_LEVELS = ("NORMAL", "OBSERVACION", "PRECAUCION", "SEVERO")
VIBRATION_LEVELS = ("verde", "amarillo", "naranja", "rojo", "sin_dato")
PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


def _unit(session: Session, unit_code: str) -> Unit:
    unit = session.scalar(select(Unit).where(Unit.code == unit_code.upper()))
    if unit is None:
        raise ApiError(404, "unit_not_found", f"No existe la unidad {unit_code}.")
    return unit


def _check_levels(levels: list[str] | None, allowed: tuple[str, ...]) -> list[str]:
    """Ausente = todas las criticidades; una lista vacía es un error, no «todas»."""

    chosen = list(dict.fromkeys(allowed if levels is None else levels))
    unknown = [level for level in chosen if level not in allowed]
    if unknown or not chosen:
        raise ApiError(
            422, "invalid_levels", f"Criticidad no válida: {', '.join(unknown) or 'vacía'}."
        )
    return chosen


def _check_assets(session: Session, unit: Unit, asset_ids: list[str] | None) -> set[str] | None:
    """Ausente = toda la unidad; una lista vacía es un error, no «toda la unidad»."""

    if asset_ids is None:
        return None
    if not asset_ids:
        raise ApiError(422, "invalid_assets", "Elija al menos un motor o pida toda la unidad.")
    rows = session.scalars(select(Asset).where(Asset.id.in_(asset_ids))).all()
    found = {asset.id for asset in rows if asset.unit_id == unit.id}
    missing = [asset_id for asset_id in asset_ids if asset_id not in found]
    if missing:
        raise ApiError(422, "invalid_assets", "Algún motor no existe o no pertenece a la unidad.")
    return found


def _names(session: Session, ids: set[str]) -> dict[str, str]:
    if not ids:
        return {}
    return {a.id: a.name for a in session.scalars(select(Asset).where(Asset.id.in_(ids))).all()}


# --- Eléctricas ---------------------------------------------------------------------


def _matches(data: dict[str, Any], chosen: list[str]) -> bool:
    """Un motor entra si su condición global declarada está entre las elegidas.

    Si el propio informe se contradice sobre la condición global (resumen frente a
    anexos), también entra por la condición de los anexos: así ningún motor crítico
    queda fuera sin aviso, y el informe muestra las dos (AGENTS, regla 46).
    """

    if (data.get("condicion_global") or "NO TEST") in chosen:
        return True
    conflict = electrical_pptx.global_conflict(data)
    return bool(conflict and conflict[0] in chosen)


def _electrical_results(
    session: Session, unit: Unit, report_id: str | None
) -> list[ElectricalReportMotor]:
    query = (
        select(ElectricalReportMotor)
        .join(ElectricalReport)
        .where(ElectricalReport.unit_id == unit.id, ElectricalReportMotor.asset_id.is_not(None))
    )
    if report_id:
        report = session.get(ElectricalReport, report_id)
        if report is None or report.unit_id != unit.id:
            raise ApiError(
                404, "report_not_found", "El informe eléctrico no existe en esta unidad."
            )
        query = query.where(ElectricalReportMotor.report_id == report_id)
    latest: dict[str, ElectricalReportMotor] = {}
    for row in session.scalars(query).all():
        key = (
            electrical_service.motor_test_date(row.data) or row.report.test_date or "",
            row.report.uploaded_at,
        )
        current = latest.get(row.asset_id)
        if current is None or key > (
            electrical_service.motor_test_date(current.data) or current.report.test_date or "",
            current.report.uploaded_at,
        ):
            latest[row.asset_id] = row
    return list(latest.values())


def _report_order(session: Session, unit: Unit) -> dict[str, int]:
    """Posición de cada motor en el listado 7.1 de su informe eléctrico más reciente.

    Los motores se presentan en el mismo orden que el informe; los que no figuran en
    ninguno van al final, por nombre.
    """

    order: dict[str, int] = {}
    for row in _electrical_results(session, unit, None):
        order[row.asset_id] = row.position
    return order


def electrical_candidates(
    session: Session, unit_code: str, report_id: str | None = None
) -> dict[str, Any]:
    unit = _unit(session, unit_code)
    results = _electrical_results(session, unit, report_id)
    names = _names(session, {r.asset_id for r in results})
    positions = {r.asset_id: r.position for r in results}
    items = sorted(
        (
            {
                "asset_id": r.asset_id,
                "name": names.get(r.asset_id, r.report_name),
                "level": r.data.get("condicion_global"),
                "conflict_level": (electrical_pptx.global_conflict(r.data) or (None,))[0],
                "test_date": electrical_service.motor_test_date(r.data) or r.report.test_date,
                "source": r.report.name or r.report.title or r.report.original_filename,
            }
            for r in results
        ),
        key=lambda item: (positions.get(item["asset_id"], 10**6), item["name"]),
    )
    campaigns = [
        {"report_id": r.id, "name": r.name or r.original_filename, "test_date": r.test_date}
        for r in electrical_service.list_reports(session, unit.code)
    ]
    return {"items": items, "campaigns": campaigns}


def build_electrical(
    session: Session,
    unit_code: str,
    *,
    asset_ids: list[str] | None,
    levels: list[str] | None,
    report_id: str | None,
    actor: str,
    storage: StorageProvider | None = None,
    comments: str = "own",
) -> tuple[bytes, str]:
    unit = _unit(session, unit_code)
    chosen = _check_levels(levels, ELECTRICAL_LEVELS)
    allowed_assets = _check_assets(session, unit, asset_ids)
    results = _electrical_results(session, unit, report_id)
    names = _names(session, {r.asset_id for r in results})
    # «Condiciones globales»: todos los motores de la unidad, en el orden del listado 7.1.
    results.sort(key=lambda r: (r.position, names.get(r.asset_id, r.report_name)))
    unit_rows = [(names.get(r.asset_id, r.report_name), r.data) for r in results]
    selected = [
        r
        for r in results
        if (allowed_assets is None or r.asset_id in allowed_assets) and _matches(r.data, chosen)
    ]
    if not selected:
        raise ApiError(
            422, "empty_selection", "Ningún motor cumple el alcance y la criticidad elegidos."
        )
    motors = [
        electrical_pptx.MotorEntry(
            asset_id=r.asset_id,
            name=names.get(r.asset_id, r.report_name),
            data=r.data,
            report_label=r.report.name or r.report.title or r.report.original_filename,
            test_date=electrical_service.motor_test_date(r.data),
            images=list(r.images or []),
        )
        for r in selected
    ]
    sources = sorted(
        {
            f"{m.report_label} (pruebas hasta {_d(r.report.test_date)})"
            for m, r in zip(motors, selected, strict=True)
        }
    )
    single = asset_ids is not None and len(asset_ids) == 1
    scope = _scope(len(motors), unit, single, motors[0].name, report_id)
    content = electrical_pptx.build(
        unit.name,
        motors,
        chosen,
        scope,
        unit_rows,
        sources,
        _image_loader(storage),
        comments=comments,
    )
    _audit(
        session,
        unit,
        "electrical",
        actor,
        [m.asset_id for m in motors],
        chosen,
        report_id,
        comments,
    )
    return content, _filename(
        "Informe pruebas eléctricas", unit, motors[0].name if single else None
    )


def _image_loader(storage: StorageProvider | None):
    """Lee una imagen del informe original guardada; None si no hay almacenamiento o falla."""

    def load(key: str) -> bytes | None:
        if storage is None:
            return None
        try:
            with storage.get(key) as stream:
                return stream.read()
        except Exception:  # noqa: BLE001 — una imagen ausente no debe impedir el informe
            return None

    return load


# --- Vibraciones --------------------------------------------------------------------


def _vibration_rows(session: Session, unit: Unit) -> dict[str, list[VibrationReportMachine]]:
    rows = session.scalars(
        select(VibrationReportMachine)
        .join(VibrationReport)
        .where(VibrationReport.unit_id == unit.id, VibrationReportMachine.asset_id.is_not(None))
        .order_by(VibrationReportMachine.measured_at.asc(), VibrationReportMachine.id)
    ).all()
    by_asset: dict[str, list[VibrationReportMachine]] = {}
    for row in rows:
        by_asset.setdefault(row.asset_id, []).append(row)
    return by_asset


def _as_dict(row: VibrationReportMachine) -> dict[str, Any]:
    return {
        "id": row.id,
        "report_base": row.report.base,
        "report_date": row.report.report_date,
        "source": row.report.source,
        "machine_name": row.machine_name,
        "data": row.data,
    }


def vibration_candidates(session: Session, unit_code: str) -> dict[str, Any]:
    unit = _unit(session, unit_code)
    by_asset = _vibration_rows(session, unit)
    names = _names(session, set(by_asset))
    order = _report_order(session, unit)
    items = sorted(
        (
            {
                "asset_id": asset_id,
                "name": names.get(asset_id, rows[-1].machine_name),
                "level": vibration_pptx.worst_alarm(vibration_pptx._points(rows[-1].data)),
                "test_date": rows[-1].report.report_date,
                "source": rows[-1].report.base,
            }
            for asset_id, rows in by_asset.items()
        ),
        key=lambda item: (order.get(item["asset_id"], 10**6), item["name"]),
    )
    return {"items": items, "campaigns": []}


def build_vibration(
    session: Session,
    unit_code: str,
    *,
    asset_ids: list[str] | None,
    levels: list[str] | None,
    actor: str,
    comments: str = "own",
) -> tuple[bytes, str]:
    unit = _unit(session, unit_code)
    chosen = _check_levels(levels, VIBRATION_LEVELS)
    allowed_assets = _check_assets(session, unit, asset_ids)
    by_asset = _vibration_rows(session, unit)
    names = _names(session, set(by_asset))
    entries = []
    everyone = []
    for asset_id, rows in by_asset.items():
        entry = vibration_pptx.VibEntry(
            asset_id=asset_id,
            name=names.get(asset_id, rows[-1].machine_name),
            latest=_as_dict(rows[-1]),
            history=[_as_dict(row) for row in rows],
            context=vibration_service.vibration_context(session, asset_id),
        )
        everyone.append(entry)
        if allowed_assets is not None and asset_id not in allowed_assets:
            continue
        if entry.alarm in chosen:
            entries.append(entry)
    if not entries:
        raise ApiError(
            422, "empty_selection", "Ningún motor cumple el alcance y la criticidad elegidos."
        )
    order = _report_order(session, unit)
    entries.sort(key=lambda e: (order.get(e.asset_id, 10**6), e.name))
    everyone.sort(key=lambda e: (order.get(e.asset_id, 10**6), e.name))
    sources = sorted(
        {f"{e.latest['report_base']} (informe del {_d(e.latest['report_date'])})" for e in entries}
    )
    demo = any(e.latest.get("source") == "demo" for e in entries)
    single = asset_ids is not None and len(asset_ids) == 1
    scope = _scope(len(entries), unit, single, entries[0].name, None)
    content = vibration_pptx.build(
        unit.name, entries, chosen, scope, sources, demo, unit_entries=everyone, comments=comments
    )
    _audit(session, unit, "vibration", actor, [e.asset_id for e in entries], chosen, None, comments)
    return content, _filename(
        "Informe pruebas de vibraciones", unit, entries[0].name if single else None
    )


# --- Común ----------------------------------------------------------------------


def _d(value: str | None) -> str:
    return f"{value[8:10]}/{value[5:7]}/{value[0:4]}" if value and len(value) >= 10 else "—"


def _scope(count: int, unit: Unit, single: bool, name: str, report_id: str | None) -> str:
    campaign = "campaña elegida" if report_id else "prueba más reciente de cada motor"
    if single:
        return f"motor {name} ({campaign})"
    return f"{unit.name}, {count} {'motor' if count == 1 else 'motores'} ({campaign})"


# Caracteres que Windows no admite en un nombre de archivo o que rompen la cabecera.
_UNSAFE = str.maketrans({c: "-" for c in '<>:"/\\|?*'} | {"–": "-", "—": "-"})


def _filename(prefix: str, unit: Unit, motor: str | None) -> str:
    stamp = date.today().isoformat()
    target = " ".join((motor or unit.code).translate(_UNSAFE).split())
    return f"{prefix} {target} {stamp}.pptx"


def _audit(
    session: Session,
    unit: Unit,
    kind: str,
    actor: str,
    asset_ids: list[str],
    levels: list[str],
    report_id: str | None,
    comments: str,
) -> None:
    audit.record(
        session,
        entity_type="generated_report",
        entity_id=unit.code,
        action=f"{kind}_report_generated",
        actor=actor,
        changes={
            "motors": len(asset_ids),
            "asset_ids": asset_ids,
            "levels": levels,
            "report_id": report_id,
            "comments": comments,
        },
    )
    session.commit()
