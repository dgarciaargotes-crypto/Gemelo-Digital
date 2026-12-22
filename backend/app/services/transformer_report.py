"""Informe en PowerPoint de la hoja de vida de un transformador auxiliar (ADR-027).

Reúne las muestras, los criterios del libro, la placa y los comentarios del
transformador para el periodo y las variables elegidas, y arma el informe con
`app.reports.transformer`. Sin variables elegidas es el «informe completo».
"""

from __future__ import annotations

from datetime import date

from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models.unit import Unit
from app.reports import transformer as pptx
from app.services import audit
from app.services import transformers as service
from app.services.transformer_catalog import BY_KEY, PARAMETERS

# Variables que se pueden pedir: las numéricas (los diagnósticos van con su grupo).
REPORTABLE: tuple[str, ...] = tuple(p.key for p in PARAMETERS if p.kind == "number")

PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

# Caracteres que Windows no admite en un nombre de archivo o que rompen la cabecera.
_UNSAFE = str.maketrans({c: "-" for c in '<>:"/\\|?*'} | {"–": "-", "—": "-"})


def _period(first: str | None, last: str | None, year_from: int | None, year_to: int | None):
    low = year_from or (int(first[:4]) if first else None)
    high = year_to or (int(last[:4]) if last else None)
    if low and high and low > high:
        raise ApiError(422, "invalid_period", "El año «desde» es posterior al año «hasta».")
    return low, high


def build_report(
    session: Session,
    transformer_id: str,
    *,
    parameters: list[str] | None,
    year_from: int | None,
    year_to: int | None,
    actor: str,
) -> tuple[bytes, str]:
    transformer = service.get_transformer(session, transformer_id)
    full = not parameters
    keys = list(REPORTABLE) if full else list(dict.fromkeys(parameters or []))
    unknown = [key for key in keys if key not in REPORTABLE]
    if unknown:
        raise ApiError(
            422, "unknown_parameter", f"Variables desconocidas: {', '.join(sorted(unknown))}."
        )
    # Orden del catálogo (el de la hoja de vida), no el de la petición.
    keys = [key for key in REPORTABLE if key in keys]

    samples = service.list_samples(session, transformer_id)
    dates = [s.sample_date for s in samples]
    low, high = _period(min(dates, default=None), max(dates, default=None), year_from, year_to)
    in_period = [
        s
        for s in samples
        if low is not None and high is not None and low <= int(s.sample_date[:4]) <= high
    ]
    if not in_period:
        raise ApiError(422, "empty_period", "No hay muestras en el periodo elegido.")

    variables = []
    for key in keys:
        param = BY_KEY[key]
        points = []
        for sample in in_period:
            value = next((v for v in sample.values if v.parameter == key), None)
            if value is not None and value.value is not None:
                points.append((sample.sample_date, sample.sequence, value.value))
        variables.append(
            pptx.Variable(
                key=key,
                label=param.label,
                unit=param.unit,
                group=param.group,
                points=points,
                criterion=pptx.criterion_for(key, transformer.criteria or []),
            )
        )

    record = service.active_import(session, transformer_id)
    unit = session.get(Unit, transformer.unit_id)
    manual = sum(1 for s in in_period if s.source == "manual")
    sources = []
    if record:
        sources.append(f"Fuente: hoja de vida «{record.original_filename}»")
    if manual:
        sources.append(
            f"{manual} {'muestra digitada' if manual == 1 else 'muestras digitadas'}"
            " en la aplicación"
        )
    period = f"Periodo {low}" if low == high else f"Periodo {low} – {high}"
    scope = (
        "Informe completo: todas las variables"
        if full
        else f"{len(keys)} {'variable elegida' if len(keys) == 1 else 'variables elegidas'}"
    )
    data = pptx.TransformerReport(
        name=transformer.name,
        unit_name=unit.name if unit else "",
        period=period,
        scope=scope,
        full=full,
        nameplate=list(transformer.nameplate or []),
        variables=variables,
        sample_count=len(in_period),
        sources=sources,
    )
    content = pptx.build(data)
    audit.record(
        session,
        entity_type="transformer",
        entity_id=transformer.id,
        action="report_generated",
        actor=actor,
        changes={
            "parameters": None if full else keys,
            "year_from": low,
            "year_to": high,
            "samples": len(in_period),
        },
    )
    session.commit()
    target = " ".join(transformer.name.translate(_UNSAFE).split())
    return content, f"Informe aceite {target} {date.today().isoformat()}.pptx"
