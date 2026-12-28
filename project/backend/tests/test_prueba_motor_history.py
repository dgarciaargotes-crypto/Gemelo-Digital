"""PRUEBA_MOTOR, Hito 3D: evaluaciones, referencias normativas e historial cronológico.

Todos los datos son sintéticos de DEMOSTRACIÓN. Las referencias llevan el
prefijo DEMO y no describen ninguna norma real; los textos no corresponden a
ningún motor ni informe real.
"""

from __future__ import annotations

from datetime import timedelta

from app.database.normative_seed import (
    CLASSIFICATIONS,
    NORMATIVE_REFERENCES,
    seed_normative_catalog,
)
from app.models.audit_event import AuditEvent
from sqlalchemy import select
from tests.test_prueba_motor_core import (
    API,
    NOW,
    approved_execution,
    basic_values,
    demo_type,
    iso,
    make_asset,
    new_execution,
    submit,
)
from tests.test_prueba_motor_electrical import library_upload


def make_reference(client, code="DEMO-REF-1", expect=201, **fields):
    body = {
        "organization": "DEMO",
        "code": code,
        "title": "Referencia sintética de demostración",
        "edition": "2026",
        "year": 2026,
        "test_category": "electrical",
        **fields,
    }
    response = client.post(f"{API}/normative-references", json=body)
    assert response.status_code == expect, response.text
    return response.json()


def make_classification(client, code="DEMO_OK", expect=201, **fields):
    body = {"code": code, "name": "Clasificación DEMO", "severity_order": 10, **fields}
    response = client.post(f"{API}/evaluation-classifications", json=body)
    assert response.status_code == expect, response.text
    return response.json()


def evaluate(client, execution, expect=201, **fields):
    body = {
        "result": "Resultado DEMO de la evaluación.",
        "evaluator_name": "Ingeniera Evaluadora DEMO",
        **fields,
    }
    response = client.post(f"{API}/test-executions/{execution['id']}/evaluations", json=body)
    assert response.status_code == expect, response.text
    return response.json()


# --- Referencias normativas ---------------------------------------------------


def test_reference_keeps_every_required_field(client):
    created = make_reference(
        client,
        scope="Alcance DEMO.",
        applicable_clause="Cláusula DEMO 4.2",
        source_document="Documento DEMO",
    )
    assert created["organization"] == "DEMO"
    assert created["edition"] == "2026"
    assert created["year"] == 2026
    assert created["test_category"] == "electrical"
    assert created["scope"] == "Alcance DEMO."
    assert created["applicable_clause"] == "Cláusula DEMO 4.2"
    assert created["source_document"] == "Documento DEMO"
    # Una referencia nueva nunca nace aprobada.
    assert created["validation_status"] == "referencia_pendiente"
    assert created["validated_at"] is None


def test_same_reference_and_edition_is_not_duplicated(client):
    make_reference(client)
    duplicate = make_reference(client, code="demo-ref-1", expect=409)
    assert duplicate["error"]["code"] == "normative_reference_exists"
    # Otra edición de la misma referencia sí es un registro distinto.
    make_reference(client, edition="2030", year=2030)


def test_approving_a_reference_requires_who_validated_it(client):
    reference = make_reference(client)
    url = f"{API}/normative-references/{reference['id']}"
    missing = client.patch(
        url, json={"version": reference["row_version"], "validation_status": "aprobada_para_uso"}
    )
    assert missing.status_code == 422
    assert missing.json()["error"]["code"] == "validator_required"

    approved = client.patch(
        url,
        json={
            "version": reference["row_version"],
            "validation_status": "aprobada_para_uso",
            "validated_by": "Responsable Técnico DEMO",
        },
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["validation_status"] == "aprobada_para_uso"
    assert approved.json()["validated_at"] is not None

    stale = client.patch(url, json={"version": reference["row_version"], "scope": "Otro."})
    assert stale.status_code == 409


def test_reference_list_filters_by_category(client):
    make_reference(client)
    make_reference(client, code="DEMO-VIB", test_category="vibration")
    listed = client.get(f"{API}/normative-references", params={"test_category": "vibration"})
    assert [item["code"] for item in listed.json()] == ["DEMO-VIB"]


# --- Clasificaciones configurables ---------------------------------------------


def test_classifications_are_configurable(client):
    created = make_classification(client)
    assert created["status"] == "active"
    make_classification(client, expect=409)
    make_classification(client, code="demo con espacio ñ", expect=422)

    updated = client.patch(
        f"{API}/evaluation-classifications/{created['id']}",
        json={"version": created["row_version"], "name": "Nombre nuevo", "status": "inactive"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["name"] == "Nombre nuevo"
    active = client.get(f"{API}/evaluation-classifications", params={"status": "active"})
    assert active.json() == []


# --- Evaluaciones --------------------------------------------------------------


def test_evaluation_keeps_every_field_and_its_references(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    classification = make_classification(client)
    reference = make_reference(client)

    evaluation = evaluate(
        client,
        execution,
        classification_id=classification["id"],
        findings="Hallazgo DEMO.",
        observations="Observación DEMO.\nSegunda línea.",
        justification="Justificación DEMO.",
        recommendations="Recomendación DEMO.",
        evaluator_role="Ingeniería DEMO",
        references=[
            {"reference_id": reference["id"], "clause": "Tabla DEMO 3", "note": "Nota DEMO"}
        ],
    )
    assert evaluation["source_kind"] == "engineer"
    assert evaluation["classification"]["code"] == "DEMO_OK"
    assert evaluation["result"] == "Resultado DEMO de la evaluación."
    assert evaluation["findings"] == "Hallazgo DEMO."
    assert evaluation["observations"] == "Observación DEMO.\nSegunda línea."
    assert evaluation["justification"] == "Justificación DEMO."
    assert evaluation["recommendations"] == "Recomendación DEMO."
    assert evaluation["evaluator_name"] == "Ingeniera Evaluadora DEMO"
    assert evaluation["execution"]["id"] == execution["id"]
    assert evaluation["asset_id"] == asset["id"]
    cited = evaluation["references"][0]
    assert cited["code"] == "DEMO-REF-1"
    assert cited["clause"] == "Tabla DEMO 3"
    # La cita muestra que la referencia sigue sin validar.
    assert cited["validation_status"] == "referencia_pendiente"

    listed = client.get(f"{API}/test-executions/{execution['id']}/evaluations").json()
    assert [item["id"] for item in listed] == [evaluation["id"]]


def test_evaluation_does_not_change_the_test(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    evaluate(client, execution)
    after = client.get(f"{API}/test-executions/{execution['id']}").json()
    assert after["status"] == "approved"
    assert after["row_version"] == execution["row_version"]
    assert after["measurements"] == execution["measurements"]


def test_only_approved_tests_are_evaluated(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    draft = basic_values(client, new_execution(client, asset["id"], test_type["id"]))
    assert evaluate(client, draft, expect=409)["error"]["code"] == "execution_not_approved"
    pending = submit(client, draft)
    assert evaluate(client, pending, expect=409)["error"]["code"] == "execution_not_approved"
    assert client.post(f"{API}/test-executions/no-existe/evaluations", json={}).status_code == 422


def test_classification_is_never_assigned_by_the_system(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    make_classification(client)
    evaluation = evaluate(client, execution)
    assert evaluation["classification"] is None
    # El origen «regla» está reservado: ningún endpoint lo acepta.
    assert evaluate(client, execution, source_kind="rule", expect=422)


def test_evaluation_rejects_invalid_data(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client), days_ago=2)
    reference = make_reference(client)

    evaluate(client, execution, result="  ", expect=422)
    evaluate(client, execution, evaluator_name="", expect=422)
    future = (NOW + timedelta(days=2)).isoformat()
    assert evaluate(client, execution, evaluated_at=future, expect=422)["error"]["code"] == (
        "evaluated_in_future"
    )
    assert evaluate(client, execution, evaluated_at=iso(10), expect=422)["error"]["code"] == (
        "evaluated_before_test"
    )
    assert evaluate(client, execution, classification_id="no-existe", expect=404)
    missing = evaluate(client, execution, references=[{"reference_id": "no-existe"}], expect=422)
    assert missing["error"]["code"] == "normative_reference_not_found"
    twice = [{"reference_id": reference["id"]}, {"reference_id": reference["id"]}]
    evaluate(client, execution, references=twice, expect=422)
    # Nada quedó guardado a medias.
    assert client.get(f"{API}/test-executions/{execution['id']}/evaluations").json() == []


def test_suspended_reference_and_inactive_classification_are_not_used(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    reference = make_reference(client)
    classification = make_classification(client)
    client.patch(
        f"{API}/normative-references/{reference['id']}",
        json={"version": reference["row_version"], "validation_status": "obsoleta"},
    )
    client.patch(
        f"{API}/evaluation-classifications/{classification['id']}",
        json={"version": classification["row_version"], "status": "inactive"},
    )
    blocked = evaluate(
        client, execution, references=[{"reference_id": reference["id"]}], expect=422
    )
    assert blocked["error"]["code"] == "normative_reference_not_citable"
    inactive = evaluate(client, execution, classification_id=classification["id"], expect=422)
    assert inactive["error"]["code"] == "classification_inactive"


def test_contractor_condition_cites_the_report_of_the_same_motor(client):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO B", tag="DEMO-TAG-B")
    execution = approved_execution(client, asset, demo_type(client))
    report = library_upload(client, asset, name="informe-contratista-demo.pdf")
    foreign = library_upload(client, other, name="informe-otro-motor-demo.pdf")

    evaluate(client, execution, source_kind="contractor_report", expect=422)
    evaluate(
        client,
        execution,
        source_kind="contractor_report",
        source_document_id=report["id"],
        expect=422,
    )
    wrong = evaluate(
        client,
        execution,
        source_kind="contractor_report",
        reported_by_organization="Contratista DEMO",
        source_document_id=foreign["id"],
        expect=422,
    )
    assert wrong["error"]["code"] == "invalid_source_document"

    reported = evaluate(
        client,
        execution,
        source_kind="contractor_report",
        reported_by_organization="Contratista DEMO",
        source_document_id=report["id"],
        source_locator="Página DEMO 11",
    )
    assert reported["source_kind"] == "contractor_report"
    assert reported["reported_by_organization"] == "Contratista DEMO"
    assert reported["source_document"]["document_id"] == report["id"]
    assert reported["source_locator"] == "Página DEMO 11"

    # La evaluación del ingeniero y la del informe conviven sin mezclarse.
    evaluate(client, execution)
    kinds = client.get(
        f"{API}/assets/{asset['id']}/test-evaluations", params={"source_kind": "engineer"}
    ).json()
    assert kinds["total"] == 1
    assert kinds["items"][0]["source_kind"] == "engineer"


def test_void_keeps_the_evaluation_with_its_reason(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    evaluation = evaluate(client, execution)
    url = f"{API}/test-evaluations/{evaluation['id']}/void"

    assert client.post(url, json={"reason": "", "voided_by_name": "DEMO"}).status_code == 422
    voided = client.post(
        url, json={"reason": "Se registró en la prueba equivocada.", "voided_by_name": "Ing. DEMO"}
    )
    assert voided.status_code == 200, voided.text
    body = voided.json()
    assert body["status"] == "voided"
    assert body["void_reason"] == "Se registró en la prueba equivocada."
    assert body["voided_by_name"] == "Ing. DEMO"
    assert body["result"] == evaluation["result"]
    assert (
        client.post(url, json={"reason": "Otra vez.", "voided_by_name": "DEMO"}).status_code == 409
    )

    # Sigue consultable; el listado del motor la oculta salvo que se pida.
    assert len(client.get(f"{API}/test-executions/{execution['id']}/evaluations").json()) == 1
    hidden = client.get(f"{API}/assets/{asset['id']}/test-evaluations").json()
    assert hidden["total"] == 0
    shown = client.get(
        f"{API}/assets/{asset['id']}/test-evaluations", params={"include_voided": True}
    ).json()
    assert shown["total"] == 1


def test_correction_keeps_the_previous_evaluation(client):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    original = evaluate(client, execution)

    response = client.post(
        f"{API}/test-evaluations/{original['id']}/correct",
        json={
            "reason": "El resultado tenía un error de redacción.",
            "evaluation": {
                "result": "Resultado DEMO corregido.",
                "evaluator_name": "Ingeniera Evaluadora DEMO",
            },
        },
    )
    assert response.status_code == 201, response.text
    corrected = response.json()
    assert corrected["replaces_id"] == original["id"]
    assert corrected["result"] == "Resultado DEMO corregido."
    assert corrected["status"] == "active"

    history = {
        item["id"]: item
        for item in client.get(f"{API}/test-executions/{execution['id']}/evaluations").json()
    }
    previous = history[original["id"]]
    assert previous["status"] == "voided"
    assert previous["result"] == original["result"]
    assert previous["void_reason"] == "El resultado tenía un error de redacción."
    assert previous["replaced_by_id"] == corrected["id"]

    # Una evaluación anulada no se corrige otra vez, y una corrección inválida
    # no anula la vigente.
    again = client.post(
        f"{API}/test-evaluations/{original['id']}/correct",
        json={"reason": "Otra.", "evaluation": {"result": "Otro.", "evaluator_name": "DEMO"}},
    )
    assert again.status_code == 409
    bad = client.post(
        f"{API}/test-evaluations/{corrected['id']}/correct",
        json={
            "reason": "Con clasificación inexistente.",
            "evaluation": {
                "result": "Otro resultado.",
                "evaluator_name": "DEMO",
                "classification_id": "no-existe",
            },
        },
    )
    assert bad.status_code == 404
    current = client.get(
        f"{API}/test-executions/{execution['id']}/evaluations", params={"include_voided": False}
    ).json()
    assert [item["id"] for item in current] == [corrected["id"]]


def test_evaluation_is_recorded_in_the_test_trace(client, app):
    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    evaluation = evaluate(client, execution)
    client.post(
        f"{API}/test-evaluations/{evaluation['id']}/void",
        json={"reason": "Motivo DEMO.", "voided_by_name": "DEMO"},
    )
    events = client.get(f"{API}/test-executions/{execution['id']}/history").json()["events"]
    actions = [item["action"] for item in events]
    assert "evaluation_added" in actions
    assert "evaluation_voided" in actions
    with app.state.session_factory() as session:
        stored = session.scalars(
            select(AuditEvent).where(AuditEvent.action == "evaluation_added")
        ).one()
        assert stored.changes["evaluation_id"] == evaluation["id"]


def test_asset_evaluations_filter_and_stay_with_their_motor(client):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO B", tag="DEMO-TAG-B")
    test_type = demo_type(client)
    classification = make_classification(client)
    first = approved_execution(client, asset, test_type, days_ago=5)
    second = approved_execution(client, asset, test_type, days_ago=2)
    foreign = approved_execution(client, other, test_type, days_ago=3)
    evaluate(client, first, evaluated_at=iso(4), classification_id=classification["id"])
    evaluate(client, second, evaluated_at=iso(1), evaluator_name="Otro Evaluador DEMO")
    evaluate(client, foreign)

    url = f"{API}/assets/{asset['id']}/test-evaluations"
    everything = client.get(url).json()
    assert everything["total"] == 2
    # Del más reciente al más antiguo.
    assert [item["execution_id"] for item in everything["items"]] == [second["id"], first["id"]]
    assert all(item["asset_id"] == asset["id"] for item in everything["items"])

    by_class = client.get(url, params={"classification_id": classification["id"]}).json()
    assert [item["execution_id"] for item in by_class["items"]] == [first["id"]]
    by_person = client.get(url, params={"evaluator": "otro evaluador"}).json()
    assert [item["execution_id"] for item in by_person["items"]] == [second["id"]]
    by_date = client.get(url, params={"date_from": iso(3)}).json()
    assert [item["execution_id"] for item in by_date["items"]] == [second["id"]]
    assert client.get(url, params={"category": "vibration"}).json()["total"] == 0
    assert client.get(url, params={"date_from": iso(1), "date_to": iso(3)}).status_code == 422
    assert client.get(f"{API}/assets/no-existe/test-evaluations").status_code == 404


# --- Historial cronológico -----------------------------------------------------


def test_timeline_orders_tests_states_and_evaluations(client):
    asset = make_asset(client)
    test_type = demo_type(client)
    old = approved_execution(client, asset, test_type, days_ago=30)
    recent = approved_execution(client, asset, test_type, days_ago=3)
    evaluation = evaluate(client, old, evaluated_at=iso(20))

    timeline = client.get(f"{API}/assets/{asset['id']}/test-timeline").json()
    events = timeline["items"]
    assert timeline["total"] == len(events)
    times = [item["occurred_at"] for item in events]
    assert times == sorted(times, reverse=True)

    kinds = {item["kind"] for item in events}
    assert {"test_executed", "registered", "submitted", "approved"} <= kinds
    assert "evaluation_registered" in kinds

    executed = [item for item in events if item["kind"] == "test_executed"]
    assert [item["execution_id"] for item in executed] == [recent["id"], old["id"]]
    assert executed[0]["actor_name"] == "Técnico DEMO"
    assert executed[0]["test_type"]["code"] == "DEMO_IR"

    approved = next(item for item in events if item["kind"] == "approved")
    assert approved["actor_name"] == "Ingeniero Revisor DEMO"
    registered = next(item for item in events if item["kind"] == "evaluation_registered")
    assert registered["evaluation_id"] == evaluation["id"]
    assert registered["execution_id"] == old["id"]
    assert registered["summary"] == "Resultado DEMO de la evaluación."

    ascending = client.get(
        f"{API}/assets/{asset['id']}/test-timeline", params={"order": "asc"}
    ).json()["items"]
    assert ascending[0]["kind"] == "test_executed"
    assert ascending[0]["execution_id"] == old["id"]


def test_timeline_filters_by_kind_date_and_category(client):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO B", tag="DEMO-TAG-B")
    test_type = demo_type(client)
    old = approved_execution(client, asset, test_type, days_ago=30)
    approved_execution(client, asset, test_type, days_ago=3)
    approved_execution(client, other, test_type, days_ago=4)
    evaluation = evaluate(client, old, evaluated_at=iso(20))
    client.post(
        f"{API}/test-evaluations/{evaluation['id']}/void",
        json={"reason": "Motivo DEMO.", "voided_by_name": "Ing. DEMO"},
    )
    url = f"{API}/assets/{asset['id']}/test-timeline"

    only_tests = client.get(url, params={"kind": "test_executed"}).json()
    assert only_tests["total"] == 2
    assert {item["kind"] for item in only_tests["items"]} == {"test_executed"}

    evaluations = client.get(
        url, params={"kind": ["evaluation_registered", "evaluation_voided"]}
    ).json()["items"]
    assert [item["kind"] for item in evaluations] == ["evaluation_voided", "evaluation_registered"]
    assert evaluations[0]["summary"] == "Motivo DEMO."
    assert evaluations[0]["actor_name"] == "Ing. DEMO"

    window = client.get(
        url, params={"kind": "test_executed", "date_from": iso(40), "date_to": iso(10)}
    ).json()["items"]
    assert [item["execution_id"] for item in window] == [old["id"]]

    assert client.get(url, params={"category": "vibration"}).json()["total"] == 0
    assert client.get(url, params={"kind": "inventado"}).status_code == 422
    paged = client.get(url, params={"page_size": 2, "page": 2}).json()
    assert len(paged["items"]) == 2
    assert paged["total"] > 4
    # Ningún hecho de otro motor.
    everything = client.get(url, params={"page_size": 500}).json()["items"]
    foreign = client.get(f"{API}/assets/{other['id']}/test-executions").json()["items"][0]["id"]
    assert foreign not in {item["execution_id"] for item in everything}
    assert client.get(f"{API}/assets/no-existe/test-timeline").status_code == 404


def test_timeline_shows_revisions_and_rejections(client):
    asset = make_asset(client)
    original = approved_execution(client, asset, demo_type(client), days_ago=5)
    revision = client.post(
        f"{API}/test-executions/{original['id']}/revisions",
        json={
            "version": original["row_version"],
            "reason": "Motivo DEMO de la revisión.",
            "requested_by_name": "Ingeniero DEMO",
        },
    ).json()
    pending = submit(client, revision)
    client.post(
        f"{API}/test-executions/{pending['id']}/reject",
        json={
            "version": pending["row_version"],
            "reviewer_name": "Revisor DEMO",
            "reason": "Rechazo DEMO.",
        },
    )
    events = client.get(f"{API}/assets/{asset['id']}/test-timeline").json()["items"]
    registered = next(item for item in events if item["kind"] == "revision_registered")
    assert registered["execution_id"] == revision["id"]
    assert registered["revision_number"] == 2
    assert registered["summary"] == "Motivo DEMO de la revisión."
    rejected = next(item for item in events if item["kind"] == "rejected")
    assert rejected["actor_name"] == "Revisor DEMO"
    assert rejected["summary"] == "Rechazo DEMO."


# --- Persistencia y semilla ----------------------------------------------------


def test_evaluations_survive_a_backend_restart(client, app):
    from app.main import create_app
    from fastapi.testclient import TestClient

    asset = make_asset(client)
    execution = approved_execution(client, asset, demo_type(client))
    reference = make_reference(client)
    evaluation = evaluate(client, execution, references=[{"reference_id": reference["id"]}])

    restarted = create_app(app.state.settings)
    try:
        with TestClient(restarted) as fresh:
            stored = fresh.get(f"{API}/test-executions/{execution['id']}/evaluations").json()
            assert [item["id"] for item in stored] == [evaluation["id"]]
            assert stored[0]["references"][0]["reference_id"] == reference["id"]
            assert fresh.get(f"{API}/assets/{asset['id']}/test-timeline").json()["total"] > 0
    finally:
        restarted.state.engine.dispose()


def test_seed_is_idempotent_and_never_loads_limits(app, client):
    with app.state.session_factory() as session:
        first = seed_normative_catalog(session)
        second = seed_normative_catalog(session)
    assert first.references_created == len(NORMATIVE_REFERENCES)
    assert first.classifications_created == len(CLASSIFICATIONS)
    assert second.references_created == 0
    assert second.classifications_created == 0
    assert second.references_skipped == len(NORMATIVE_REFERENCES)

    references = client.get(f"{API}/normative-references").json()
    assert len(references) == len(NORMATIVE_REFERENCES)
    # Ninguna referencia sembrada está aprobada ni trae cláusulas.
    assert {item["validation_status"] for item in references} == {"referencia_pendiente"}
    assert all(item["applicable_clause"] is None for item in references)
    # Las referencias que el usuario entregó sin edición se conservan sin edición.
    ieee_43 = next(item for item in references if item["code"] == "IEEE Std 43")
    assert ieee_43["edition"] is None
    assert ieee_43["year"] is None

    codes = [item["code"] for item in client.get(f"{API}/evaluation-classifications").json()]
    assert codes == ["NORMAL", "OBSERVACION", "PRECAUCION", "SEVERO", "NO_APLICA", "NO_TEST"]


# --- Señal de condición por tipo de prueba en la unidad -------------------------


def test_unit_conditions_use_the_latest_test_of_each_category(client):
    asset = make_asset(client)
    other = make_asset(client, name="Motor DEMO B", tag="DEMO-TAG-B")
    vibration = demo_type(client, code="DEMO_VIB", category="vibration")
    thermo = demo_type(client, code="DEMO_TERMO", category="thermography")
    electrical = demo_type(client)
    ok = make_classification(client, code="DEMO_OK")
    bad = make_classification(client, code="DEMO_MAL", name="Mal DEMO", severity_order=30)

    # La prueba más reciente manda aunque su evaluación se haya registrado antes.
    newest = approved_execution(client, asset, vibration, days_ago=2)
    evaluate(client, newest, classification_id=bad["id"], evaluated_at=iso(1.5))
    older = approved_execution(client, asset, vibration, days_ago=10)
    evaluate(client, older, classification_id=ok["id"], evaluated_at=iso(1))
    # Termografía sin clasificación y eléctricas: no aportan señal aquí.
    evaluate(client, approved_execution(client, asset, thermo, days_ago=3))
    evaluate(client, approved_execution(client, other, electrical), classification_id=ok["id"])
    # Una evaluación anulada no cuenta.
    voided = evaluate(
        client, approved_execution(client, other, thermo), classification_id=bad["id"]
    )
    client.post(
        f"{API}/test-evaluations/{voided['id']}/void",
        json={"reason": "Error DEMO.", "voided_by_name": "Revisor DEMO"},
    ).raise_for_status()

    response = client.get(f"{API}/units/U1/test-conditions")
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert [(i["asset_id"], i["category"], i["classification"]["code"]) for i in items] == [
        (asset["id"], "vibration", "DEMO_MAL")
    ]
    assert items[0]["execution_id"] == newest["id"]
    assert items[0]["source_kind"] == "engineer"

    assert client.get(f"{API}/units/U2/test-conditions").json()["items"] == []
    missing = client.get(f"{API}/units/U9/test-conditions")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "unit_not_found"
