"""Hoja de vida de los transformadores auxiliares (ADR-027)."""

from __future__ import annotations

import hashlib
import io
import math
import uuid
from collections import Counter
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ApiError
from app.models.transformer import (
    Transformer,
    TransformerComment,
    TransformerImport,
    TransformerSample,
    TransformerValue,
)
from app.models.unit import Unit
from app.services import audit
from app.services.transformer_catalog import BY_KEY, FURAN_KEYS, INPUT_KEYS, PARAMETERS
from app.services.transformer_workbook import parse_workbook
from app.storage.base import StorageProvider, storage_key_for

ENTITY = "transformer"

# Transformadores auxiliares conocidos: uno por unidad (pedido del área, 2026-12-20).
# Sus datos de placa llegan con la hoja de vida; aquí solo se registra la identidad.
TRANSFORMER_SEEDS: tuple[dict[str, str], ...] = (
    {"code": "TX-AUX-U1", "name": "Transformador auxiliar U1", "unit": "U1"},
    {"code": "TX-AUX-U2", "name": "Transformador auxiliar U2", "unit": "U2"},
)


def seed_transformers(session: Session) -> int:
    created = 0
    for data in TRANSFORMER_SEEDS:
        if session.scalar(select(Transformer).where(Transformer.code == data["code"])):
            continue
        unit = session.scalar(select(Unit).where(Unit.code == data["unit"]))
        if unit is None:
            continue
        session.add(Transformer(unit_id=unit.id, code=data["code"], name=data["name"]))
        created += 1
    session.commit()
    return created


def list_transformers(session: Session) -> list[Transformer]:
    return list(session.scalars(select(Transformer).order_by(Transformer.code)))


def get_transformer(session: Session, transformer_id: str) -> Transformer:
    transformer = session.get(Transformer, transformer_id)
    if transformer is None:
        raise ApiError(404, "transformer_not_found", "Transformador no encontrado.")
    return transformer


def unit_code(session: Session, transformer: Transformer) -> str:
    unit = session.get(Unit, transformer.unit_id)
    return unit.code if unit else ""


def list_samples(session: Session, transformer_id: str) -> list[TransformerSample]:
    get_transformer(session, transformer_id)
    return list(
        session.scalars(
            select(TransformerSample)
            .where(TransformerSample.transformer_id == transformer_id)
            .options(selectinload(TransformerSample.values))
            .order_by(
                TransformerSample.sample_date,
                TransformerSample.sequence,
                TransformerSample.created_at,
            )
        )
    )


def active_import(session: Session, transformer_id: str) -> TransformerImport | None:
    return session.scalar(
        select(TransformerImport)
        .where(TransformerImport.transformer_id == transformer_id, TransformerImport.active)
        .order_by(TransformerImport.imported_at.desc())
    )


def import_workbook(
    session: Session,
    storage: StorageProvider,
    transformer_id: str,
    *,
    content: bytes,
    filename: str,
    actor: str,
) -> TransformerImport:
    transformer = get_transformer(session, transformer_id)
    parsed = parse_workbook(content)
    code = unit_code(session, transformer)
    if parsed.unit_number and code and f"U{parsed.unit_number}" != code:
        raise ApiError(
            422,
            "workbook_unit_mismatch",
            f"La hoja de vida es de la Unidad {parsed.unit_number} y se intentó cargar en el "
            f"{transformer.name}.",
        )
    if not parsed.samples:
        raise ApiError(
            422,
            "workbook_without_samples",
            "El libro no tiene hojas de parámetros con fechas y valores reconocibles.",
        )
    sha256 = hashlib.sha256(content).hexdigest()
    duplicate = session.scalar(
        select(TransformerImport).where(
            TransformerImport.transformer_id == transformer.id,
            TransformerImport.sha256 == sha256,
        )
    )
    if duplicate is not None:
        raise ApiError(409, "workbook_duplicate", "Este mismo archivo ya se importó.")

    import_id = str(uuid.uuid4())
    key = storage_key_for(import_id)
    stored = storage.put(io.BytesIO(content), key)
    if stored.sha256 != sha256:
        raise ApiError(500, "workbook_integrity_error", "El archivo cambió al almacenarlo.")

    previous = list(
        session.scalars(
            select(TransformerSample).where(
                TransformerSample.transformer_id == transformer.id,
                TransformerSample.source == "excel",
            )
        )
    )
    for sample in previous:
        session.delete(sample)
    for old in session.scalars(
        select(TransformerImport).where(
            TransformerImport.transformer_id == transformer.id, TransformerImport.active
        )
    ):
        old.active = False

    record = TransformerImport(
        id=import_id,
        transformer_id=transformer.id,
        original_filename=filename[:255],
        sha256=sha256,
        size_bytes=len(content),
        storage_key=key,
        workbook_title=parsed.title,
        sample_count=len(parsed.samples),
        warnings=parsed.warnings,
        sheet_comments=parsed.sheet_comments,
        notes=parsed.notes,
        active=True,
        imported_by=actor,
    )
    session.add(record)
    for item in parsed.samples:
        sample = TransformerSample(
            transformer_id=transformer.id,
            sample_date=item.sample_date,
            sequence=item.sequence,
            source="excel",
            import_id=import_id,
            comment="\n".join(item.notes) or None,
            created_by=actor,
        )
        sample.values = [
            TransformerValue(
                parameter=param,
                value=value.value,
                text=value.text,
                note=value.note,
                source_ref=value.source_ref,
            )
            for param, value in item.values.items()
        ]
        session.add(sample)
    session.flush()
    copied = copy_workbook_comments(session, record, actor=actor)
    if parsed.nameplate:
        transformer.nameplate = parsed.nameplate
    if parsed.criteria:
        transformer.criteria = parsed.criteria
    audit.record(
        session,
        entity_type=ENTITY,
        entity_id=transformer.id,
        action="workbook_imported",
        actor=actor,
        changes={
            "archivo": filename[:255],
            "sha256": sha256,
            "muestras": len(parsed.samples),
            "muestras_reemplazadas": len(previous),
            "comentarios_del_libro": copied,
        },
    )
    session.commit()
    session.refresh(record)
    return record


def _ratio_values(values: dict[str, TransformerValue]) -> list[TransformerValue]:
    """Relaciones de Rogers y Dornenburg calculadas con los gases de la muestra."""
    out = []
    for param in PARAMETERS:
        if not param.ratio:
            continue
        num, den = (values.get(k) for k in param.ratio)
        if num is None or den is None or num.value is None or den.value is None:
            continue
        label = f"{BY_KEY[param.ratio[0]].label} / {BY_KEY[param.ratio[1]].label}"
        if den.value == 0:
            out.append(
                TransformerValue(
                    parameter=param.key,
                    value=None,
                    text="No calculable (denominador 0)",
                    source_ref=f"calculado: {label}",
                )
            )
        else:
            out.append(
                TransformerValue(
                    parameter=param.key,
                    value=round(num.value / den.value, 6),
                    source_ref=f"calculado: {label}",
                )
            )
    return out


# Ecuación de Chendong (DP a partir del 2-furfural en mg/kg), tal como la cita
# Energies 2025, 18(22), 5990 (doi:10.3390/en18225990), que la valida con 5,315 mg/kg
# -> DP 224. Vale para papel kraft no mejorado térmicamente; un cambio o regeneración
# del aceite retira los furanos y deja la estimación sin sentido (ADR-027 §11).
CHENDONG_SOURCE = "ecuación de Chendong: DP = (1,51 − log10 2-FAL [mg/kg]) / 0,0035"


def chendong_dp(furfural_ppb: float) -> float | None:
    """DP estimado del papel con el 2-FAL en ppb (µg/kg); `None` si no es positivo."""
    if furfural_ppb <= 0:
        return None
    return (1.51 - math.log10(furfural_ppb / 1000)) / 0.0035


def _furan_values(values: dict[str, TransformerValue]) -> list[TransformerValue]:
    """Total de los furanos digitados y DP estimado (Chendong) de una muestra."""
    out = []
    measured = [
        (key, values[key].value)
        for key in FURAN_KEYS
        if key in values and values[key].value is not None
    ]
    if len(measured) >= 2:
        names = ", ".join(BY_KEY[key].label.split("(")[-1].rstrip(")") for key, _ in measured)
        out.append(
            TransformerValue(
                parameter="furan_total",
                value=round(sum(value for _, value in measured), 3),
                source_ref=f"calculado: suma de {names}"[:200],
            )
        )
    furfural = values.get("furan_2fal")
    if furfural is not None:
        dp = chendong_dp(furfural.value) if furfural.value is not None else None
        out.append(
            TransformerValue(
                parameter="dp_chendong",
                value=round(dp) if dp is not None else None,
                text=None if dp is not None else "No calculable (2-FAL sin valor mayor que 0)",
                source_ref=f"calculado: {CHENDONG_SOURCE}"[:200],
            )
        )
    return out


def create_manual_sample(
    session: Session, transformer_id: str, payload: dict[str, Any], *, actor: str
) -> TransformerSample:
    transformer = get_transformer(session, transformer_id)
    sample_date: date = payload["sample_date"]
    if sample_date > date.today():
        raise ApiError(422, "sample_date_future", "La fecha de la muestra no puede ser futura.")
    values: dict[str, TransformerValue] = {}
    for item in payload.get("values") or []:
        key = item["parameter"]
        if key not in INPUT_KEYS:
            raise ApiError(
                422,
                "parameter_not_allowed",
                f"«{key}» no es un dato que se digite (las relaciones se calculan).",
            )
        if key in values:
            raise ApiError(422, "parameter_repeated", f"«{BY_KEY[key].label}» está repetido.")
        value, text = item.get("value"), (item.get("text") or "").strip() or None
        if value is None and text is None:
            continue
        if value is not None and value < 0:
            raise ApiError(422, "value_negative", f"«{BY_KEY[key].label}» no puede ser negativo.")
        values[key] = TransformerValue(
            parameter=key,
            value=value,
            text=text,
            note=(item.get("note") or "").strip() or None,
            source_ref="digitado en la aplicación",
        )
    if not values:
        raise ApiError(422, "sample_without_values", "Registre al menos un dato de la prueba.")
    same_day = session.scalars(
        select(TransformerSample).where(
            TransformerSample.transformer_id == transformer.id,
            TransformerSample.sample_date == sample_date.isoformat(),
        )
    ).all()
    sample = TransformerSample(
        transformer_id=transformer.id,
        sample_date=sample_date.isoformat(),
        sequence=len(same_day),
        source="manual",
        laboratory=(payload.get("laboratory") or "").strip() or None,
        report_ref=(payload.get("report_ref") or "").strip() or None,
        comment=(payload.get("comment") or "").strip() or None,
        created_by=actor,
    )
    sample.values = [*values.values(), *_ratio_values(values), *_furan_values(values)]
    session.add(sample)
    session.flush()
    audit.record(
        session,
        entity_type=ENTITY,
        entity_id=transformer.id,
        action="sample_created",
        actor=actor,
        changes={
            "muestra": sample.id,
            "fecha": sample.sample_date,
            "datos": {k: (v.value if v.value is not None else v.text) for k, v in values.items()},
        },
    )
    session.commit()
    session.refresh(sample)
    return sample


def delete_sample(session: Session, sample_id: str, *, actor: str) -> None:
    sample = session.get(TransformerSample, sample_id)
    if sample is None:
        raise ApiError(404, "sample_not_found", "Muestra no encontrada.")
    if sample.source != "manual":
        raise ApiError(
            409,
            "sample_from_workbook",
            "Las muestras de la hoja de vida en Excel no se eliminan una a una: importe de "
            "nuevo el libro corregido.",
        )
    audit.record(
        session,
        entity_type=ENTITY,
        entity_id=sample.transformer_id,
        action="sample_deleted",
        actor=actor,
        changes={
            "muestra": sample.id,
            "fecha": sample.sample_date,
            "datos": {
                v.parameter: (v.value if v.value is not None else v.text) for v in sample.values
            },
        },
    )
    session.delete(sample)
    session.commit()


# --- Comentarios -------------------------------------------------------------

TOPICS = frozenset(p.tab for p in PARAMETERS)
_TAB_SIZE = Counter(p.tab for p in PARAMETERS)


def copy_workbook_comments(session: Session, record: TransformerImport, *, actor: str) -> int:
    """Copia los comentarios del libro como comentarios normales (pedido del usuario).

    Cada nota de celda pasa al tema de su hoja con la fecha de su muestra; los del
    área de comentarios de una hoja, con la fecha de la importación. Quedan a nombre
    de quien importa y se pueden eliminar. No se duplica un comentario igual (tema,
    fecha y texto), así que volver a importar el libro no los repite.
    """
    existing = {
        (c.topic, c.comment_date, c.body)
        for c in session.scalars(
            select(TransformerComment).where(
                TransformerComment.transformer_id == record.transformer_id
            )
        )
    }
    pending: list[tuple[str, str, str]] = []
    samples = session.scalars(
        select(TransformerSample)
        .where(TransformerSample.import_id == record.id)
        .options(selectinload(TransformerSample.values))
        .order_by(TransformerSample.sample_date, TransformerSample.sequence)
    )
    for sample in samples:
        for value in sample.values:
            param = BY_KEY.get(value.parameter)
            if not value.note or param is None:
                continue
            # En las hojas con varias relaciones se indica a cuál se refiere.
            body = f"{param.label}: {value.note}" if _TAB_SIZE[param.tab] > 1 else value.note
            pending.append((param.tab, sample.sample_date, body))
    imported_on = date.today().isoformat()
    for tab, texts in (record.sheet_comments or {}).items():
        pending.extend((tab, imported_on, text) for text in texts if text)
    added = 0
    for key in pending:
        if key in existing:
            continue
        existing.add(key)
        topic, comment_date, body = key
        session.add(
            TransformerComment(
                transformer_id=record.transformer_id,
                topic=topic,
                comment_date=comment_date,
                body=body,
                author=actor,
            )
        )
        added += 1
    return added


def list_comments(session: Session, transformer_id: str) -> list[dict[str, Any]]:
    """Comentarios de todos los temas, del más reciente al más antiguo.

    Incluye los copiados del libro al importarlo (`copy_workbook_comments`) y las
    notas de las pruebas digitadas.
    """
    get_transformer(session, transformer_id)
    items: list[dict[str, Any]] = []
    for comment in session.scalars(
        select(TransformerComment).where(TransformerComment.transformer_id == transformer_id)
    ):
        items.append(
            {
                "id": comment.id,
                "topic": comment.topic,
                "comment_date": comment.comment_date,
                "body": comment.body,
                "author": comment.author,
                "source": "app",
                "source_ref": None,
                "parameter": None,
                "deletable": True,
                "created_at": comment.created_at,
            }
        )
    # Notas digitadas con una prueba manual (se eliminan con su prueba). Las notas
    # del Excel ya están arriba: se copiaron como comentarios al importar el libro.
    for sample in list_samples(session, transformer_id):
        if sample.source != "manual":
            continue
        for value in sample.values:
            param = BY_KEY.get(value.parameter)
            if not value.note or param is None:
                continue
            items.append(
                {
                    "id": f"nota-{value.id}",
                    "topic": param.tab,
                    "comment_date": sample.sample_date,
                    "body": value.note,
                    "author": sample.created_by,
                    "source": "muestra",
                    "source_ref": None,
                    "parameter": param.label,
                    "deletable": False,
                    "created_at": sample.created_at,
                }
            )
    items.sort(key=lambda c: c["comment_date"] or "", reverse=True)
    return items


def create_comment(
    session: Session, transformer_id: str, payload: dict[str, Any], *, actor: str
) -> TransformerComment:
    get_transformer(session, transformer_id)
    topic = payload["topic"].strip()
    if topic not in TOPICS:
        raise ApiError(422, "unknown_topic", f"Tema de comentario desconocido: {topic}.")
    body = payload["body"].strip()
    if not body:
        raise ApiError(422, "empty_comment", "Escriba el comentario.")
    comment_date: date = payload["comment_date"]
    comment = TransformerComment(
        transformer_id=transformer_id,
        topic=topic,
        comment_date=comment_date.isoformat(),
        body=body,
        author=actor,
    )
    session.add(comment)
    session.flush()
    audit.record(
        session,
        entity_type=ENTITY,
        entity_id=transformer_id,
        action="comment_created",
        actor=actor,
        changes={"comentario": comment.id, "tema": topic, "fecha": comment.comment_date},
    )
    session.commit()
    session.refresh(comment)
    return comment


def delete_comment(session: Session, comment_id: str, *, actor: str) -> None:
    comment = session.get(TransformerComment, comment_id)
    if comment is None:
        raise ApiError(
            404,
            "comment_not_found",
            "Comentario no encontrado. Los comentarios del Excel no se eliminan desde la "
            "aplicación.",
        )
    audit.record(
        session,
        entity_type=ENTITY,
        entity_id=comment.transformer_id,
        action="comment_deleted",
        actor=actor,
        changes={
            "comentario": comment.id,
            "tema": comment.topic,
            "fecha": comment.comment_date,
            "texto": comment.body,
            "autor": comment.author,
        },
    )
    session.delete(comment)
    session.commit()
