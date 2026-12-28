"""FR-14: carga del informe consolidado, reparto por motor y correcciones."""

from __future__ import annotations

import copy
import hashlib
import io
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.asset import Asset
from app.models.electrical_report import (
    ElectricalReport,
    ElectricalReportEdit,
    ElectricalReportMotor,
)
from app.models.unit import Unit
from app.services import audit
from app.services.electrical_report_parser import motor_key, parse_report
from app.storage.base import StorageProvider, storage_key_for

PDF_MAGIC = b"%PDF-"
# Versión del extractor que leyó el informe. «/2» (2026-11-16): separador decimal
# por informe, columnas del resumen general por encabezado, etiquetas en dos
# renglones, ejes y textos duplicados excluidos, y conciliación de fuentes.
EXTRACTOR = "plantilla-gew/3"
NAME_MAX_LENGTH = 120


def motor_test_date(data: dict[str, Any] | None) -> str | None:
    """Fecha de la prueba más reciente de un motor en un informe (aaaa-mm-dd)."""

    if not data:
        return None
    dates = [d for d in (data.get("fecha_offline"), data.get("fecha_online")) if d]
    return max(dates) if dates else None


def _campaign_date(motors: list[dict[str, Any]], fallback: str | None) -> str | None:
    dates = [d for d in (motor_test_date(m) for m in motors) if d]
    return max(dates) if dates else fallback


def default_report_name(
    session: Session, unit_id: int, test_date: str | None, *, exclude_id: str | None = None
) -> str:
    """«Informe año 2026»; si ya existe en la unidad, «Informe año 2026 (2)»."""

    base = f"Informe año {test_date[:4]}" if test_date else "Informe sin fecha"
    query = select(ElectricalReport.name).where(ElectricalReport.unit_id == unit_id)
    if exclude_id:
        query = query.where(ElectricalReport.id != exclude_id)
    taken = {name for name in session.scalars(query).all() if name}
    if base not in taken:
        return base
    number = 2
    while f"{base} ({number})" in taken:
        number += 1
    return f"{base} ({number})"


def _clean_name(name: str | None) -> str | None:
    if name is None:
        return None
    cleaned = " ".join(name.split())
    if not cleaned:
        raise ApiError(422, "invalid_report_name", "Escriba un nombre para el informe.")
    if len(cleaned) > NAME_MAX_LENGTH:
        raise ApiError(
            422, "invalid_report_name", f"El nombre admite {NAME_MAX_LENGTH} caracteres."
        )
    return cleaned


def _store_images(storage: StorageProvider, images: list[dict[str, Any]]) -> list[dict[str, Any]]:
    stored = []
    for image in images:
        image_id = str(uuid.uuid4())
        image_key = storage_key_for(image_id)
        storage.put(io.BytesIO(image["png"]), image_key)
        stored.append(
            {
                "clave": image["clave"],
                "titulo": image["titulo"],
                "pagina": image["pagina"],
                "ancho": image["ancho"],
                "alto": image["alto"],
                "storage_key": image_key,
            }
        )
    return stored


def _parse(content: bytes) -> Any:
    try:
        parsed = parse_report(content)
    except Exception as exc:  # noqa: BLE001 - PDF corrupto o ajeno a la plantilla
        raise ApiError(
            422, "report_unreadable", f"No se pudo leer el PDF como informe de pruebas ({exc})."
        ) from exc
    if not parsed.motores:
        raise ApiError(
            422,
            "report_without_motors",
            "El PDF no tiene la estructura del informe de pruebas eléctricas por motor.",
        )
    return parsed


def _unit(session: Session, unit_code: str) -> Unit:
    unit = session.scalar(select(Unit).where(Unit.code == unit_code.upper()))
    if unit is None:
        raise ApiError(404, "unit_not_found", f"No existe la unidad {unit_code}.")
    return unit


def _assets_by_key(session: Session, unit: Unit) -> dict[str, Asset]:
    assets = session.scalars(
        select(Asset).where(Asset.unit_id == unit.id, Asset.retired_at.is_(None))
    ).all()
    out: dict[str, Asset] = {}
    for asset in assets:
        key = motor_key(asset.name)
        if key:
            out[key] = asset
    return out


def upload_report(
    session: Session,
    storage: StorageProvider,
    unit_code: str,
    *,
    content: bytes,
    filename: str,
    actor: str,
    name: str | None = None,
) -> ElectricalReport:
    unit = _unit(session, unit_code)
    if not content.startswith(PDF_MAGIC):
        raise ApiError(415, "not_a_pdf", "El informe debe ser un archivo PDF.")
    sha256 = hashlib.sha256(content).hexdigest()
    existing = session.scalar(
        select(ElectricalReport).where(
            ElectricalReport.unit_id == unit.id, ElectricalReport.sha256 == sha256
        )
    )
    if existing is not None:
        raise ApiError(
            409,
            "report_duplicate",
            "Este mismo PDF ya se cargó para la unidad. Elimine la carga anterior si quiere "
            "volver a procesarlo.",
        )

    parsed = _parse(content)
    if parsed.unidad and parsed.unidad != unit.code:
        raise ApiError(
            422,
            "report_unit_mismatch",
            f"El informe corresponde a {parsed.unidad} y se intentó cargar en {unit.code}.",
        )

    report_id = str(uuid.uuid4())
    key = storage_key_for(report_id)
    stored = storage.put(io.BytesIO(content), key)
    if stored.sha256 != sha256:
        raise ApiError(
            500, "report_integrity_error", "El archivo cambió durante el almacenamiento."
        )

    warnings = list(parsed.avisos)
    test_date = _campaign_date([b.datos for b in parsed.motores], parsed.fecha_informe)
    report = ElectricalReport(
        id=report_id,
        unit_id=unit.id,
        title=parsed.titulo,
        report_date=parsed.fecha_informe,
        name=_clean_name(name) or default_report_name(session, unit.id, test_date),
        test_date=test_date,
        extractor=EXTRACTOR,
        original_filename=filename[:255],
        sha256=sha256,
        size_bytes=len(content),
        storage_key=key,
        page_count=parsed.total_paginas,
        uploaded_by=actor,
        warnings=warnings,
    )
    session.add(report)
    session.flush()

    assets = _assets_by_key(session, unit)
    for position, block in enumerate(parsed.motores):
        asset = assets.get(block.key)
        if asset is None:
            warnings.append(
                f"{block.datos.get('nombre_informe')}: no coincide con ningún motor del inventario."
            )
        images = _store_images(storage, block.imagenes)
        data = block.datos
        data["informe"] = {
            "titulo": parsed.titulo,
            "fecha": parsed.fecha_informe,
            "unidad": unit.code,
            "paginas": block.paginas,
        }
        session.add(
            ElectricalReportMotor(
                report_id=report.id,
                asset_id=asset.id if asset else None,
                position=position,
                motor_key=block.key,
                report_name=str(data.get("nombre_informe") or block.nombre),
                pages=block.paginas,
                images=images,
                data=data,
                original_data=copy.deepcopy(data),
            )
        )
    report.warnings = warnings
    audit.record(
        session,
        entity_type="electrical_report",
        entity_id=report.id,
        action="electrical_report_uploaded",
        actor=actor,
        changes={
            "unit": unit.code,
            "filename": report.original_filename,
            "motors": len(parsed.motores),
            "matched": sum(1 for b in parsed.motores if b.key in assets),
        },
    )
    session.commit()
    session.refresh(report)
    return report


def list_reports(session: Session, unit_code: str) -> list[ElectricalReport]:
    """Informes de la unidad, del de pruebas más recientes al más antiguo."""

    unit = _unit(session, unit_code)
    return list(
        session.scalars(
            select(ElectricalReport)
            .where(ElectricalReport.unit_id == unit.id)
            .order_by(
                ElectricalReport.test_date.desc().nulls_last(),
                ElectricalReport.uploaded_at.desc(),
            )
        ).all()
    )


def get_report(session: Session, report_id: str) -> ElectricalReport:
    report = session.get(ElectricalReport, report_id)
    if report is None:
        raise ApiError(404, "report_not_found", "No existe el informe solicitado.")
    return report


def rename_report(session: Session, report_id: str, name: str, *, actor: str) -> ElectricalReport:
    report = get_report(session, report_id)
    cleaned = _clean_name(name)
    if cleaned and cleaned != report.name:
        audit.record(
            session,
            entity_type="electrical_report",
            entity_id=report.id,
            action="electrical_report_renamed",
            actor=actor,
            changes={"before": report.name, "after": cleaned},
        )
        report.name = cleaned
        session.commit()
        session.refresh(report)
    return report


def delete_report(session: Session, report_id: str, *, actor: str) -> None:
    """Elimina una carga equivocada con todos sus resultados por motor.

    El almacenamiento no borra originales (regla de inmutabilidad): el PDF queda
    guardado, sin ninguna referencia, y la aplicación deja de mostrarlo.
    """

    report = get_report(session, report_id)
    audit.record(
        session,
        entity_type="electrical_report",
        entity_id=report.id,
        action="electrical_report_deleted",
        actor=actor,
        changes={
            "filename": report.original_filename,
            "name": report.name,
            "test_date": report.test_date,
            "motors": len(report.motors),
            "edited": sum(1 for m in report.motors if m.edited),
        },
    )
    session.delete(report)
    session.commit()


def reprocess_report(
    session: Session, storage: StorageProvider, report_id: str, *, actor: str
) -> ElectricalReport:
    """Vuelve a leer el PDF guardado con el extractor actual.

    Reemplaza los datos extraídos (`original_data`) de cada motor. Si un motor
    tiene correcciones hechas con el candado, sus datos vigentes se conservan y
    se avisa; si no, toman los datos nuevos.
    """

    report = get_report(session, report_id)
    with storage.get(report.storage_key) as stream:
        content = stream.read()
    parsed = _parse(content)
    unit = session.get(Unit, report.unit_id)
    assets = _assets_by_key(session, unit) if unit else {}
    existing = {motor.motor_key: motor for motor in report.motors}
    warnings = list(parsed.avisos)
    for position, block in enumerate(parsed.motores):
        asset = assets.get(block.key)
        data = block.datos
        data["informe"] = {
            "titulo": parsed.titulo,
            "fecha": parsed.fecha_informe,
            "unidad": unit.code if unit else None,
            "paginas": block.paginas,
        }
        images = _store_images(storage, block.imagenes)
        row = existing.pop(block.key, None)
        if row is None:
            if asset is None:
                warnings.append(
                    f"{data.get('nombre_informe')}: no coincide con ningún motor del inventario."
                )
            session.add(
                ElectricalReportMotor(
                    report_id=report.id,
                    asset_id=asset.id if asset else None,
                    position=position,
                    motor_key=block.key,
                    report_name=str(data.get("nombre_informe") or block.nombre),
                    pages=block.paginas,
                    images=images,
                    data=data,
                    original_data=copy.deepcopy(data),
                )
            )
            continue
        row.position = position
        row.pages = block.paginas
        row.images = images
        row.report_name = str(data.get("nombre_informe") or block.nombre)
        if asset is not None:
            row.asset_id = asset.id
        row.original_data = copy.deepcopy(data)
        if row.edited:
            warnings.append(
                f"{row.report_name}: tiene correcciones manuales; se conservaron. "
                "Use «Restaurar datos del informe» para ver la nueva lectura."
            )
        else:
            row.data = data
        row.row_version += 1
    for leftover in existing.values():
        if leftover.edited:
            warnings.append(f"{leftover.report_name}: ya no aparece en la lectura; se conservó.")
            continue
        session.delete(leftover)
    report.title = parsed.titulo or report.title
    report.report_date = parsed.fecha_informe or report.report_date
    report.test_date = _campaign_date([b.datos for b in parsed.motores], report.report_date)
    report.page_count = parsed.total_paginas
    report.extractor = EXTRACTOR
    report.warnings = warnings
    audit.record(
        session,
        entity_type="electrical_report",
        entity_id=report.id,
        action="electrical_report_reprocessed",
        actor=actor,
        changes={"extractor": EXTRACTOR, "motors": len(parsed.motores)},
    )
    session.commit()
    session.refresh(report)
    return report


def list_for_asset(session: Session, asset_id: str) -> list[ElectricalReportMotor]:
    if session.get(Asset, asset_id) is None:
        raise ApiError(404, "asset_not_found", "No existe el motor solicitado.")
    rows = session.scalars(
        select(ElectricalReportMotor)
        .join(ElectricalReport)
        .where(ElectricalReportMotor.asset_id == asset_id)
    ).all()
    # Primero el de la prueba más reciente del motor, aunque se haya subido antes.
    return sorted(
        rows,
        key=lambda row: (
            motor_test_date(row.data) or row.report.test_date or row.report.report_date or "",
            row.report.uploaded_at,
        ),
        reverse=True,
    )


def get_result(session: Session, result_id: str) -> ElectricalReportMotor:
    result = session.get(ElectricalReportMotor, result_id)
    if result is None:
        raise ApiError(404, "result_not_found", "No existe el resultado de informe solicitado.")
    return result


def list_edits(session: Session, result_id: str) -> list[ElectricalReportEdit]:
    return list(
        session.scalars(
            select(ElectricalReportEdit)
            .where(ElectricalReportEdit.report_motor_id == result_id)
            .order_by(ElectricalReportEdit.created_at.desc())
        ).all()
    )


def _diff(before: Any, after: Any, path: str = "") -> list[tuple[str, Any, Any]]:
    if isinstance(before, dict) and isinstance(after, dict):
        out: list[tuple[str, Any, Any]] = []
        for key in sorted(set(before) | set(after)):
            out.extend(_diff(before.get(key), after.get(key), f"{path}.{key}" if path else key))
        return out
    if isinstance(before, list) and isinstance(after, list) and len(before) == len(after):
        out = []
        for i, (b, a) in enumerate(zip(before, after, strict=True)):
            out.extend(_diff(b, a, f"{path}[{i}]"))
        return out
    return [] if before == after else [(path, before, after)]


PROTECTED_KEYS = ("informe",)


def update_result(
    session: Session,
    result_id: str,
    *,
    data: dict[str, Any],
    row_version: int,
    reason: str | None,
    actor: str,
) -> ElectricalReportMotor:
    result = get_result(session, result_id)
    if result.row_version != row_version:
        raise ApiError(
            409,
            "stale_row_version",
            "Otra persona modificó estos datos. Recargue antes de guardar.",
        )
    new_data = copy.deepcopy(data)
    for key in PROTECTED_KEYS:
        if key in result.data:
            new_data[key] = result.data[key]
    changes = _diff(result.data, new_data)
    if not changes:
        return result
    for path, before, after in changes[:500]:
        session.add(
            ElectricalReportEdit(
                report_motor_id=result.id,
                path=path[:300],
                before=before,
                after=after,
                reason=(reason or None),
                actor=actor,
            )
        )
    result.data = new_data
    result.edited = _diff(result.original_data, new_data) != []
    result.row_version += 1
    audit.record(
        session,
        entity_type="electrical_report_motor",
        entity_id=result.id,
        action="electrical_report_data_corrected",
        actor=actor,
        changes={"fields": len(changes), "reason": reason},
    )
    session.commit()
    session.refresh(result)
    return result


def restore_result(session: Session, result_id: str, *, actor: str) -> ElectricalReportMotor:
    result = get_result(session, result_id)
    return update_result(
        session,
        result_id,
        data=copy.deepcopy(result.original_data),
        row_version=result.row_version,
        reason="Restaurar los datos tal como venían en el informe",
        actor=actor,
    )


def image_key(result: ElectricalReportMotor, clave: str) -> str:
    for image in result.images or []:
        if image.get("clave") == clave:
            return str(image["storage_key"])
    raise ApiError(404, "image_not_found", "El informe no trae esa imagen para este motor.")
