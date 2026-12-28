"""Pruebas de la importación controlada CSV/XLSX."""

from __future__ import annotations

import io

from app.database.seed import U1_SEED_PATH
from app.models.asset import Asset
from openpyxl import Workbook, load_workbook
from sqlalchemy import func, select

IMPORTS = "/api/v1/assets/imports"

HEADER = (
    "clave_importacion_temporal;unidad;nombre_motor;tag_oficial_planta;fabricante;"
    "modelo;numero_serie;potencia_kw;factor_potencia;estado"
)


def upload(client, content: bytes, filename: str = "inventario.csv"):
    return client.post(IMPORTS, files={"file": (filename, content, "text/csv")})


def csv_bytes(*rows: str) -> bytes:
    return ("\n".join([HEADER, *rows]) + "\n").encode("utf-8")


def asset_count(app) -> int:
    with app.state.session_factory() as session:
        return int(session.scalar(select(func.count()).select_from(Asset)) or 0)


def test_import_u1_seed_file_and_repeat_without_duplicates(app, client):
    content = U1_SEED_PATH.read_bytes()

    preview = upload(client, content, "unidad_1_motores.csv")
    assert preview.status_code == 201, preview.text
    batch = preview.json()
    assert batch["status"] == "preview_ready"
    assert batch["total_rows"] == 23
    assert batch["valid_rows"] == 23
    assert batch["invalid_rows"] == 0
    assert any("estado_verificacion es informativa" in w for w in batch["warnings"])
    # La previsualización no crea activos.
    assert asset_count(app) == 0

    confirmed = client.post(f"{IMPORTS}/{batch['id']}/confirm")
    assert confirmed.status_code == 200, confirmed.text
    report = confirmed.json()
    assert report["batch"]["status"] == "confirmed"
    assert report["batch"]["imported_rows"] == 23
    assert len(report["created_assets"]) == 23
    assert asset_count(app) == 23

    again = upload(client, content, "unidad_1_motores.csv").json()
    assert again["duplicate_rows"] == 23
    assert again["valid_rows"] == 0
    assert any("ya fue confirmado" in warning for warning in again["warnings"])
    blocked = client.post(f"{IMPORTS}/{again['id']}/confirm")
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "import_without_rows"
    assert asset_count(app) == 23


def test_invalid_rows_are_reported_with_reasons(client):
    batch = upload(
        client,
        csv_bytes(
            "K-1;U1;Motor válido;;;;;;;",
            "K-2;U9;Motor unidad inexistente;;;;;;;",
            "K-3;U1;;;;;;;;",
            "K-4;U1;Motor potencia negativa;;;;;-5;;",
            "K-5;U1;Motor factor alto;;;;;;1.5;",
            "K-6;U1;Motor estado raro;;;;;;;VOLANDO",
            "K-7;U1;Motor retirado;;;;;;;RETIRADO",
        ),
    ).json()

    assert batch["total_rows"] == 7
    assert batch["valid_rows"] == 1
    assert batch["invalid_rows"] == 6
    by_key = {row["raw_data"]["import_key"]: row for row in batch["rows"]}
    assert by_key["K-1"]["status"] == "valid"
    codes = {key: {e["code"] for e in row["errors"]} for key, row in by_key.items()}
    assert "unknown_unit" in codes["K-2"]
    assert "required" in codes["K-3"]
    assert "out_of_range" in codes["K-4"]
    assert "out_of_range" in codes["K-5"]
    assert "invalid_status" in codes["K-6"]
    assert codes["K-7"]  # «RETIRADO» no se acepta como estado importable
    for row in batch["rows"]:
        for error in row["errors"]:
            assert error["message"]
        if row["status"] == "invalid":
            assert row["include"] is False


def test_detects_duplicates_in_file_and_database(client):
    existing = client.post(
        "/api/v1/assets",
        json={
            "unit_code": "U1",
            "name": "Motor existente",
            "plant_tag": "TAG-EXISTENTE",
            "manufacturer": "Fab",
            "model": "M1",
            "serial_number": "S-1",
        },
    )
    assert existing.status_code == 201

    batch = upload(
        client,
        csv_bytes(
            "D-1;U1;Motor con tag repetido;tag-existente;;;;;;",
            "D-2;U1;Motor con serie repetida;;Fab;M1;S-1;;;",
            "D-3;U1;Motor A;;;;;;;",
            "D-3;U1;Motor A otra vez;;;;;;;",
        ),
    ).json()

    kinds = {row["row_number"]: row["duplicate_kind"] for row in batch["rows"]}
    assert kinds[2] == "plant_tag_db"
    assert kinds[3] == "serial_db"
    assert kinds[4] is None
    assert kinds[5] == "import_key_file"
    assert batch["duplicate_rows"] == 3
    assert batch["valid_rows"] == 1


def test_correct_and_exclude_rows_then_confirm(app, client):
    batch = upload(
        client,
        csv_bytes(
            "C-1;U1;Motor correcto;;;;;;;",
            "C-2;U9;Motor a corregir;;;;;;;",
            "C-3;U1;Motor a excluir;;;;;;;",
        ),
    ).json()
    rows = {row["raw_data"]["import_key"]: row for row in batch["rows"]}

    fixed = client.patch(
        f"{IMPORTS}/{batch['id']}/rows/{rows['C-2']['id']}",
        json={"values": {"unit_code": "U2"}},
    ).json()
    fixed_row = next(row for row in fixed["rows"] if row["id"] == rows["C-2"]["id"])
    assert fixed_row["status"] == "valid"
    assert fixed_row["include"] is True

    excluded = client.patch(
        f"{IMPORTS}/{batch['id']}/rows/{rows['C-3']['id']}", json={"include": False}
    ).json()
    assert excluded["excluded_rows"] == 1

    report = client.post(f"{IMPORTS}/{batch['id']}/confirm").json()
    assert report["batch"]["imported_rows"] == 2
    names = sorted(asset["name"] for asset in report["created_assets"])
    assert names == ["Motor a corregir", "Motor correcto"]
    assert asset_count(app) == 2

    closed = client.patch(
        f"{IMPORTS}/{batch['id']}/rows/{rows['C-3']['id']}", json={"include": True}
    )
    assert closed.status_code == 409


def test_confirm_revalidates_and_is_all_or_nothing(app, client):
    batch = upload(
        client,
        csv_bytes(
            "R-1;U1;Motor uno;TAG-R1;;;;;;",
            "R-2;U1;Motor dos;TAG-R2;;;;;;",
        ),
    ).json()
    assert batch["valid_rows"] == 2

    # Otro usuario registra el mismo tag entre la previsualización y la confirmación.
    client.post(
        "/api/v1/assets", json={"unit_code": "U1", "name": "Intruso", "plant_tag": "TAG-R2"}
    )

    response = client.post(f"{IMPORTS}/{batch['id']}/confirm")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "import_has_blocking_rows"
    refreshed = client.get(f"{IMPORTS}/{batch['id']}").json()
    assert refreshed["status"] == "preview_ready"
    assert refreshed["duplicate_rows"] == 1
    assert asset_count(app) == 1  # solo el intruso; ninguna fila del lote


def test_missing_columns_and_unsupported_format(client):
    missing = upload(client, b"unidad;fabricante\nU1;ABB\n")
    assert missing.status_code == 422
    assert missing.json()["error"]["code"] == "missing_columns"

    unsupported = client.post(
        IMPORTS, files={"file": ("motores.pdf", b"%PDF-1.4", "application/pdf")}
    )
    assert unsupported.status_code == 415

    empty = upload(client, b"")
    assert empty.status_code == 422


def test_xlsx_import_and_templates(client):
    template = client.get(f"{IMPORTS}/template", params={"format": "xlsx"})
    assert template.status_code == 200
    workbook = load_workbook(io.BytesIO(template.content))
    assert workbook.sheetnames == ["Motores", "Instrucciones"]
    headers = [cell.value for cell in workbook["Motores"][1]]
    assert headers[:3] == ["clave_importacion_temporal", "unidad", "nombre_motor"]

    csv_template = client.get(f"{IMPORTS}/template", params={"format": "csv"})
    assert csv_template.status_code == 200
    assert "nombre_motor" in csv_template.content.decode("utf-8-sig")

    book = Workbook()
    sheet = book.active
    sheet.append(["unidad", "nombre_motor", "potencia_kw"])
    sheet.append(["U2", "Motor desde Excel", 250])
    buffer = io.BytesIO()
    book.save(buffer)
    batch = client.post(
        IMPORTS,
        files={
            "file": (
                "motores.xlsx",
                buffer.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    ).json()
    assert batch["valid_rows"] == 1
    report = client.post(f"{IMPORTS}/{batch['id']}/confirm").json()
    created = report["created_assets"][0]
    assert created["unit"]["code"] == "U2"
    assert created["rated_power_kw"] == 250


def test_cancelled_batch_cannot_be_confirmed(client):
    batch = upload(client, csv_bytes("X-1;U1;Motor cancelado;;;;;;;")).json()
    cancelled = client.post(f"{IMPORTS}/{batch['id']}/cancel")
    assert cancelled.json()["status"] == "cancelled"
    response = client.post(f"{IMPORTS}/{batch['id']}/confirm")
    assert response.status_code == 409
