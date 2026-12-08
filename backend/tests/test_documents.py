"""Pruebas de la biblioteca documental: originales, versiones, seguridad e integridad."""

from __future__ import annotations

import hashlib
import io
import zipfile

import pytest
from app.core.config import Settings
from app.database.base import Base
from app.main import create_app
from app.models.document import DocumentVersion
from app.services.file_validation import safe_filename
from app.storage.base import StorageError, storage_key_for
from fastapi.testclient import TestClient
from sqlalchemy import select

from test_assets import create_asset

ASSETS = "/api/v1/assets"
DOCUMENTS = "/api/v1/documents"
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00sintetico\xff\xd9"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


def ooxml(main_part: str, *extra: str) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr(main_part, "<x/>")
        for name in extra:
            archive.writestr(name, "x")
    return buffer.getvalue()


def upload(client, asset_id, name="informe.pdf", content=PDF, category="technical_report", **form):
    return client.post(
        f"{ASSETS}/{asset_id}/documents",
        data={"category": category, **form},
        files={"file": (name, content)},
    )


@pytest.fixture
def asset_id(client):
    return create_asset(client)["id"]


def test_upload_and_download_preserve_exact_bytes(client, asset_id):
    response = upload(client, asset_id, title="Informe sintético", document_date="2026-10-01")
    assert response.status_code == 201, response.text
    document = response.json()["document"]
    version = document["current_version"]

    assert document["title"] == "Informe sintético"
    assert document["document_date"] == "2026-10-01"
    assert version["version_number"] == 1
    assert version["mime_type"] == "application/pdf"
    assert version["size_bytes"] == len(PDF)
    assert version["sha256"] == hashlib.sha256(PDF).hexdigest()
    assert version["uploaded_by"] == "demo-local"

    content = client.get(f"{DOCUMENTS}/{document['id']}/versions/1/content")
    assert content.status_code == 200
    assert content.content == PDF
    assert hashlib.sha256(content.content).hexdigest() == version["sha256"]
    assert content.headers["content-disposition"].startswith("attachment;")
    assert content.headers["x-content-type-options"] == "nosniff"
    assert "sandbox" in content.headers["content-security-policy"]


def test_jpeg_is_not_recompressed(client, asset_id):
    document = upload(client, asset_id, "termografia.jpg", JPEG, "photo").json()["document"]
    content = client.get(
        f"{DOCUMENTS}/{document['id']}/versions/1/content", params={"disposition": "inline"}
    )
    assert content.content == JPEG
    assert content.headers["content-type"] == "image/jpeg"
    assert content.headers["content-disposition"].startswith("inline;")


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("plano.png", PNG),
        ("informe.docx", ooxml("word/document.xml")),
        ("datos.xlsx", ooxml("xl/workbook.xml")),
        ("datos.csv", b"fecha;valor\n2026-01-01;1,5\n"),
        ("FOTO.JPEG", JPEG),
    ],
)
def test_allowed_formats(client, asset_id, name, content):
    response = upload(client, asset_id, name, content, "other")
    assert response.status_code == 201, response.text


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("malware.exe", b"MZ\x90\x00"),
        ("sin_extension", PDF),
        ("falso.pdf", b"MZ\x90\x00 no es un pdf"),
        ("falso.jpg", PDF),
        ("falso.png", JPEG),
        ("falso.docx", PDF),
        ("cambiado.docx", ooxml("xl/workbook.xml")),
        ("macros.xlsx", ooxml("xl/workbook.xml", "xl/vbaProject.bin")),
        ("binario.csv", b"a;b\x00c"),
        ("pagina.html", b"<script>alert(1)</script>"),
    ],
)
def test_rejects_disallowed_or_spoofed_files(client, asset_id, name, content):
    response = upload(client, asset_id, name, content)
    assert response.status_code == 415, response.text
    assert response.json()["error"]["code"] == "unsupported_file"
    assert client.get(f"{ASSETS}/{asset_id}/documents").json()["total"] == 0


def test_rejects_empty_file_and_invalid_category(client, asset_id):
    assert upload(client, asset_id, content=b"").status_code in {422, 415}
    response = upload(client, asset_id, category="inventada")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_category"


def test_default_limit_is_1_gb():
    # Decisión del usuario del 2026-11-16 (antes 200 MB).
    assert Settings().document_max_bytes == 1024 * 1024 * 1024


def test_rejects_file_over_limit(app, client, asset_id):
    app.state.settings.document_max_bytes = 16
    response = upload(client, asset_id, content=PDF)
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "file_too_large"
    assert client.get(f"{ASSETS}/{asset_id}/documents").json()["total"] == 0


def test_declared_size_over_limit_is_rejected_before_reading_body(tmp_path):
    application = create_app(
        Settings(
            database_url=f"sqlite:///{(tmp_path / 'limit.db').as_posix()}",
            environment="test",
            cors_origins="http://localhost:5173",
            storage_root=tmp_path / "storage",
            document_max_bytes=1024,
        )
    )
    with TestClient(application) as client:
        response = client.post(
            f"{ASSETS}/cualquiera/documents",
            content=b"x",
            headers={
                "Content-Length": str(10 * 1024 * 1024),
                "Content-Type": "multipart/form-data",
            },
        )
    application.state.engine.dispose()
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "file_too_large"


def test_new_version_keeps_previous_one(client, asset_id):
    document = upload(client, asset_id).json()["document"]
    second_content = PDF + b"% revisado\n"
    response = client.post(
        f"{DOCUMENTS}/{document['id']}/versions",
        data={"notes": "Revisión B"},
        files={"file": ("informe_rev_b.pdf", second_content)},
    )
    assert response.status_code == 201, response.text
    updated = response.json()["document"]

    assert updated["current_version"]["version_number"] == 2
    assert updated["current_version"]["notes"] == "Revisión B"
    assert len(updated["versions"]) == 2
    url = f"{DOCUMENTS}/{document['id']}/versions"
    assert client.get(f"{url}/1/content").content == PDF
    assert client.get(f"{url}/2/content").content == second_content
    assert client.get(f"{url}/3/content").status_code == 404


def test_same_file_as_current_version_is_rejected(client, asset_id):
    document = upload(client, asset_id).json()["document"]
    response = client.post(
        f"{DOCUMENTS}/{document['id']}/versions", files={"file": ("igual.pdf", PDF)}
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "document_version_unchanged"


def test_duplicate_in_same_asset_warns_but_other_asset_does_not(client, asset_id):
    assert upload(client, asset_id).json()["warnings"] == []
    repeated = upload(client, asset_id, "copia.pdf", title="Copia")
    assert repeated.status_code == 201
    assert "idéntico" in repeated.json()["warnings"][0]

    other = create_asset(client, plant_tag="TAG-OTRO", serial_number="OTRO")
    assert upload(client, other["id"]).json()["warnings"] == []


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("../../x.pdf", "x.pdf"),
        ("..\\..\\windows\\x.pdf", "x.pdf"),
        ("C:\\temp\\x.pdf", "x.pdf"),
        ("x\r\n.pdf", "x.pdf"),
    ],
)
def test_safe_filename_removes_paths(raw, expected):
    assert safe_filename(raw) == expected


def test_malicious_name_does_not_affect_storage_path(app, client, asset_id):
    response = upload(client, asset_id, "../../evil.pdf")
    assert response.status_code == 201, response.text
    version = response.json()["document"]["current_version"]
    assert version["original_filename"] == "evil.pdf"

    with app.state.session_factory() as session:
        stored = session.scalar(select(DocumentVersion))
        assert stored.storage_key == storage_key_for(stored.id)
        assert "evil" not in stored.storage_key
    root = app.state.storage.root
    assert [path.name for path in root.rglob("*") if path.is_file()] == [f"{stored.id}.bin"]
    assert not (root.parent.parent / "evil.pdf").exists()


def test_api_does_not_expose_storage_details(client, asset_id):
    body = upload(client, asset_id).text
    assert "storage" not in body
    assert ".bin" not in body


def test_storage_refuses_keys_outside_private_root_and_overwrites(app):
    storage = app.state.storage
    for key in ("../fuera.bin", "ab/cd/../../x.bin", "C:/x.bin"):
        with pytest.raises(StorageError):
            storage.put(io.BytesIO(b"x"), key)
    key = storage_key_for("12345678-1234-4234-8234-123456789012")
    storage.put(io.BytesIO(b"original"), key)
    with pytest.raises(StorageError):
        storage.put(io.BytesIO(b"otro"), key)
    assert not hasattr(storage, "delete")


def test_altered_original_is_not_served(app, client, asset_id):
    document = upload(client, asset_id).json()["document"]
    path = next(p for p in app.state.storage.root.rglob("*.bin"))
    path.write_bytes(PDF + b"alterado")

    response = client.get(f"{DOCUMENTS}/{document['id']}/versions/1/content")
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "document_integrity_error"


def test_missing_original_reports_clear_error(app, client, asset_id):
    document = upload(client, asset_id).json()["document"]
    next(p for p in app.state.storage.root.rglob("*.bin")).unlink()

    response = client.get(f"{DOCUMENTS}/{document['id']}/versions/1/content")
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "document_missing"


def test_docx_is_never_served_inline(client, asset_id):
    content = ooxml("word/document.xml")
    document = upload(client, asset_id, "a.docx", content).json()["document"]
    response = client.get(
        f"{DOCUMENTS}/{document['id']}/versions/1/content", params={"disposition": "inline"}
    )
    assert response.headers["content-disposition"].startswith("attachment;")


def test_filename_with_accents_downloads(client, asset_id):
    document = upload(client, asset_id, "Informe técnico ñ.pdf").json()["document"]
    response = client.get(f"{DOCUMENTS}/{document['id']}/versions/1/content")
    assert response.status_code == 200
    assert (
        "filename*=UTF-8''Informe%20t%C3%A9cnico%20%C3%B1.pdf"
        in (response.headers["content-disposition"])
    )


def test_archive_hides_but_keeps_document(client, asset_id):
    document = upload(client, asset_id).json()["document"]
    url = f"{DOCUMENTS}/{document['id']}"

    assert client.post(f"{url}/archive").json()["status"] == "archived"
    assert client.get(f"{ASSETS}/{asset_id}/documents").json()["total"] == 0
    listed = client.get(f"{ASSETS}/{asset_id}/documents", params={"include_archived": True})
    assert listed.json()["total"] == 1
    assert client.get(f"{url}/versions/1/content").content == PDF

    blocked = client.post(f"{url}/versions", files={"file": ("b.pdf", PDF + b"x")})
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "document_archived"

    assert client.post(f"{url}/restore").json()["status"] == "active"
    assert client.get(f"{ASSETS}/{asset_id}/documents").json()["total"] == 1


def test_list_filters_by_category_and_text(client, asset_id):
    upload(client, asset_id, "placa.jpg", JPEG, "nameplate", title="Foto de placa")
    upload(client, asset_id, "manual_100%.pdf", PDF, "manual", title="Manual del fabricante")

    url = f"{ASSETS}/{asset_id}/documents"
    assert client.get(url).json()["total"] == 2
    assert client.get(url, params={"category": "manual"}).json()["total"] == 1
    assert client.get(url, params={"q": "placa"}).json()["total"] == 1
    assert client.get(url, params={"q": "100%"}).json()["total"] == 1
    assert client.get(url, params={"q": "%"}).json()["total"] == 1
    assert client.get(url, params={"category": "x"}).status_code == 422


def test_audit_records_upload_version_and_archive(client, asset_id):
    document = upload(client, asset_id).json()["document"]
    client.post(f"{DOCUMENTS}/{document['id']}/versions", files={"file": ("b.pdf", PDF + b"x")})
    client.post(f"{DOCUMENTS}/{document['id']}/archive")

    events = client.get(f"{ASSETS}/{asset_id}/audit").json()["items"]
    actions = [event["action"] for event in events]
    assert {"document_uploaded", "document_version_added", "document_archived"} <= set(actions)
    uploaded = next(event for event in events if event["action"] == "document_uploaded")
    assert uploaded["changes"]["sha256"] == hashlib.sha256(PDF).hexdigest()


def test_successor_does_not_inherit_documents_and_retired_keeps_them(client):
    asset = create_asset(client)
    upload(client, asset["id"])
    client.post(
        f"{ASSETS}/{asset['id']}/retire",
        json={"version": asset["row_version"], "reason": "Motivo de prueba"},
    )
    replacement = client.post(
        f"{ASSETS}/{asset['id']}/replacement",
        json={"new_asset": {"unit_code": "U1", "name": "Motor sucesor"}},
    ).json()

    assert client.get(f"{ASSETS}/{replacement['successor']['id']}/documents").json()["total"] == 0
    assert client.get(f"{ASSETS}/{asset['id']}/documents").json()["total"] == 1


def test_attribute_can_cite_a_document_of_the_same_asset_only(client, asset_id):
    document = upload(client, asset_id, title="Datasheet sintético").json()["document"]
    other = create_asset(client, plant_tag="TAG-X", serial_number="X")
    other_document = upload(client, other["id"]).json()["document"]
    url = f"{ASSETS}/{asset_id}/attributes/frame"
    body = {"value": "Carcasa", "source_type": "datasheet", "source_reference": "Página 2"}

    foreign = client.put(url, json={**body, "source_document_id": other_document["id"]})
    assert foreign.status_code == 422
    assert foreign.json()["error"]["code"] == "invalid_source_document"

    saved = client.put(url, json={**body, "source_document_id": document["id"]})
    assert saved.status_code == 200, saved.text
    assert saved.json()["source_document"] == {
        "id": document["id"],
        "title": "Datasheet sintético",
    }


def test_unknown_asset_and_document(client):
    assert upload(client, "no-existe").status_code == 404
    assert client.get(f"{DOCUMENTS}/no-existe").status_code == 404


def test_documents_persist_after_restart(app, client, asset_id, tmp_path):
    document = upload(client, asset_id).json()["document"]
    restarted = create_app(
        Settings(
            database_url=str(app.state.engine.url),
            environment="test",
            cors_origins="http://localhost:5173",
            storage_root=tmp_path / "storage",
        )
    )
    with TestClient(restarted) as second:
        assert second.get(f"{DOCUMENTS}/{document['id']}/versions/1/content").content == PDF
    restarted.state.engine.dispose()


def test_metadata_has_every_document_table():
    assert {"documents", "document_versions"} <= set(Base.metadata.tables)


def test_rename_changes_visible_and_download_name_but_not_the_original(client, asset_id):
    document = upload(client, asset_id, "informe.pdf").json()["document"]
    url = f"{DOCUMENTS}/{document['id']}"

    renamed = client.patch(url, json={"title": "Datasheet bomba A"})
    assert renamed.status_code == 200, renamed.text
    body = renamed.json()
    # La extensión se conserva aunque no se escriba.
    assert body["title"] == "Datasheet bomba A.pdf"
    assert body["current_version"]["original_filename"] == "informe.pdf"

    content = client.get(f"{url}/versions/1/content")
    assert content.content == PDF
    assert "filename*=UTF-8''Datasheet%20bomba%20A.pdf" in content.headers["content-disposition"]

    events = client.get(f"{ASSETS}/{asset_id}/audit").json()["items"]
    event = next(item for item in events if item["action"] == "document_renamed")
    assert event["changes"]["before"] == "informe.pdf"
    assert event["changes"]["after"] == "Datasheet bomba A.pdf"


@pytest.mark.parametrize("title", ["", "   ", ".pdf", "a/b", "dos:puntos", "x" * 300])
def test_rename_rejects_invalid_names(client, asset_id, title):
    document = upload(client, asset_id).json()["document"]
    response = client.patch(f"{DOCUMENTS}/{document['id']}", json={"title": title})
    assert response.status_code == 422


def test_rename_rejects_a_name_already_in_the_folder(client, asset_id):
    upload(client, asset_id, "manual.pdf")
    other = upload(client, asset_id, "otro.pdf", PDF + b"x").json()["document"]
    response = client.patch(f"{DOCUMENTS}/{other['id']}", json={"title": "MANUAL"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "name_taken"
