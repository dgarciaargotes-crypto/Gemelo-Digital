"""Lector de JPEG/PNG para termografía: EXIF, XMP, IPTC y bloques de fabricante.

Estados (docs/THERMOGRAPHY_RJPEG.md §2):
- `common_image`: imagen sin datos térmicos reconocibles. Se trata solo como imagen.
- `radiometric_detected_not_decoded`: hay un bloque radiométrico de un fabricante
  conocido, pero no existe un decodificador validado. No se calculan temperaturas.
- `radiometric_decoded`: reservado para un decodificador validado contra el software
  oficial. Ningún adaptador lo produce todavía.
- `unknown_format`: el archivo no se pudo interpretar como JPEG o PNG.

Los adaptadores de fabricante solo proponen campos cuya posición se haya
corroborado; todo lo propuesto es un borrador que requiere revisión humana.
"""

from __future__ import annotations

import re
import struct
from dataclasses import dataclass, field
from typing import Any

READER_VERSION = "lector-termico 1.0 (2026-11-08)"

EXTRACTION_STATUSES = (
    "common_image",
    "radiometric_detected_not_decoded",
    "radiometric_decoded",
    "unknown_format",
)

_EXIF_TAGS = {
    0x010F: "make",
    0x0110: "model",
    0x0131: "software",
    0x0132: "datetime",
    0x9003: "datetime_original",
    0x9004: "datetime_digitized",
    0xA002: "pixel_x",
    0xA003: "pixel_y",
    0xA431: "body_serial",
}
_TYPE_SIZE = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8, 11: 4, 12: 8}
_PRINTABLE = re.compile(rb"[\x20-\x7e]{4,}")


@dataclass
class ExtractionCandidate:
    """Valor propuesto para revisión. `target` indica dónde se guardaría al aceptarlo."""

    field: str
    label: str
    value: str
    unit: str | None
    target: str
    source_locator: str
    confidence: str
    note: str | None = None


@dataclass
class ThermalReading:
    status: str
    image_format: str
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    captured_at: str | None = None
    width: int | None = None
    height: int | None = None
    thermal_width: int | None = None
    thermal_height: int | None = None
    decoder: str = READER_VERSION
    notes: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    candidates: list[ExtractionCandidate] = field(default_factory=list)


# --- JPEG ------------------------------------------------------------------------


def _jpeg_segments(data: bytes) -> tuple[list[tuple[int, bytes]], int | None]:
    """Segmentos APPn/COM/SOF hasta el inicio de los datos (SOS) y fin del JPEG."""

    segments: list[tuple[int, bytes]] = []
    index = 2
    end_of_image = None
    while index + 4 <= len(data):
        if data[index] != 0xFF:
            break
        marker = data[index + 1]
        if marker == 0xD9:
            end_of_image = index + 2
            break
        if marker == 0x01 or 0xD0 <= marker <= 0xD7:
            index += 2
            continue
        length = struct.unpack(">H", data[index + 2 : index + 4])[0]
        segments.append((marker, data[index + 4 : index + 2 + length]))
        if marker == 0xDA:
            # Los datos comprimidos terminan en el primer FFD9 sin byte de relleno.
            found = data.find(b"\xff\xd9", index + 2 + length)
            end_of_image = found + 2 if found >= 0 else None
            break
        index += 2 + length
    return segments, end_of_image


def _text(raw: bytes) -> str:
    """EXIF declara ASCII, pero muchas cámaras escriben UTF-8."""

    try:
        return raw.decode("utf-8").strip()
    except UnicodeDecodeError:
        return raw.decode("latin-1").strip()


def _parse_exif(payload: bytes) -> dict[str, Any]:
    tiff = payload[6:]
    if len(tiff) < 8 or tiff[:2] not in (b"II", b"MM"):
        return {}
    order = "<" if tiff[:2] == b"II" else ">"
    result: dict[str, Any] = {}

    def walk(offset: int, depth: int = 0) -> None:
        if depth > 3 or offset + 2 > len(tiff):
            return
        count = struct.unpack(order + "H", tiff[offset : offset + 2])[0]
        for position in range(count):
            entry = tiff[offset + 2 + 12 * position : offset + 14 + 12 * position]
            if len(entry) < 12:
                return
            tag, kind, items = struct.unpack(order + "HHI", entry[:8])
            size = _TYPE_SIZE.get(kind, 1) * items
            raw = entry[8:12] if size <= 4 else None
            if raw is None:
                start = struct.unpack(order + "I", entry[8:12])[0]
                raw = tiff[start : start + size]
            if tag == 0x8769:
                walk(struct.unpack(order + "I", entry[8:12])[0], depth + 1)
                continue
            name = _EXIF_TAGS.get(tag)
            if name is None:
                continue
            if kind == 2:
                result[name] = _text(raw.split(b"\0", 1)[0])
            elif kind == 3 and items == 1:
                result[name] = struct.unpack(order + "H", raw[:2])[0]
            elif kind == 4 and items == 1:
                result[name] = struct.unpack(order + "I", raw[:4])[0]

    walk(struct.unpack(order + "I", tiff[4:8])[0])
    return result


def _parse_xmp(payload: bytes) -> dict[str, str]:
    text = payload.split(b"\0", 1)[-1].decode("utf-8", "replace")
    values = {}
    for name in ("Make", "Model", "Emissivity", "ReflectedApparentTemperature", "CreateDate"):
        match = re.search(rf"{name}\s*=\s*\"([^\"]*)\"|<[^>]*:{name}>([^<]*)<", text)
        if match:
            values[name] = (match.group(1) or match.group(2) or "").strip()
    return values


def _exif_datetime(value: str | None) -> str | None:
    if not value:
        return None
    match = re.fullmatch(r"(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})", value)
    if not match:
        return None
    year, month, day, hour, minute, second = match.groups()
    # EXIF no incluye zona horaria: se informa como hora local de la cámara.
    return f"{year}-{month}-{day}T{hour}:{minute}:{second}"


# --- Adaptadores de fabricante -------------------------------------------------


def _hikmicro(data: bytes, trailer_start: int, reading: ThermalReading) -> bool:
    """HIKMICRO: bloques propietarios tras el JPEG y marca «RADIOMETRICIMAGE».

    Estructura observada en una imagen de una HIKMICRO M30 (HM-TP23-10VF/W-M30,
    firmware V5.5.87) entregada por el usuario el 2026-11-08:
    - `HDRI`: cabecera con ancho y alto de la matriz (u32 en +12 y +16) y valores de
      16 bits por píxel. La conversión a temperatura depende de la calibración del
      fabricante y **no está documentada**: no se decodifica.
    - `HMID`: modelo y modelo+serie en texto.
    - `HIPT`: parámetros. Corroborados contra la pantalla de la cámara: emisividad
      (f32 en +40) y escala de color mínima/máxima (f32 en +132 y +128). Los demás
      valores tienen significado desconocido y no se proponen.
    """

    trailer = data[trailer_start:]
    if b"RADIOMETRICIMAGE" not in trailer[-64:] and not trailer.startswith(b"HDRI"):
        return False
    reading.manufacturer = "HIKMICRO"
    reading.status = "radiometric_detected_not_decoded"
    reading.metadata["vendor_blocks"] = sorted(
        {
            match.group().decode()
            for match in re.finditer(rb"(?<![A-Za-z])H[A-Z]{3}(?=[^A-Za-z])", trailer)
        }
        & {"HDRI", "HIDR", "HIPT", "HMID", "HIAC", "HMIE", "HMRF", "HMPG", "HEPE", "HMIP"}
    )
    hdri = trailer.find(b"HDRI")
    if hdri >= 0 and len(trailer) >= hdri + 20:
        width, height = struct.unpack("<II", trailer[hdri + 12 : hdri + 20])
        if 0 < width <= 4096 and 0 < height <= 4096:
            reading.thermal_width, reading.thermal_height = width, height
    hmid = trailer.find(b"HMID")
    if hmid >= 0:
        texts = [m.group().decode() for m in _PRINTABLE.finditer(trailer[hmid + 4 : hmid + 140])]
        if texts:
            reading.model = texts[0]
            longer = next((text for text in texts[1:] if text.startswith(texts[0])), None)
            if longer and len(longer) > len(texts[0]):
                reading.serial_number = longer[len(texts[0]) :]
    firmware = [
        m.group().decode()
        for m in re.finditer(rb"V\d+\.\d+\.\d+[ ._-]?build[ ]?\d+", trailer, re.I)
    ]
    if firmware:
        reading.metadata["firmware"] = firmware[:3]
    hipt = trailer.find(b"HIPT")
    if hipt >= 0 and len(trailer) >= hipt + 136:
        emissivity = struct.unpack("<f", trailer[hipt + 40 : hipt + 44])[0]
        scale_max = struct.unpack("<f", trailer[hipt + 128 : hipt + 132])[0]
        scale_min = struct.unpack("<f", trailer[hipt + 132 : hipt + 136])[0]
        if 0.01 <= emissivity <= 1.0:
            reading.candidates.append(
                ExtractionCandidate(
                    field="emissivity",
                    label="Emisividad configurada en la cámara",
                    value=f"{emissivity:.2f}",
                    unit="1",
                    target="parameter:EMISSIVITY",
                    source_locator="Bloque HIKMICRO HIPT, desplazamiento +40",
                    confidence="corroborada_en_muestra",
                    note="Posición corroborada con la pantalla de la cámara en una muestra "
                    "(firmware V5.5.87). Confírmela con HIKMICRO Analyzer.",
                )
            )
        if -100 < scale_min < scale_max < 3000:
            reading.metadata["color_scale"] = {
                "min": round(scale_min, 2),
                "max": round(scale_max, 2),
                "unit": "°C",
                "note": "Escala de colores de la pantalla; no es una medición.",
            }
    reading.notes.append(
        "Imagen radiométrica HIKMICRO detectada. La matriz térmica existe, pero su conversión "
        "a temperatura no está documentada: no se calculan temperaturas por píxel. "
        "Use HIKMICRO Analyzer o un SDK oficial; las temperaturas del informe o de la "
        "pantalla de la cámara pueden transcribirse indicando su procedencia."
    )
    return True


def _flir(segments: list[tuple[int, bytes]], reading: ThermalReading) -> bool:
    if not any(marker == 0xE1 and payload.startswith(b"FLIR\0") for marker, payload in segments):
        return False
    reading.manufacturer = reading.manufacturer or "FLIR"
    reading.status = "radiometric_detected_not_decoded"
    reading.notes.append(
        "Segmento FLIR detectado (posible R-JPEG). No hay decodificador validado en el "
        "prototipo: se requiere FLIR Science File SDK o software oficial."
    )
    return True


# --- Punto de entrada ------------------------------------------------------------


def read_image(data: bytes) -> ThermalReading:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        reading = ThermalReading(status="common_image", image_format="png")
        if len(data) >= 24:
            reading.width, reading.height = struct.unpack(">II", data[16:24])
        reading.notes.append("PNG sin datos térmicos reconocibles: se trata solo como imagen.")
        return reading
    if not data.startswith(b"\xff\xd8\xff"):
        return ThermalReading(
            status="unknown_format",
            image_format="desconocido",
            notes=["El archivo no es un JPEG ni un PNG reconocible."],
        )

    reading = ThermalReading(status="common_image", image_format="jpeg")
    segments, end_of_image = _jpeg_segments(data)
    app_markers = []
    for marker, payload in segments:
        if 0xE0 <= marker <= 0xEF:
            ident = payload[:20].split(b"\0", 1)[0].decode("latin-1", "replace")
            app_markers.append(f"APP{marker - 0xE0}:{ident[:24]}")
        if marker == 0xE1 and payload.startswith(b"Exif\0\0"):
            reading.metadata["exif"] = _parse_exif(payload)
        elif marker == 0xE1 and payload.startswith(b"http://ns.adobe.com/xap/1.0/"):
            reading.metadata["xmp"] = _parse_xmp(payload)
        elif marker == 0xED:
            reading.metadata["iptc_present"] = True
        elif marker in (0xC0, 0xC2) and len(payload) >= 5:
            reading.height, reading.width = struct.unpack(">HH", payload[1:5])
    reading.metadata["app_segments"] = app_markers

    exif = reading.metadata.get("exif", {})
    xmp = reading.metadata.get("xmp", {})
    reading.manufacturer = exif.get("make") or xmp.get("Make") or None
    reading.model = exif.get("model") or xmp.get("Model") or None
    reading.serial_number = exif.get("body_serial") or None
    reading.captured_at = _exif_datetime(exif.get("datetime_original") or exif.get("datetime"))

    trailer_bytes = len(data) - end_of_image if end_of_image else 0
    reading.metadata["bytes_after_image"] = trailer_bytes
    detected = False
    if end_of_image and trailer_bytes > 0:
        # Puede haber miniaturas o imágenes visibles concatenadas antes del bloque
        # de fabricante: se busca el bloque propietario en todo el remanente.
        last_jpeg_end = data.rfind(b"\xff\xd9")
        start = last_jpeg_end + 2 if last_jpeg_end + 2 < len(data) else end_of_image
        detected = _hikmicro(data, start, reading)
    detected = _flir(segments, reading) or detected

    if not detected:
        reading.notes.append(
            "JPEG sin datos radiométricos reconocibles: se trata solo como imagen. Los "
            "colores no representan temperaturas medidas."
        )
    if "Emissivity" in xmp:
        reading.candidates.append(
            ExtractionCandidate(
                field="emissivity",
                label="Emisividad (XMP)",
                value=xmp["Emissivity"],
                unit="1",
                target="parameter:EMISSIVITY",
                source_locator="XMP",
                confidence="declarada_en_metadato",
            )
        )
    for field_name, target, label in (
        ("manufacturer", "execution:instrument_name", "Fabricante de la cámara"),
        ("model", "execution:instrument_model", "Modelo de la cámara"),
        ("serial_number", "execution:instrument_serial", "Identificador o serie de la cámara"),
    ):
        value = getattr(reading, field_name)
        if value:
            reading.candidates.append(
                ExtractionCandidate(
                    field=field_name,
                    label=label,
                    value=value,
                    unit=None,
                    target=target,
                    source_locator="EXIF" if exif.get(field_name[:5]) else "Bloque del fabricante",
                    confidence="declarada_en_metadato",
                )
            )
    if reading.captured_at:
        reading.candidates.append(
            ExtractionCandidate(
                field="captured_at",
                label="Fecha y hora de captura (hora local de la cámara)",
                value=reading.captured_at,
                unit=None,
                target="info",
                source_locator="EXIF DateTimeOriginal",
                confidence="declarada_en_metadato",
                note="EXIF no guarda la zona horaria; compárela con la fecha de la prueba.",
            )
        )
    return reading
