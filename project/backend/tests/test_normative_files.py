"""Sección «Normativas»: PDF adjuntos a cada referencia normativa."""

from __future__ import annotations

import pymupdf
from app.database.normative_seed import ANNOTATIONS, seed_normative_catalog
from app.models.audit_event import AuditEvent
from sqlalchemy import select

API = "/api/v1"


def _pdf(text: str = "Vista previa", pages: int = 2) -> bytes:
    doc = pymupdf.open()
    for number in range(pages):
        doc.new_page().insert_text((72, 72), f"{text} {number + 1}")
    data = doc.tobytes()
    doc.close()
    return data


def _reference(client, code: str = "IEEE Std 43") -> dict:
    references = client.get(f"{API}/normative-references").json()
    return next(item for item in references if item["code"] == code)


def _upload(client, reference_id: str, content: bytes, **form):
    return client.post(
        f"{API}/normative-references/{reference_id}/files",
        files={"file": ("IEEE-43.pdf", content, "application/pdf")},
        data=form,
    )


def test_attach_view_and_remove_a_normative_pdf(app, client):
    with app.state.session_factory() as session:
        seed_normative_catalog(session)
    reference = _reference(client)
    content = _pdf()

    response = _upload(
        client,
        reference["id"],
        content,
        kind="vista_previa",
        source_url="https://example.org/preview.pdf",
    )
    assert response.status_code == 201, response.text
    item = response.json()
    assert item["kind"] == "vista_previa"
    assert item["title"] == "Vista previa oficial · IEEE Std 43"
    assert item["page_count"] == 2
    assert item["source_url"] == "https://example.org/preview.pdf"

    # El catálogo trae los PDF de cada norma.
    assert [f["id"] for f in _reference(client)["files"]] == [item["id"]]

    # Se sirve el original exacto, en línea, para el visor PDF.
    shown = client.get(f"{API}/normative-files/{item['id']}/content")
    assert shown.status_code == 200
    assert shown.content == content
    assert shown.headers["content-disposition"].startswith("inline")
    assert "IEEE-43.pdf" in shown.headers["content-disposition"]

    # El mismo PDF no se adjunta dos veces a la misma norma.
    duplicate = _upload(client, reference["id"], content)
    assert duplicate.status_code == 409

    # Quitarlo lo oculta de la sección; el original queda en el almacenamiento.
    assert client.delete(f"{API}/normative-files/{item['id']}").status_code == 204
    assert _reference(client)["files"] == []
    assert client.get(f"{API}/normative-files/{item['id']}/content").status_code == 404
    with app.state.session_factory() as session:
        actions = session.scalars(
            select(AuditEvent.action).where(AuditEvent.entity_id == item["id"])
        ).all()
    assert actions == ["normative_file_added", "normative_file_removed"]

    # Tras quitarlo, el mismo PDF se puede volver a adjuntar.
    again = _upload(client, reference["id"], content, kind="norma_completa", title="Copia GECELCA")
    assert again.status_code == 201
    assert again.json()["title"] == "Copia GECELCA"


def test_only_pdf_files_are_accepted(app, client):
    with app.state.session_factory() as session:
        seed_normative_catalog(session)
    reference = _reference(client)
    assert _upload(client, reference["id"], b"no es un pdf").status_code == 415
    assert _upload(client, reference["id"], b"").status_code == 422
    missing = _upload(client, "no-existe", _pdf())
    assert missing.status_code == 404


def test_seed_adds_report_standards_and_usage_notes(app, client):
    with app.state.session_factory() as session:
        first = seed_normative_catalog(session)
        second = seed_normative_catalog(session)
    assert first.references_annotated == len(ANNOTATIONS)
    # Solo completa campos vacíos: la segunda vez no cambia nada.
    assert second.references_annotated == 0

    ieee_43 = _reference(client)
    assert "Megger S1-1568" in ieee_43["usage_note"]
    assert ieee_43["edition_status"] == "por_verificar"
    # La edición sigue sin registrar: el informe solo la menciona.
    assert ieee_43["edition"] is None

    neta = _reference(client, "ANSI/NETA ATS")
    assert neta["test_category"] == "thermography"
    assert neta["edition"] == "2009"
    assert neta["edition_status"] == "reemplazada"
    assert {"IEEE Std 115", "IEEE Std 62.2"} <= {
        item["code"] for item in client.get(f"{API}/normative-references").json()
    }
