"""PRUEBA_MOTOR, Hito 3C: vibraciones, espectros desde CSV y termografía.

Todas las imágenes son SINTÉTICAS: se construyen aquí con la estructura de
bloques observada, con modelos y series de DEMOSTRACIÓN. Ninguna proviene de
la planta ni de una cámara real.
"""

from __future__ import annotations

import hashlib
import struct
from datetime import UTC, datetime, timedelta

import pytest
from app.database.test_catalog_seed import seed_electrical_catalog
from app.thermal import read_image

API = "/api/v1"
EXECUTED = (datetime.now(UTC) - timedelta(days=2)).replace(microsecond=0).isoformat()
PNG_1PX = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d4944415478da63fcffff3f0300050001fe a7e5a4a50000000049454e44ae426082".replace(
        " ", ""
    )
)


# --- Constructores de imágenes sintéticas -----------------------------------------


def _segment(marker: int, payload: bytes) -> bytes:
    return bytes([0xFF, marker]) + struct.pack(">H", len(payload) + 2) + payload


def jpeg(*segments: bytes, trailer: bytes = b"", width: int = 64, height: int = 48) -> bytes:
    sof = _segment(0xC0, b"\x08" + struct.pack(">HH", height, width) + b"\x01\x01\x11\x00")
    sos = _segment(0xDA, b"\x01\x01\x00\x00\x3f\x00")
    return b"\xff\xd8" + b"".join(segments) + sof + sos + b"\x12\x34\x56" + b"\xff\xd9" + trailer


def exif_segment(make: str, model: str, when: str) -> bytes:
    """TIFF big-endian: IFD0 con Make, Model y puntero a ExifIFD con DateTimeOriginal."""

    def ascii_entry(tag: int, offset: int, text: bytes) -> bytes:
        return struct.pack(">HHII", tag, 2, len(text), offset)

    make_b, model_b, when_b = make.encode() + b"\0", model.encode() + b"\0", when.encode() + b"\0"
    ifd0_size = 2 + 3 * 12 + 4
    exif_ifd_offset = 8 + ifd0_size
    exif_ifd_size = 2 + 12 + 4
    data_offset = exif_ifd_offset + exif_ifd_size
    make_off = data_offset
    model_off = make_off + len(make_b)
    when_off = model_off + len(model_b)
    ifd0 = (
        struct.pack(">H", 3)
        + ascii_entry(0x010F, make_off, make_b)
        + ascii_entry(0x0110, model_off, model_b)
        + struct.pack(">HHII", 0x8769, 4, 1, exif_ifd_offset)
        + struct.pack(">I", 0)
    )
    exif_ifd = struct.pack(">H", 1) + ascii_entry(0x9003, when_off, when_b) + struct.pack(">I", 0)
    tiff = b"MM\x00*" + struct.pack(">I", 8) + ifd0 + exif_ifd + make_b + model_b + when_b
    return _segment(0xE1, b"Exif\0\0" + tiff)


def hikmicro_like_trailer(emissivity: float = 0.95) -> bytes:
    """Bloques con la misma estructura observada; contenido sintético DEMO."""

    hdri = b"HDRI" + struct.pack("<IIII", 0, 0, 8, 6) + b"\0" * 24 + b"\x10\x0a" * 48
    model = b"DEMO-SINTETICO-01"
    hmid = b"HMID" + b"\x7c\0\0\0" + b"\0" * 20 + model + b"\0" * 30 + model + b"DEMO123" + b"\0"
    hipt = bytearray(b"HIPT" + b"\0" * 160)
    hipt[40:44] = struct.pack("<f", emissivity)
    hipt[128:132] = struct.pack("<f", 120.0)
    hipt[132:136] = struct.pack("<f", 20.0)
    return hdri + hmid + bytes(hipt) + b" V9.9.9build 260101 " + b"RADIOMETRICIMAGE"


PLAIN = jpeg(_segment(0xE0, b"JFIF\0\x01\x01\0\0\x01\0\x01\0\0"))
WITH_EXIF = jpeg(exif_segment("DEMO Cámaras", "DEMO-X1", "2026:11:01 08:30:00"))
HIK_LIKE = jpeg(exif_segment("", "", "2026:11:02 09:15:00"), trailer=hikmicro_like_trailer())
FLIR_LIKE = jpeg(_segment(0xE1, b"FLIR\0\x01\x01\0" + b"\0" * 32))


# --- Fixtures y utilidades ---------------------------------------------------------


@pytest.fixture
def types(client, app):
    with app.state.session_factory() as session:
        seed_electrical_catalog(session)
    return {item["code"]: item for item in client.get(f"{API}/test-types").json()}


def make_asset(client, name="Motor DEMO vibración", tag="DEMO-VIB"):
    response = client.post(
        f"{API}/assets", json={"unit_code": "U1", "name": name, "plant_tag": tag}
    )
    assert response.status_code == 201, response.text
    return response.json()


def start(client, asset, test_type, **fields):
    response = client.post(
        f"{API}/assets/{asset['id']}/test-executions",
        json={
            "test_type_id": test_type["id"],
            "executed_at": EXECUTED,
            "responsible_name": "Termógrafo DEMO",
            **fields,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def add(client, execution, *items, expect=201):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/measurements",
        json={"version": execution["row_version"], "measurements": list(items)},
    )
    assert response.status_code == expect, response.text
    return response.json()


def upload(client, execution, content, name, role, category, expect=201, mime="image/jpeg"):
    response = client.post(
        f"{API}/test-executions/{execution['id']}/evidence/upload",
        data={
            "version": str(execution["row_version"]),
            "role": role,
            "category": category,
            "title": f"DEMO {name}",
        },
        files={"file": (name, content, mime)},
    )
    assert response.status_code == expect, response.text
    return response.json()


def thermogram(client, execution, content=HIK_LIKE, name="termograma-demo.jpg"):
    return upload(client, execution, content, name, "thermogram", "thermogram")


# --- Lector (sin API) ----------------------------------------------------------------


def test_reader_classifies_each_kind_of_image():
    assert read_image(PLAIN).status == "common_image"
    assert read_image(PNG_1PX).status == "common_image"
    assert read_image(b"GIF89a....").status == "unknown_format"
    flir = read_image(FLIR_LIKE)
    assert flir.status == "radiometric_detected_not_decoded" and flir.manufacturer == "FLIR"
    hik = read_image(HIK_LIKE)
    assert hik.status == "radiometric_detected_not_decoded"
    assert hik.manufacturer == "HIKMICRO"
    assert hik.model == "DEMO-SINTETICO-01" and hik.serial_number == "DEMO123"
    assert (hik.thermal_width, hik.thermal_height) == (8, 6)
    assert hik.metadata["color_scale"]["min"] == 20.0
    assert hik.metadata["firmware"] == ["V9.9.9build 260101"]


def test_reader_never_proposes_temperatures():
    for image in (PLAIN, WITH_EXIF, HIK_LIKE, FLIR_LIKE, PNG_1PX):
        fields = {candidate.field for candidate in read_image(image).candidates}
        assert not fields & {"tmax", "tmin", "tavg", "point_temperature"}


def test_reader_reads_exif_and_marks_local_time():
    reading = read_image(WITH_EXIF)
    assert reading.status == "common_image"
    assert (reading.manufacturer, reading.model) == ("DEMO Cámaras", "DEMO-X1")
    assert reading.captured_at == "2026-11-01T08:30:00"
    assert (reading.width, reading.height) == (64, 48)


# --- Vibraciones -----------------------------------------------------------------------


def test_vibration_catalog_has_no_generic_limits(types):
    vibration = types["VIBRATION"]
    assert vibration["category"] == "vibration" and vibration["validation_status"] == "pending"
    assert all(p["informative_max"] is None for p in vibration["parameters"])
    assert "No se aplican límites genéricos" in vibration["description"]


def test_registers_several_points_and_directions(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["VIBRATION"], load_value="85", load_unit="%")
    readings = [
        {
            "parameter_code": "VELOCITY_RMS",
            "value": value,
            "unit": "mm/s",
            "measurement_point": point,
            "direction": direction,
        }
        for point, direction, value in [
            ("Lado acople", "horizontal", "2.1"),
            ("Lado acople", "vertical", "1.8"),
            ("Lado acople", "axial", "1.2"),
            ("Lado libre", "horizontal", "1.9"),
            ("Rodamiento LL", "vertical", "0.12"),
        ]
    ]
    readings[-1]["unit"] = "in/s"
    result = add(
        client,
        execution,
        *readings,
        {"parameter_code": "RUNNING_SPEED", "value": "1785", "unit": "rpm"},
    )
    assert len(result["measurements"]) == 6
    inch = next(m for m in result["measurements"] if m["unit"] == "in/s")
    assert inch["normalized_value"] == "0.003048" and inch["normalized_unit"] == "m/s"
    duplicate = add(client, result, {**readings[0], "value": "9"}, expect=409)
    assert duplicate["error"]["code"] == "duplicate_measurement"
    no_direction = add(
        client,
        result,
        {"parameter_code": "RUNNING_SPEED", "value": "1", "unit": "rpm", "direction": "axial"},
        expect=422,
    )
    assert no_direction["error"]["code"] == "field_not_applicable"


CSV = b"frecuencia_hz;velocidad_mm_s\n10;0,05\n29,75;2,10\n59,5;0,40\n119;0,22\n"


def test_imports_spectrum_from_csv_evidence(client, types):
    asset = make_asset(client)
    execution = start(client, asset, types["VIBRATION"])
    execution = upload(
        client, execution, CSV, "espectro-demo.csv", "data", "test_data", mime="text/csv"
    )
    evidence = execution["evidence"][0]
    body = {
        "version": execution["row_version"],
        "evidence_id": evidence["id"],
        "parameter_code": "SPECTRUM_VELOCITY",
        "x_column": "frecuencia_hz",
        "y_column": "velocidad_mm_s",
        "x_unit": "Hz",
        "y_unit": "mm/s",
        "measurement_point": "Lado acople",
        "direction": "horizontal",
    }
    created = client.post(f"{API}/test-executions/{execution['id']}/series/from-csv", json=body)
    assert created.status_code == 201, created.text
    series = created.json()["series"][0]
    assert series["origin"] == "extracted_parser"
    assert series["point_count"] == 4
    assert series["source_document"]["document_id"] == evidence["document_id"]
    assert "frecuencia_hz" in series["source_locator"]
    points = client.get(f"{API}/test-series/{series['id']}").json()["points"]
    assert [(p["x_raw"], p["y_raw"]) for p in points][1] == ("29,75", "2,10")
    assert points[1]["x"] == "29.75"

    by_number = {
        **body,
        "version": created.json()["row_version"],
        "x_column": "1",
        "y_column": "2",
        "measurement_point": "Lado libre",
    }
    assert (
        client.post(
            f"{API}/test-executions/{execution['id']}/series/from-csv", json=by_number
        ).status_code
        == 201
    )
    missing = {**body, "version": created.json()["row_version"] + 1, "x_column": "rpm"}
    response = client.post(f"{API}/test-executions/{execution['id']}/series/from-csv", json=missing)
    assert response.json()["error"]["code"] == "unknown_column"


def test_csv_import_requires_a_csv_evidence(client, types):
    asset = make_asset(client)
    execution = thermogram(client, start(client, asset, types["VIBRATION"]), PLAIN)
    response = client.post(
        f"{API}/test-executions/{execution['id']}/series/from-csv",
        json={
            "version": execution["row_version"],
            "evidence_id": execution["evidence"][0]["id"],
            "parameter_code": "SPECTRUM_VELOCITY",
            "x_column": "1",
            "y_column": "2",
            "x_unit": "Hz",
            "y_unit": "mm/s",
        },
    )
    assert response.json()["error"]["code"] == "not_a_csv"


# --- Termografía ---------------------------------------------------------------------


def test_plain_jpeg_is_only_an_image_and_produces_no_temperatures(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]), PLAIN)
    image = execution["thermal_images"][0]
    assert image["status"] == "common_image"
    assert image["items"] == []
    assert any("solo como imagen" in note for note in image["notes"])
    assert execution["measurements"] == []


def test_hikmicro_like_image_is_detected_not_decoded_and_proposes_a_draft(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]))
    image = execution["thermal_images"][0]
    assert image["status"] == "radiometric_detected_not_decoded"
    assert image["manufacturer"] == "HIKMICRO" and image["camera_model"] == "DEMO-SINTETICO-01"
    assert (image["thermal_width"], image["thermal_height"]) == (8, 6)
    assert image["raw_metadata"]["color_scale"]["note"].startswith("Escala de colores")
    fields = {item["field"]: item for item in image["items"]}
    assert fields["emissivity"]["value"] == "0.95"
    assert fields["emissivity"]["status"] == "pending"
    assert execution["measurements"] == []


def test_accepting_a_value_creates_an_extracted_measurement(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]))
    image = execution["thermal_images"][0]
    emissivity = next(item for item in image["items"] if item["field"] == "emissivity")
    model = next(item for item in image["items"] if item["field"] == "model")

    accepted = client.post(
        f"{API}/thermal-items/{emissivity['id']}/accept",
        json={"version": execution["row_version"], "reviewer_name": "Termógrafo DEMO"},
    ).json()
    measurement = accepted["measurements"][0]
    assert measurement["parameter_code"] == "EMISSIVITY"
    assert measurement["origin"] == "extracted_metadata"
    assert measurement["value"] == "0.95"
    assert measurement["measurement_point"] == image["title"]
    assert measurement["source_document"]["version_id"] == accepted["evidence"][0]["version_id"]
    assert "HIPT" in measurement["source_locator"]

    accepted = client.post(
        f"{API}/thermal-items/{model['id']}/accept",
        json={"version": accepted["row_version"], "reviewer_name": "Termógrafo DEMO"},
    ).json()
    assert accepted["instrument_model"] == "DEMO-SINTETICO-01"
    again = client.post(
        f"{API}/thermal-items/{model['id']}/accept",
        json={"version": accepted["row_version"], "reviewer_name": "Termógrafo DEMO"},
    )
    assert again.json()["error"]["code"] == "already_reviewed"


def test_rejecting_requires_a_reason(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]))
    item = execution["thermal_images"][0]["items"][0]
    no_reason = client.post(
        f"{API}/thermal-items/{item['id']}/reject",
        json={"version": execution["row_version"], "reviewer_name": "DEMO"},
    )
    assert no_reason.status_code == 422
    rejected = client.post(
        f"{API}/thermal-items/{item['id']}/reject",
        json={
            "version": execution["row_version"],
            "reviewer_name": "Termógrafo DEMO",
            "reason": "La cámara se configuró con otra emisividad.",
        },
    ).json()
    item = next(i for i in rejected["thermal_images"][0]["items"] if i["id"] == item["id"])
    assert item["status"] == "rejected" and item["review_reason"].startswith("La cámara")
    assert rejected["measurements"] == []


def test_exif_camera_and_flir_segment(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(
        client, start(client, asset, types["THERMOGRAPHY"]), WITH_EXIF, "exif-demo.jpg"
    )
    execution = thermogram(client, execution, FLIR_LIKE, "flir-demo.jpg")
    exif_image, flir_image = execution["thermal_images"]
    assert exif_image["status"] == "common_image" and exif_image["camera_model"] == "DEMO-X1"
    assert exif_image["captured_at_local"] == "2026-11-01T08:30:00"
    assert flir_image["status"] == "radiometric_detected_not_decoded"
    assert flir_image["manufacturer"] == "FLIR"


def test_original_is_never_modified_by_the_analysis(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]))
    evidence = execution["evidence"][0]
    assert evidence["sha256"] == hashlib.sha256(HIK_LIKE).hexdigest()
    content = client.get(f"{API}/documents/{evidence['document_id']}/versions/1/content")
    assert content.content == HIK_LIKE
    verify = client.get(f"{API}/test-executions/{execution['id']}/evidence/verify").json()
    assert verify["all_ok"] is True


def test_points_are_marked_on_the_view_without_touching_the_file(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]))
    image = execution["thermal_images"][0]
    url = f"{API}/thermal-images/{image['id']}/points"
    first = client.post(
        url,
        json={
            "version": execution["row_version"],
            "label": "T1",
            "x": "0.31",
            "y": "0.21",
            "description": "Caja de bornes",
        },
    )
    assert first.status_code == 201, first.text
    first = first.json()
    assert first["thermal_images"][0]["points"][0]["label"] == "T1"
    duplicate = client.post(
        url, json={"version": first["row_version"], "label": "t1", "x": "0.5", "y": "0.5"}
    )
    assert duplicate.status_code == 409
    outside = client.post(
        url, json={"version": first["row_version"], "label": "T2", "x": "1.5", "y": "0.5"}
    )
    assert outside.status_code == 422
    point_id = first["thermal_images"][0]["points"][0]["id"]
    voided = client.post(
        f"{API}/thermal-points/{point_id}/void",
        json={"version": first["row_version"], "reason": "Punto mal ubicado"},
    )
    assert voided.json()["thermal_images"][0]["points"][0]["status"] == "voided"
    transcribed = add(
        client,
        voided.json(),
        {
            "parameter_code": "POINT_TEMPERATURE",
            "value": "66.1",
            "unit": "°C",
            "measurement_point": "T1",
            "origin": "transcribed_report",
            "source_reference": "Pantalla de la cámara en la imagen DEMO",
            "source_locator": "Superposición «Cen»",
        },
    )
    assert transcribed["measurements"][0]["origin"] == "transcribed_report"
    content = client.get(
        f"{API}/documents/{execution['evidence'][0]['document_id']}/versions/1/content"
    )
    assert content.content == HIK_LIKE


def test_analysis_rules(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = start(client, asset, types["THERMOGRAPHY"])
    execution = upload(
        client,
        execution,
        b"%PDF-1.4\n%%EOF\n",
        "informe.pdf",
        "report",
        "test_report",
        mime="application/pdf",
    )
    pdf_evidence = execution["evidence"][0]["id"]
    not_image = client.post(
        f"{API}/test-executions/{execution['id']}/thermal-images",
        json={"version": execution["row_version"], "evidence_id": pdf_evidence},
    )
    assert not_image.json()["error"]["code"] == "not_an_image"
    execution = thermogram(client, execution)
    twice = client.post(
        f"{API}/test-executions/{execution['id']}/thermal-images",
        json={"version": execution["row_version"], "evidence_id": execution["evidence"][1]["id"]},
    )
    assert twice.json()["error"]["code"] == "already_analyzed"
    photo = upload(client, execution, PLAIN, "foto.jpg", "photo", "photo")
    assert len(photo["thermal_images"]) == 1  # una foto no se analiza sola
    manual = client.post(
        f"{API}/test-executions/{photo['id']}/thermal-images",
        json={
            "version": photo["row_version"],
            "evidence_id": photo["evidence"][2]["id"],
            "title": "Foto visible",
            "inspected_point": "Placa",
        },
    )
    assert manual.status_code == 201
    assert manual.json()["thermal_images"][1]["inspected_point"] == "Placa"


def test_review_locks_the_draft_and_revision_keeps_images(client, types):
    asset = make_asset(client, name="Motor DEMO termo", tag="DEMO-TER")
    execution = thermogram(client, start(client, asset, types["THERMOGRAPHY"]))
    image = execution["thermal_images"][0]
    execution = client.post(
        f"{API}/thermal-images/{image['id']}/points",
        json={"version": execution["row_version"], "label": "T1", "x": "0.5", "y": "0.5"},
    ).json()
    execution = add(
        client,
        execution,
        {
            "parameter_code": "TMAX",
            "value": "81.3",
            "unit": "°C",
            "measurement_point": image["title"],
            "origin": "transcribed_report",
            "source_reference": "Pantalla de la cámara (DEMO)",
        },
    )
    pending = client.post(
        f"{API}/test-executions/{execution['id']}/submit",
        json={"version": execution["row_version"]},
    ).json()
    approved = client.post(
        f"{API}/test-executions/{execution['id']}/approve",
        json={"version": pending["row_version"], "reviewer_name": "Ingeniera DEMO"},
    ).json()
    item = approved["thermal_images"][0]["items"][0]
    locked = client.post(
        f"{API}/thermal-items/{item['id']}/accept",
        json={"version": approved["row_version"], "reviewer_name": "DEMO"},
    )
    assert locked.status_code == 409
    revision = client.post(
        f"{API}/test-executions/{approved['id']}/revisions",
        json={
            "version": approved["row_version"],
            "reason": "Revisión DEMO",
            "requested_by_name": "Ingeniero DEMO",
        },
    ).json()
    copied = revision["thermal_images"][0]
    assert copied["id"] != image["id"]
    assert copied["status"] == image["status"]
    assert [p["label"] for p in copied["points"]] == ["T1"]
    assert copied["evidence_id"] == revision["evidence"][0]["id"]


def test_units_without_si_input_still_normalize():
    """Regresión: pC e in/s no se normalizaban porque su familia no tenía base."""

    from decimal import Decimal

    from app.core import units

    value, base = units.normalize(Decimal("850"), units.resolve_unit("partial_discharge", "pC"))
    assert (value, base) == (Decimal("8.5E-10"), "C")
    value, base = units.normalize(Decimal("0.12"), units.resolve_unit("vibration_velocity", "in/s"))
    assert (value, base) == (Decimal("0.003048"), "m/s")
    # Las familias sin factor (dB, dBm) siguen sin normalizarse.
    assert units.normalize(Decimal("3"), units.resolve_unit("partial_discharge", "dBm")) == (
        None,
        None,
    )
