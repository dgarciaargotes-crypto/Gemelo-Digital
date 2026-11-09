"""Importación controlada de motores desde CSV o XLSX.

El flujo es deliberadamente no silencioso: cada archivo se previsualiza, cada
fila conserva sus errores y duplicados, y la confirmación es todo-o-nada.
Ningún archivo se escribe en el sistema de archivos del servidor.
"""

from __future__ import annotations

import csv
import hashlib
import io
import re
import unicodedata
from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from openpyxl import Workbook, load_workbook
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import clean_text, normalize_key, normalize_search
from app.models.asset import Asset, AssetAlias
from app.models.enums import AssetStatus
from app.models.import_batch import ImportBatch, ImportRow
from app.models.unit import Unit
from app.schemas.asset import AssetCreate, AssetRead, ImportBatchRead
from app.services import assets as assets_service
from app.services import audit

MAX_PREVIEW_ROWS = 5000

TEMPLATE_COLUMNS: tuple[tuple[str, str], ...] = (
    ("clave_importacion_temporal", "Clave temporal de importación. No es un tag oficial."),
    ("unidad", "Código de unidad: U1 o U2. Obligatorio."),
    ("nombre_motor", "Nombre descriptivo del motor. Obligatorio."),
    ("familia_equipo", "Familia o tipo de equipo."),
    ("tag_oficial_planta", "Tag oficial de planta, solo si está verificado."),
    ("fabricante", "Fabricante del motor, solo si está verificado."),
    ("modelo", "Modelo del motor, solo si está verificado."),
    ("numero_serie", "Número de serie, solo si está verificado."),
    ("anio_fabricacion", "Año de fabricación (1900 o posterior)."),
    ("tension_nominal_v", "Tensión nominal en voltios. Solo dato verificado."),
    ("potencia_kw", "Potencia nominal en kW. Solo dato verificado."),
    ("corriente_nominal_a", "Corriente nominal en amperios. Solo dato verificado."),
    ("frecuencia_hz", "Frecuencia nominal en Hz. Solo dato verificado."),
    ("velocidad_nominal_rpm", "Velocidad nominal en rpm. Solo dato verificado."),
    ("factor_potencia", "Factor de potencia entre 0 y 1."),
    ("ubicacion", "Ubicación física verificada."),
    ("estado", "EN SERVICIO, FUERA DE SERVICIO, MANTENIMIENTO, RESERVA o vacío."),
    ("descripcion", "Descripción técnica adicional."),
    ("observaciones", "Notas de la fila o de la fuente."),
    ("estado_verificacion", "Informativo. La importación siempre deja la verificación pendiente."),
)

HEADER_ALIASES: dict[str, str] = {
    "clave_importacion_temporal": "import_key",
    "clave_importacion": "import_key",
    "clave": "import_key",
    "import_key": "import_key",
    "unidad": "unit_code",
    "unit": "unit_code",
    "unit_code": "unit_code",
    "nombre_motor": "name",
    "nombre": "name",
    "name": "name",
    "familia_equipo": "equipment_family",
    "familia": "equipment_family",
    "equipment_family": "equipment_family",
    "tag_oficial_planta": "plant_tag",
    "tag_oficial": "plant_tag",
    "tag": "plant_tag",
    "plant_tag": "plant_tag",
    "fabricante": "manufacturer",
    "manufacturer": "manufacturer",
    "modelo": "model",
    "model": "model",
    "numero_serie": "serial_number",
    "serial": "serial_number",
    "serial_number": "serial_number",
    "anio_fabricacion": "manufacturing_year",
    "ano_fabricacion": "manufacturing_year",
    "manufacturing_year": "manufacturing_year",
    "tension_nominal_v": "rated_voltage_v",
    "tension_v": "rated_voltage_v",
    "rated_voltage_v": "rated_voltage_v",
    "potencia_kw": "rated_power_kw",
    "potencia": "rated_power_kw",
    "rated_power_kw": "rated_power_kw",
    "corriente_nominal_a": "rated_current_a",
    "corriente_a": "rated_current_a",
    "rated_current_a": "rated_current_a",
    "frecuencia_hz": "frequency_hz",
    "frequency_hz": "frequency_hz",
    "velocidad_nominal_rpm": "rated_speed_rpm",
    "velocidad_rpm": "rated_speed_rpm",
    "rated_speed_rpm": "rated_speed_rpm",
    "factor_potencia": "power_factor",
    "power_factor": "power_factor",
    "ubicacion": "location",
    "location": "location",
    "estado": "status",
    "status": "status",
    "descripcion": "description",
    "description": "description",
    "observaciones": "notes",
    "notas": "notes",
    "notes": "notes",
    "estado_verificacion": "verification_status_input",
    "verification_status": "verification_status_input",
}

REQUIRED_FIELDS = ("unit_code", "name")

STATUS_MAP = {
    "EN SERVICIO": AssetStatus.IN_SERVICE.value,
    "EN_SERVICIO": AssetStatus.IN_SERVICE.value,
    "INSERVICE": AssetStatus.IN_SERVICE.value,
    "FUERA DE SERVICIO": AssetStatus.OUT_OF_SERVICE.value,
    "FUERA_DE_SERVICIO": AssetStatus.OUT_OF_SERVICE.value,
    "MANTENIMIENTO": AssetStatus.MAINTENANCE.value,
    "RESERVA": AssetStatus.RESERVE.value,
    "NO REGISTRADO": None,
    "SIN REGISTRO": None,
    "": None,
}

DECIMAL_FIELDS = (
    "rated_power_kw",
    "rated_voltage_v",
    "rated_current_a",
    "frequency_hz",
    "rated_speed_rpm",
    "power_factor",
)

TEXT_LIMITS = {
    "name": 200,
    "equipment_family": 160,
    "plant_tag": 120,
    "manufacturer": 160,
    "model": 160,
    "serial_number": 160,
    "location": 200,
    "description": 4000,
    "notes": 4000,
}


@dataclass
class ParsedFile:
    rows: list[dict[str, Any]]
    warnings: list[str] = field(default_factory=list)
    columns: dict[str, str] = field(default_factory=dict)
    sheet_name: str | None = None


@dataclass
class DuplicateContext:
    units: dict[str, Unit]
    import_keys: dict[str, str]
    plant_tags: dict[str, str]
    serials: dict[tuple[str, str, str], str]
    # Alias y claves de importación de motores no retirados: un tag no puede repetirlos.
    other_identifiers: dict[str, str] = field(default_factory=dict)


@dataclass
class NormalizedRow:
    values: dict[str, Any]
    import_key: str | None
    errors: list[dict[str, Any]]
    duplicate_kind: str | None = None
    duplicate_asset_id: str | None = None


def _normalize_header(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    plain = "".join(character for character in decomposed if not unicodedata.combining(character))
    cleaned = re.sub(r"[^a-z0-9]+", "_", plain.strip().lower()).strip("_")
    return cleaned


def _decode_text(content: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ApiError(
        422,
        "invalid_encoding",
        "No fue posible leer el archivo. Guarde el CSV en UTF-8 o CP1252.",
    )


def _split_csv(text: str) -> list[list[str]]:
    sample = text[:8192]
    delimiter = ";"
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=";,\t")
        delimiter = dialect.delimiter
    except csv.Error:
        header_line = sample.splitlines()[0] if sample.splitlines() else ""
        if header_line.count(",") > header_line.count(";"):
            delimiter = ","
        elif "\t" in header_line:
            delimiter = "\t"
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    return [row for row in reader]


def _header_map(header_row: list[str], warnings: list[str]) -> dict[str, str]:
    mapping: dict[str, str] = {}
    unknown: list[str] = []
    for _index, header in enumerate(header_row):
        normalized = _normalize_header(header)
        if not normalized:
            continue
        canonical = HEADER_ALIASES.get(normalized)
        if canonical is None:
            unknown.append(str(header).strip())
            continue
        if canonical in mapping:
            raise ApiError(
                422,
                "duplicate_columns",
                f"La columna «{header}» está repetida en el encabezado.",
            )
        mapping[header] = canonical
    if unknown:
        warnings.append(
            "Columnas no reconocidas (se ignoran): " + ", ".join(sorted(unknown)) + "."
        )
    missing = [field for field in REQUIRED_FIELDS if field not in mapping.values()]
    if missing:
        labels = {"unit_code": "unidad", "name": "nombre_motor"}
        raise ApiError(
            422,
            "missing_columns",
            "Faltan columnas obligatorias en el archivo.",
            [
                {"field": field, "message": f"Falta la columna {labels[field]}."}
                for field in missing
            ],
        )
    return mapping


def _build_rows(
    matrix: list[list[str]], *, sheet_name: str | None, warnings: list[str]
) -> ParsedFile:
    if not matrix:
        raise ApiError(422, "empty_file", "El archivo no contiene filas.")
    header_index = next(
        (index for index, row in enumerate(matrix) if any(str(cell).strip() for cell in row)),
        None,
    )
    if header_index is None:
        raise ApiError(422, "empty_file", "El archivo no contiene un encabezado válido.")
    mapping = _header_map([str(cell) for cell in matrix[header_index]], warnings)
    reverse = {canonical: header for header, canonical in mapping.items()}

    rows: list[dict[str, Any]] = []
    for offset, raw_row in enumerate(matrix[header_index + 1 :], start=header_index + 2):
        if not any(str(cell).strip() for cell in raw_row):
            continue
        record: dict[str, Any] = {}
        for canonical, header in reverse.items():
            try:
                column_index = [str(cell) for cell in matrix[header_index]].index(header)
            except ValueError:  # pragma: no cover - defensive
                continue
            value = raw_row[column_index] if column_index < len(raw_row) else ""
            record[canonical] = str(value).strip() if value is not None else ""
        record["_row_number"] = offset
        rows.append(record)
    if not rows:
        raise ApiError(422, "no_data_rows", "El archivo no contiene filas de datos.")
    return ParsedFile(rows=rows, warnings=warnings, columns=mapping, sheet_name=sheet_name)


def parse_tabular_file(content: bytes, filename: str) -> ParsedFile:
    """Convierte CSV o XLSX en filas canónicas sin tocar la base de datos."""

    if not content:
        raise ApiError(422, "empty_file", "El archivo está vacío.")
    suffix = Path(filename).suffix.lower()
    warnings: list[str] = []

    if suffix in {".xlsx", ".xlsm"}:
        try:
            workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        except Exception as exc:  # noqa: BLE001 - se traduce a error de usuario
            raise ApiError(
                422,
                "invalid_workbook",
                "No fue posible leer el libro XLSX. Verifique que no esté dañado.",
            ) from exc
        try:
            sheet = workbook.active
            matrix: list[list[str]] = []
            for row in sheet.iter_rows(values_only=True):
                matrix.append(["" if value is None else str(value) for value in row])
            return _build_rows(matrix, sheet_name=sheet.title, warnings=warnings)
        finally:
            workbook.close()

    if suffix in {".csv", ".txt", ""}:
        text = _decode_text(content)
        matrix = _split_csv(text)
        return _build_rows(matrix, sheet_name=None, warnings=warnings)

    raise ApiError(
        415,
        "unsupported_file_type",
        "Formato no soportado. Cargue un archivo .csv o .xlsx.",
    )


def _clean_cell(value: Any) -> str | None:
    if value is None:
        return None
    text = clean_text(str(value))
    return text or None


def _parse_decimal(value: Any) -> Decimal | None:
    text = _clean_cell(value)
    if text is None:
        return None
    compact = text.replace(" ", "").replace("\u00a0", "")
    if compact.count(",") and compact.count("."):
        if compact.rfind(",") > compact.rfind("."):
            compact = compact.replace(".", "").replace(",", ".")
        else:
            compact = compact.replace(",", "")
    elif "," in compact:
        compact = compact.replace(",", ".")
    try:
        return Decimal(compact)
    except InvalidOperation as exc:
        raise ValueError("El valor numérico no es válido.") from exc


def _parse_int(value: Any) -> int | None:
    text = _clean_cell(value)
    if text is None:
        return None
    try:
        number = Decimal(text.replace(",", "."))
    except InvalidOperation as exc:
        raise ValueError("El valor entero no es válido.") from exc
    if number != number.to_integral_value():
        raise ValueError("El valor debe ser un número entero.")
    return int(number)


def _normalize_status(value: Any) -> str | None:
    text = _clean_cell(value)
    if text is None:
        return None
    key = normalize_search(text).upper().replace("_", " ")
    if key not in STATUS_MAP:
        raise ValueError(
            "Estado no reconocido. Use EN SERVICIO, FUERA DE SERVICIO, "
            "MANTENIMIENTO o RESERVA."
        )
    return STATUS_MAP[key]


def _normalize_row(raw: dict[str, Any], units: dict[str, Unit]) -> NormalizedRow:
    errors: list[dict[str, Any]] = []

    def add_error(field: str, code: str, message: str) -> None:
        errors.append({"field": field, "code": code, "message": message})

    unit_code = (_clean_cell(raw.get("unit_code")) or "").upper()
    unit = units.get(unit_code)
    if not unit_code:
        add_error("unidad", "required", "La unidad es obligatoria.")
    elif unit is None:
        add_error("unidad", "unknown_unit", f"La unidad {unit_code} no está registrada.")

    name = _clean_cell(raw.get("name"))
    if not name:
        add_error("nombre_motor", "required", "El nombre del motor es obligatorio.")
    elif len(name) < 2:
        add_error("nombre_motor", "too_short", "El nombre debe tener al menos 2 caracteres.")

    values: dict[str, Any] = {
        "unit_code": unit_code,
        "name": name,
        "equipment_family": _clean_cell(raw.get("equipment_family")),
        "plant_tag": _clean_cell(raw.get("plant_tag")),
        "manufacturer": _clean_cell(raw.get("manufacturer")),
        "model": _clean_cell(raw.get("model")),
        "serial_number": _clean_cell(raw.get("serial_number")),
        "location": _clean_cell(raw.get("location")),
        "description": _clean_cell(raw.get("description")),
        "notes": _clean_cell(raw.get("notes")),
        "manufacturing_year": None,
        "status": None,
        "rated_power_kw": None,
        "rated_voltage_v": None,
        "rated_current_a": None,
        "frequency_hz": None,
        "rated_speed_rpm": None,
        "power_factor": None,
    }

    for field_name, limit in TEXT_LIMITS.items():
        value = values.get(field_name)
        if value is not None and len(value) > limit:
            add_error(field_name, "too_long", f"El valor supera {limit} caracteres.")

    try:
        values["manufacturing_year"] = _parse_int(raw.get("manufacturing_year"))
    except ValueError as exc:
        add_error("anio_fabricacion", "invalid_integer", str(exc))

    for field_name in DECIMAL_FIELDS:
        try:
            values[field_name] = _parse_decimal(raw.get(field_name))
        except ValueError as exc:
            label = {
                "rated_power_kw": "potencia_kw",
                "rated_voltage_v": "tension_nominal_v",
                "rated_current_a": "corriente_nominal_a",
                "frequency_hz": "frecuencia_hz",
                "rated_speed_rpm": "velocidad_nominal_rpm",
                "power_factor": "factor_potencia",
            }[field_name]
            add_error(label, "invalid_number", str(exc))

    try:
        values["status"] = _normalize_status(raw.get("status"))
    except ValueError as exc:
        add_error("estado", "invalid_status", str(exc))

    if values["manufacturing_year"] is not None and values["manufacturing_year"] < 1900:
        add_error("anio_fabricacion", "out_of_range", "El año debe ser 1900 o posterior.")
    if values["manufacturing_year"] is not None and values["manufacturing_year"] > 2100:
        add_error("anio_fabricacion", "out_of_range", "El año no puede superar 2100.")

    for field_name in DECIMAL_FIELDS:
        value = values[field_name]
        if value is None:
            continue
        if value <= 0:
            add_error(field_name, "out_of_range", "El valor debe ser mayor que cero.")
        if field_name == "power_factor" and value > 1:
            add_error("factor_potencia", "out_of_range", "El factor de potencia debe ser ≤ 1.")

    if values["status"] == AssetStatus.RETIRED.value:
        add_error(
            "estado",
            "retired_not_importable",
            "Un motor no puede importarse como retirado. Use la acción de retiro.",
        )

    import_key = normalize_key(_clean_cell(raw.get("import_key")))

    # Una validación Pydantic final garantiza que la API y la importación
    # compartan exactamente las mismas reglas de dominio.
    if not errors:
        try:
            AssetCreate(**{key: value for key, value in values.items() if key != "import_key"})
        except Exception as exc:  # noqa: BLE001 - se convierte en error de fila
            add_error("fila", "invalid_payload", f"La fila no cumple las reglas: {exc}")

    return NormalizedRow(values=values, import_key=import_key, errors=errors)


def _load_duplicate_context(session: Session) -> DuplicateContext:
    units = {unit.code.upper(): unit for unit in session.scalars(select(Unit)).all()}
    import_keys = {
        row[1]: row[0]
        for row in session.execute(
            select(Asset.id, Asset.import_key).where(Asset.import_key.is_not(None))
        ).all()
    }
    plant_tags = {
        row[1]: row[0]
        for row in session.execute(
            select(Asset.id, Asset.plant_tag_key).where(
                Asset.plant_tag_key.is_not(None), Asset.retired_at.is_(None)
            )
        ).all()
    }
    other_identifiers = {
        row[1]: row[0]
        for row in session.execute(
            select(Asset.id, Asset.import_key).where(
                Asset.import_key.is_not(None), Asset.retired_at.is_(None)
            )
        ).all()
    }
    other_identifiers.update(
        {
            row[1]: row[0]
            for row in session.execute(
                select(Asset.id, AssetAlias.normalized_value)
                .join(AssetAlias, AssetAlias.asset_id == Asset.id)
                .where(Asset.retired_at.is_(None), AssetAlias.status != "rejected")
            ).all()
        }
    )
    serials: dict[tuple[str, str, str], str] = {}
    for asset_id, manufacturer, model, serial in session.execute(
        select(Asset.id, Asset.manufacturer, Asset.model, Asset.serial_number).where(
            Asset.retired_at.is_(None),
            Asset.serial_number.is_not(None),
            Asset.manufacturer.is_not(None),
        )
    ).all():
        key = (
            normalize_search(manufacturer),
            normalize_search(model or ""),
            normalize_search(serial),
        )
        serials[key] = asset_id
    return DuplicateContext(
        units=units,
        import_keys=import_keys,
        plant_tags=plant_tags,
        serials=serials,
        other_identifiers=other_identifiers,
    )


def _serial_key(values: dict[str, Any]) -> tuple[str, str, str] | None:
    if not values.get("serial_number") or not values.get("manufacturer"):
        return None
    return (
        normalize_search(values["manufacturer"]),
        normalize_search(values.get("model") or ""),
        normalize_search(values["serial_number"]),
    )


def _duplicate_for(
    normalized: dict[str, Any],
    import_key: str | None,
    context: DuplicateContext,
    seen_import_keys: dict[str, int],
    seen_plant_tags: dict[str, int],
    seen_serials: dict[tuple[str, str, str], int],
) -> tuple[str | None, str | None, str | None]:
    if import_key:
        if import_key in context.import_keys:
            return "import_key_db", context.import_keys[import_key], "clave de importación"
        if import_key in seen_import_keys:
            return "import_key_file", None, "clave de importación repetida en el archivo"
    plant_tag_key = normalize_key(normalized.get("plant_tag"))
    if plant_tag_key:
        if plant_tag_key in context.plant_tags:
            return "plant_tag_db", context.plant_tags[plant_tag_key], "tag oficial de planta"
        if plant_tag_key in context.other_identifiers:
            return (
                "plant_tag_alias_db",
                context.other_identifiers[plant_tag_key],
                "alias o clave de importación de otro motor",
            )
        if plant_tag_key in seen_plant_tags:
            return "plant_tag_file", None, "tag oficial repetido en el archivo"
    serial_key = _serial_key(normalized)
    if serial_key:
        if serial_key in context.serials:
            return "serial_db", context.serials[serial_key], "fabricante, modelo y serie"
        if serial_key in seen_serials:
            return "serial_file", None, "fabricante, modelo y serie repetidos en el archivo"
    return None, None, None


def _row_duplicate_message(kind: str | None, label: str | None) -> str | None:
    if not kind:
        return None
    scope = "la base de datos" if kind.endswith("_db") else "el archivo"
    return f"Coincide con {label or 'otro registro'} ya presente en {scope}."


def _validate_row(
    raw: dict[str, Any],
    context: DuplicateContext,
    seen_import_keys: dict[str, int],
    seen_plant_tags: dict[str, int],
    seen_serials: dict[tuple[str, str, str], int],
    row_number: int,
) -> NormalizedRow:
    result = _normalize_row(raw, context.units)
    if result.errors:
        return result
    kind, asset_id, label = _duplicate_for(
        result.values,
        result.import_key,
        context,
        seen_import_keys,
        seen_plant_tags,
        seen_serials,
    )
    result.duplicate_kind = kind
    result.duplicate_asset_id = asset_id
    if kind:
        result.errors.append(
            {
                "field": "fila",
                "code": "duplicate",
                "message": _row_duplicate_message(kind, label) or "Fila duplicada.",
            }
        )
    return result


def _sync_counts(batch: ImportBatch) -> None:
    batch.total_rows = len(batch.rows)
    batch.valid_rows = sum(1 for row in batch.rows if row.status == "valid")
    batch.invalid_rows = sum(1 for row in batch.rows if row.status == "invalid")
    batch.duplicate_rows = sum(1 for row in batch.rows if row.status == "duplicate")
    batch.imported_rows = sum(1 for row in batch.rows if row.status == "imported")
    batch.excluded_rows = sum(1 for row in batch.rows if not row.include)


def revalidate_batch(session: Session, batch: ImportBatch) -> None:
    context = _load_duplicate_context(session)
    seen_import_keys: dict[str, int] = {}
    seen_plant_tags: dict[str, int] = {}
    seen_serials: dict[tuple[str, str, str], int] = {}
    verification_seen = False

    for row in sorted(batch.rows, key=lambda item: item.row_number):
        raw = dict(row.raw_data or {})
        if (raw.get("verification_status_input") or "").strip():
            verification_seen = True
        previous_status = row.status
        include_intent = bool(row.include)
        result = _normalize_row(raw, context.units)

        if result.errors:
            status = "invalid"
            include = False
        else:
            kind, asset_id, label = _duplicate_for(
                result.values,
                result.import_key,
                context,
                seen_import_keys,
                seen_plant_tags,
                seen_serials,
            )
            if kind:
                status = "duplicate"
                include = False
                result.duplicate_kind = kind
                result.duplicate_asset_id = asset_id
                result.errors.append(
                    {
                        "field": "fila",
                        "code": "duplicate",
                        "message": _row_duplicate_message(kind, label) or "Fila duplicada.",
                    }
                )
            else:
                status = "valid"
                if previous_status in {"invalid", "duplicate"}:
                    include = True
                else:
                    include = include_intent

        row.status = status
        row.include = include
        # Los Decimal se guardan como texto exacto: la columna es JSON y no
        # debe perder precisión al convertirse a float.
        row.normalized_data = {
            **{
                key: str(value) if isinstance(value, Decimal) else value
                for key, value in result.values.items()
            },
            "import_key": result.import_key,
        }
        row.errors = result.errors
        row.duplicate_kind = result.duplicate_kind
        row.duplicate_asset_id = result.duplicate_asset_id

        if status == "valid" and include:
            if result.import_key:
                seen_import_keys[result.import_key] = row.row_number
            plant_tag_key = normalize_key(result.values.get("plant_tag"))
            if plant_tag_key:
                seen_plant_tags[plant_tag_key] = row.row_number
            serial_key = _serial_key(result.values)
            if serial_key:
                seen_serials[serial_key] = row.row_number

    warnings = list(batch.warnings or [])
    if verification_seen:
        note = (
            "La columna estado_verificacion es informativa: todos los motores "
            "importados quedan con verificación pendiente."
        )
        if note not in warnings:
            warnings.append(note)
    batch.warnings = warnings
    _sync_counts(batch)


def create_batch(
    session: Session,
    *,
    content: bytes,
    filename: str,
    content_type: str | None,
    actor: str,
    max_bytes: int,
    max_rows: int,
) -> ImportBatch:
    if len(content) > max_bytes:
        raise ApiError(
            413,
            "file_too_large",
            f"El archivo supera el límite de {max_bytes // (1024 * 1024)} MB.",
        )
    safe_name = Path(filename or "importacion").name[:255]
    parsed = parse_tabular_file(content, safe_name)
    if len(parsed.rows) > max_rows:
        raise ApiError(
            413,
            "too_many_rows",
            f"El archivo supera el límite de {max_rows} filas de datos.",
        )

    warnings = list(parsed.warnings)
    if parsed.sheet_name:
        warnings.append(f"Hoja procesada: {parsed.sheet_name}.")
    digest = hashlib.sha256(content).hexdigest()
    previous = session.scalar(
        select(ImportBatch)
        .where(ImportBatch.file_sha256 == digest, ImportBatch.status == "confirmed")
        .limit(1)
    )
    if previous is not None:
        warnings.append(
            "Este mismo archivo ya fue confirmado en una importación anterior. "
            "Las filas se marcarán como duplicadas si sus claves ya existen."
        )

    batch = ImportBatch(
        original_filename=safe_name,
        file_sha256=digest,
        size_bytes=len(content),
        content_type=content_type,
        status="preview_ready",
        warnings=warnings,
        created_by=actor,
        summary={"columns": parsed.columns, "source_rows": len(parsed.rows)},
    )
    session.add(batch)
    session.flush()

    for raw in parsed.rows:
        row_number = int(raw.get("_row_number", 0))
        raw_data = {key: value for key, value in raw.items() if not key.startswith("_")}
        row = ImportRow(
            batch_id=batch.id,
            row_number=row_number,
            sheet_name=parsed.sheet_name,
            raw_data=raw_data,
            normalized_data=None,
            status="valid",
            include=True,
            errors=[],
        )
        session.add(row)
    session.flush()
    session.refresh(batch)
    revalidate_batch(session, batch)
    audit.record(
        session,
        entity_type="import_batch",
        entity_id=batch.id,
        action="import_previewed",
        actor=actor,
        changes={
            "filename": safe_name,
            "sha256": digest,
            "total_rows": batch.total_rows,
            "valid_rows": batch.valid_rows,
            "invalid_rows": batch.invalid_rows,
            "duplicate_rows": batch.duplicate_rows,
        },
    )
    session.commit()
    session.refresh(batch)
    return batch


def get_batch_or_404(session: Session, batch_id: str) -> ImportBatch:
    batch = session.get(ImportBatch, batch_id)
    if batch is None:
        raise ApiError(404, "import_batch_not_found", "El lote de importación no existe.")
    return batch


def update_row(
    session: Session,
    batch_id: str,
    row_id: str,
    *,
    include: bool | None,
    values: dict[str, Any] | None,
    actor: str,
) -> ImportBatch:
    batch = get_batch_or_404(session, batch_id)
    if batch.status != "preview_ready":
        raise ApiError(
            409,
            "import_batch_closed",
            "El lote ya no está en previsualización y no puede modificarse.",
        )
    row = session.scalar(
        select(ImportRow).where(ImportRow.id == row_id, ImportRow.batch_id == batch.id)
    )
    if row is None:
        raise ApiError(404, "import_row_not_found", "La fila de importación no existe.")

    if values:
        allowed = {
            "import_key",
            "unit_code",
            "name",
            "equipment_family",
            "plant_tag",
            "manufacturer",
            "model",
            "serial_number",
            "manufacturing_year",
            "rated_power_kw",
            "rated_voltage_v",
            "rated_current_a",
            "frequency_hz",
            "rated_speed_rpm",
            "power_factor",
            "location",
            "status",
            "description",
            "notes",
            "verification_status_input",
        }
        unknown = sorted(set(values) - allowed)
        if unknown:
            raise ApiError(
                422,
                "invalid_import_field",
                "La fila contiene campos no editables.",
                [{"field": field, "message": "Campo no permitido."} for field in unknown],
            )
        merged = dict(row.raw_data or {})
        for key, value in values.items():
            merged[key] = "" if value is None else str(value)
        row.raw_data = merged
    if include is not None:
        row.include = include

    revalidate_batch(session, batch)
    audit.record(
        session,
        entity_type="import_batch",
        entity_id=batch.id,
        action="import_row_updated",
        actor=actor,
        changes={"row_number": row.row_number, "include": row.include, "values": values},
    )
    session.commit()
    session.refresh(batch)
    return batch


def cancel_batch(session: Session, batch_id: str, *, actor: str) -> ImportBatch:
    batch = get_batch_or_404(session, batch_id)
    if batch.status == "confirmed":
        raise ApiError(409, "import_batch_closed", "Un lote confirmado no puede cancelarse.")
    batch.status = "cancelled"
    audit.record(
        session,
        entity_type="import_batch",
        entity_id=batch.id,
        action="import_cancelled",
        actor=actor,
    )
    session.commit()
    session.refresh(batch)
    return batch


def _payload_from_row(row: ImportRow) -> tuple[AssetCreate, str | None]:
    normalized = row.normalized_data or {}
    import_key = normalized.get("import_key")
    payload_values = {key: value for key, value in normalized.items() if key != "import_key"}
    if payload_values.get("status") is not None:
        payload_values["status"] = AssetStatus(payload_values["status"])
    return AssetCreate(**payload_values), import_key


def confirm_batch(
    session: Session, batch_id: str, *, actor: str
) -> tuple[ImportBatch, list[Asset]]:
    batch = get_batch_or_404(session, batch_id)
    if batch.status == "confirmed":
        raise ApiError(409, "import_batch_confirmed", "El lote ya fue confirmado.")
    if batch.status != "preview_ready":
        raise ApiError(409, "import_batch_closed", "El lote no está disponible para confirmar.")

    # Las filas que el usuario aprobó en la previsualización no pueden quedar
    # excluidas en silencio si la base cambió entretanto: se bloquea todo el lote.
    intended_ids = {row.id for row in batch.rows if row.include}
    revalidate_batch(session, batch)
    included = [row for row in batch.rows if row.include]
    blocked = [
        row for row in batch.rows if row.id in intended_ids and row.status != "valid"
    ]
    if blocked:
        session.commit()
        raise ApiError(
            409,
            "import_has_blocking_rows",
            "No se puede confirmar: hay filas incluidas con errores o duplicados.",
            [
                {
                    "row_number": row.row_number,
                    "status": row.status,
                    "errors": row.errors,
                }
                for row in blocked[:50]
            ],
        )
    if not included:
        raise ApiError(
            409,
            "import_without_rows",
            "No hay filas seleccionadas para importar.",
        )

    created: list[Asset] = []
    try:
        for row in included:
            payload, import_key = _payload_from_row(row)
            asset = assets_service._apply_create(  # noqa: SLF001 - transacción única
                session, payload, import_key=import_key
            )
            row.status = "imported"
            row.asset_id = asset.id
            created.append(asset)
            audit.record(
                session,
                entity_type="asset",
                entity_id=asset.id,
                action="asset_imported",
                actor=actor,
                changes={"batch_id": batch.id, "row_number": row.row_number},
            )

        batch.status = "confirmed"
        batch.confirmed_at = datetime.now(UTC)
        batch.imported_rows = len(created)
        batch.excluded_rows = sum(1 for row in batch.rows if not row.include)
        batch.summary = {
            **(batch.summary or {}),
            "created_asset_ids": [asset.id for asset in created],
        }
        _sync_counts(batch)
        audit.record(
            session,
            entity_type="import_batch",
            entity_id=batch.id,
            action="import_confirmed",
            actor=actor,
            changes={
                "created": len(created),
                "excluded": batch.excluded_rows,
                "filename": batch.original_filename,
            },
        )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        failed = get_batch_or_404(session, batch_id)
        failed.status = "failed"
        failed.summary = {
            **(failed.summary or {}),
            "error": "conflict",
            "message": "La confirmación se revirtió por un conflicto de identidad.",
        }
        session.commit()
        raise ApiError(
            409,
            "import_conflict",
            "La importación se revirtió completa por un conflicto de identidad. "
            "Revise los duplicados e intente de nuevo.",
        ) from exc
    except ApiError:
        session.rollback()
        raise

    session.refresh(batch)
    return batch, created


def batch_read(session: Session, batch: ImportBatch) -> ImportBatchRead:
    _ = batch.rows
    return ImportBatchRead.model_validate(batch)


def created_assets_read(created: list[Asset]) -> list[AssetRead]:
    return [AssetRead.model_validate(asset) for asset in created]


def template_csv() -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    writer.writerow([column for column, _ in TEMPLATE_COLUMNS])
    # El BOM permite abrir la plantilla con acentos correctos en Excel.
    return ("\ufeff" + buffer.getvalue()).encode("utf-8")


def template_xlsx() -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Motores"
    sheet.append([column for column, _ in TEMPLATE_COLUMNS])
    instructions = workbook.create_sheet("Instrucciones")
    instructions.append(["Columna", "Descripción"])
    for column, description in TEMPLATE_COLUMNS:
        instructions.append([column, description])
    instructions.append([])
    instructions.append(
        [
            "Reglas",
            "Use una fila por motor. Las columnas unidad y nombre_motor son obligatorias. "
            "No invente tags, series ni datos técnicos. La confirmación es todo-o-nada.",
        ]
    )
    for column_cells in sheet.columns:
        width = min(48, max(14, len(str(column_cells[0].value or "")) + 4))
        sheet.column_dimensions[column_cells[0].column_letter].width = width
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
