"""Evaluaciones técnicas, referencias normativas e historial cronológico (Hito 3D).

Reglas:
- Una evaluación se registra sobre una prueba aprobada y no la modifica.
- La clasificación la elige una persona entre las configuradas; el sistema no
  la deduce ni calcula índices.
- Una evaluación no se edita ni se borra: se anula con motivo o se corrige,
  y la corrección conserva la anterior.
- Una referencia normativa suspendida, obsoleta o inactiva no se cita en
  evaluaciones nuevas. El catálogo no guarda límites.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.text import normalize_key
from app.models.audit_event import AuditEvent
from app.models.enums import (
    CatalogStatus,
    EvaluationSource,
    ExecutionStatus,
    MeasurementStatus,
    NormativeValidation,
    TestCategory,
)
from app.models.evaluation import (
    EvaluationClassification,
    NormativeReference,
    TestEvaluation,
    TestEvaluationReference,
)
from app.models.test import TestExecution, TestType
from app.schemas.evaluation import (
    ClassificationCreate,
    ClassificationUpdate,
    EvaluationCorrection,
    EvaluationCreate,
    EvaluationVoid,
    NormativeReferenceCreate,
    NormativeReferenceUpdate,
)
from app.services import audit
from app.services.test_executions import (
    _as_utc,
    _get_asset,
    get_execution_or_404,
    resolve_source_document,
)

FUTURE_TOLERANCE = timedelta(minutes=10)
NOT_CITABLE = {NormativeValidation.SUSPENDED.value, NormativeValidation.OBSOLETE.value}
# Acciones de auditoría de una ejecución que forman parte del historial técnico.
TIMELINE_ACTIONS = {
    "created": "registered",
    "created_as_revision": "revision_registered",
    "submitted": "submitted",
    "returned_to_draft": "returned_to_draft",
    "approved": "approved",
    "rejected": "rejected",
    "superseded": "superseded",
}
TIMELINE_KINDS = {
    "test_executed",
    *TIMELINE_ACTIONS.values(),
    "evaluation_registered",
    "evaluation_voided",
}


def utc_now() -> datetime:
    return datetime.now(UTC)


# --- Referencias normativas ----------------------------------------------------


def reference_key(organization: str, code: str, edition: str | None) -> str:
    return normalize_key(f"{organization}|{code}|{edition or ''}") or ""


def get_reference_or_404(session: Session, reference_id: str) -> NormativeReference:
    reference = session.get(NormativeReference, reference_id)
    if reference is None:
        raise ApiError(404, "normative_reference_not_found", "La referencia normativa no existe.")
    return reference


def list_references(
    session: Session,
    *,
    test_category: str | None = None,
    validation_status: str | None = None,
    status: str | None = None,
) -> list[NormativeReference]:
    query = select(NormativeReference)
    if test_category:
        query = query.where(NormativeReference.test_category == test_category)
    if validation_status:
        query = query.where(NormativeReference.validation_status == validation_status)
    if status:
        query = query.where(NormativeReference.status == status)
    return list(
        session.scalars(
            query.order_by(
                NormativeReference.organization, NormativeReference.code, NormativeReference.year
            )
        ).all()
    )


def _check_validation(status: str, validated_by: str | None) -> None:
    needs_name = {NormativeValidation.VERIFIED.value, NormativeValidation.APPROVED.value}
    if status in needs_name and not validated_by:
        raise ApiError(
            422,
            "validator_required",
            "Indique quién verificó o aprobó la referencia.",
        )


def create_reference(
    session: Session, payload: NormativeReferenceCreate, *, actor: str
) -> NormativeReference:
    key = reference_key(payload.organization, payload.code, payload.edition)
    if session.scalar(select(NormativeReference.id).where(NormativeReference.reference_key == key)):
        raise ApiError(
            409,
            "normative_reference_exists",
            "Ya existe esa referencia con el mismo organismo, código y edición.",
        )
    _check_validation(payload.validation_status.value, payload.validated_by)
    data = payload.model_dump()
    data["validation_status"] = payload.validation_status.value
    data["test_category"] = payload.test_category.value if payload.test_category else None
    data["edition_status"] = payload.edition_status.value if payload.edition_status else None
    reference = NormativeReference(**data, reference_key=key, created_by=actor)
    if payload.validation_status != NormativeValidation.PENDING:
        reference.validated_at = utc_now()
    session.add(reference)
    session.flush()
    audit.record(
        session,
        entity_type="normative_reference",
        entity_id=reference.id,
        action="created",
        actor=actor,
        changes={"code": reference.code, "edition": reference.edition},
    )
    session.commit()
    session.refresh(reference)
    return reference


def update_reference(
    session: Session, reference_id: str, payload: NormativeReferenceUpdate, *, actor: str
) -> NormativeReference:
    reference = get_reference_or_404(session, reference_id)
    if reference.row_version != payload.version:
        raise ApiError(
            409,
            "version_conflict",
            "La referencia cambió mientras la editaba. Recargue e intente de nuevo.",
        )
    data = payload.model_dump(exclude_unset=True, exclude={"version"})
    for field in ("validation_status", "status", "test_category", "edition_status"):
        if data.get(field) is not None:
            data[field] = data[field].value
    if data.get("title") is None:
        data.pop("title", None)
    for field in ("validation_status", "status"):
        if field in data and data[field] is None:
            data.pop(field)

    changes: dict[str, Any] = {}
    for field, value in data.items():
        before = getattr(reference, field)
        if before != value:
            changes[field] = {"before": before, "after": value}
            setattr(reference, field, value)
    if not changes:
        return reference
    if "edition" in changes:
        key = reference_key(reference.organization, reference.code, reference.edition)
        clash = session.scalar(
            select(NormativeReference.id).where(
                NormativeReference.reference_key == key, NormativeReference.id != reference.id
            )
        )
        if clash:
            raise ApiError(
                409,
                "normative_reference_exists",
                "Ya existe esa referencia con el mismo organismo, código y edición.",
            )
        reference.reference_key = key
    _check_validation(reference.validation_status, reference.validated_by)
    if "validation_status" in changes:
        pending = reference.validation_status == NormativeValidation.PENDING.value
        reference.validated_at = None if pending else utc_now()
    reference.row_version += 1
    audit.record(
        session,
        entity_type="normative_reference",
        entity_id=reference.id,
        action="updated",
        actor=actor,
        changes=changes,
    )
    session.commit()
    session.refresh(reference)
    return reference


# --- Clasificaciones -----------------------------------------------------------


def get_classification_or_404(session: Session, classification_id: str) -> EvaluationClassification:
    item = session.get(EvaluationClassification, classification_id)
    if item is None:
        raise ApiError(404, "classification_not_found", "La clasificación no existe.")
    return item


def list_classifications(
    session: Session, *, status: str | None = None
) -> list[EvaluationClassification]:
    query = select(EvaluationClassification)
    if status:
        query = query.where(EvaluationClassification.status == status)
    return list(
        session.scalars(
            query.order_by(EvaluationClassification.severity_order, EvaluationClassification.code)
        ).all()
    )


def create_classification(
    session: Session, payload: ClassificationCreate, *, actor: str
) -> EvaluationClassification:
    exists = session.scalar(
        select(EvaluationClassification.id).where(EvaluationClassification.code == payload.code)
    )
    if exists:
        raise ApiError(409, "classification_exists", "Ya existe una clasificación con ese código.")
    item = EvaluationClassification(**payload.model_dump(), created_by=actor)
    session.add(item)
    session.flush()
    audit.record(
        session,
        entity_type="evaluation_classification",
        entity_id=item.id,
        action="created",
        actor=actor,
        changes={"code": item.code, "name": item.name},
    )
    session.commit()
    session.refresh(item)
    return item


def update_classification(
    session: Session, classification_id: str, payload: ClassificationUpdate, *, actor: str
) -> EvaluationClassification:
    item = get_classification_or_404(session, classification_id)
    if item.row_version != payload.version:
        raise ApiError(
            409,
            "version_conflict",
            "La clasificación cambió mientras la editaba. Recargue e intente de nuevo.",
        )
    data = payload.model_dump(exclude_unset=True, exclude={"version"})
    if data.get("status") is not None:
        data["status"] = data["status"].value
    changes: dict[str, Any] = {}
    for field, value in data.items():
        if value is None and field != "description":
            continue
        before = getattr(item, field)
        if before != value:
            changes[field] = {"before": before, "after": value}
            setattr(item, field, value)
    if not changes:
        return item
    item.row_version += 1
    audit.record(
        session,
        entity_type="evaluation_classification",
        entity_id=item.id,
        action="updated",
        actor=actor,
        changes=changes,
    )
    session.commit()
    session.refresh(item)
    return item


# --- Evaluaciones --------------------------------------------------------------


def get_evaluation_or_404(session: Session, evaluation_id: str) -> TestEvaluation:
    evaluation = session.get(TestEvaluation, evaluation_id)
    if evaluation is None:
        raise ApiError(404, "evaluation_not_found", "La evaluación no existe.")
    return evaluation


def replaced_by_id(session: Session, evaluation_id: str) -> str | None:
    return session.scalar(
        select(TestEvaluation.id).where(TestEvaluation.replaces_id == evaluation_id)
    )


def _build(
    session: Session,
    execution: TestExecution,
    payload: EvaluationCreate,
    *,
    actor: str,
    replaces_id: str | None = None,
) -> TestEvaluation:
    if execution.status != ExecutionStatus.APPROVED.value:
        raise ApiError(
            409,
            "execution_not_approved",
            "Solo se evalúa una prueba aprobada y vigente. "
            "Apruebe la prueba antes de registrar su evaluación.",
        )
    evaluated_at = _as_utc(payload.evaluated_at) if payload.evaluated_at else utc_now()
    if evaluated_at > utc_now() + FUTURE_TOLERANCE:
        raise ApiError(422, "evaluated_in_future", "La fecha de la evaluación está en el futuro.")
    if evaluated_at < _as_utc(execution.executed_at):
        raise ApiError(
            422,
            "evaluated_before_test",
            "La evaluación no puede ser anterior a la fecha de la prueba.",
        )

    classification = None
    if payload.classification_id:
        classification = get_classification_or_404(session, payload.classification_id)
        if classification.status != CatalogStatus.ACTIVE.value:
            raise ApiError(
                422, "classification_inactive", "La clasificación elegida está inactiva."
            )

    version_id = resolve_source_document(session, execution, payload.source_document_id)
    evaluation = TestEvaluation(
        execution_id=execution.id,
        asset_id=execution.asset_id,
        source_kind=payload.source_kind,
        classification_id=classification.id if classification else None,
        result=payload.result,
        findings=payload.findings,
        observations=payload.observations,
        justification=payload.justification,
        recommendations=payload.recommendations,
        evaluator_name=payload.evaluator_name,
        evaluator_role=payload.evaluator_role,
        evaluated_at=evaluated_at,
        reported_by_organization=payload.reported_by_organization,
        source_document_version_id=version_id,
        source_locator=payload.source_locator,
        replaces_id=replaces_id,
        created_by=actor,
    )
    session.add(evaluation)
    session.flush()
    for sequence, item in enumerate(payload.references):
        reference = session.get(NormativeReference, item.reference_id)
        if reference is None:
            raise ApiError(
                422, "normative_reference_not_found", "Una referencia normativa citada no existe."
            )
        if reference.status != CatalogStatus.ACTIVE.value or (
            reference.validation_status in NOT_CITABLE
        ):
            raise ApiError(
                422,
                "normative_reference_not_citable",
                f"La referencia {reference.code} está inactiva, suspendida u obsoleta "
                "y no se puede citar en una evaluación nueva.",
            )
        session.add(
            TestEvaluationReference(
                evaluation_id=evaluation.id,
                reference_id=reference.id,
                clause=item.clause,
                note=item.note,
                sequence=sequence,
            )
        )
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=execution.id,
        action="evaluation_added",
        actor=actor,
        changes={
            "evaluation_id": evaluation.id,
            "source_kind": evaluation.source_kind,
            "classification": classification.code if classification else None,
            "evaluator_name": evaluation.evaluator_name,
            "replaces": replaces_id,
        },
    )
    return evaluation


def create_evaluation(
    session: Session, execution_id: str, payload: EvaluationCreate, *, actor: str
) -> TestEvaluation:
    execution = get_execution_or_404(session, execution_id)
    evaluation = _build(session, execution, payload, actor=actor)
    session.commit()
    session.refresh(evaluation)
    return evaluation


def _void(
    session: Session, evaluation: TestEvaluation, *, reason: str, name: str, actor: str
) -> None:
    if evaluation.status == MeasurementStatus.VOIDED.value:
        raise ApiError(409, "evaluation_already_voided", "La evaluación ya está anulada.")
    evaluation.status = MeasurementStatus.VOIDED.value
    evaluation.void_reason = reason
    evaluation.voided_by_name = name
    evaluation.voided_at = utc_now()
    audit.record(
        session,
        entity_type="test_execution",
        entity_id=evaluation.execution_id,
        action="evaluation_voided",
        actor=actor,
        changes={"evaluation_id": evaluation.id, "reason": reason, "voided_by_name": name},
    )


def void_evaluation(
    session: Session, evaluation_id: str, payload: EvaluationVoid, *, actor: str
) -> TestEvaluation:
    evaluation = get_evaluation_or_404(session, evaluation_id)
    _void(session, evaluation, reason=payload.reason, name=payload.voided_by_name, actor=actor)
    session.commit()
    session.refresh(evaluation)
    return evaluation


def correct_evaluation(
    session: Session, evaluation_id: str, payload: EvaluationCorrection, *, actor: str
) -> TestEvaluation:
    """Anula la evaluación vigente y registra su corrección en una sola operación."""

    previous = get_evaluation_or_404(session, evaluation_id)
    if previous.status == MeasurementStatus.VOIDED.value:
        raise ApiError(409, "evaluation_already_voided", "La evaluación ya está anulada.")
    if payload.evaluation.source_kind != previous.source_kind:
        raise ApiError(
            422,
            "source_kind_mismatch",
            "La corrección conserva el origen de la evaluación. "
            "Para otro origen registre una evaluación nueva.",
        )
    execution = get_execution_or_404(session, previous.execution_id)
    try:
        corrected = _build(
            session, execution, payload.evaluation, actor=actor, replaces_id=previous.id
        )
        _void(
            session,
            previous,
            reason=payload.reason,
            name=payload.evaluation.evaluator_name,
            actor=actor,
        )
        session.commit()
    except Exception:
        session.rollback()
        raise
    session.refresh(corrected)
    return corrected


def list_for_execution(
    session: Session, execution_id: str, *, include_voided: bool = True
) -> list[TestEvaluation]:
    get_execution_or_404(session, execution_id)
    query = select(TestEvaluation).where(TestEvaluation.execution_id == execution_id)
    if not include_voided:
        query = query.where(TestEvaluation.status == MeasurementStatus.ACTIVE.value)
    return list(
        session.scalars(
            query.order_by(TestEvaluation.evaluated_at.desc(), TestEvaluation.created_at.desc())
        ).all()
    )


def _check_category(category: str | None) -> None:
    if category and category not in {item.value for item in TestCategory}:
        raise ApiError(422, "invalid_category", "La categoría no es válida.")


def list_for_asset(
    session: Session,
    asset_id: str,
    *,
    category: str | None = None,
    classification_id: str | None = None,
    source_kind: str | None = None,
    evaluator: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    include_voided: bool = False,
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[TestEvaluation], int]:
    _get_asset(session, asset_id)
    _check_category(category)
    query = (
        select(TestEvaluation)
        .join(TestExecution, TestExecution.id == TestEvaluation.execution_id)
        .join(TestType, TestType.id == TestExecution.test_type_id)
        .where(TestEvaluation.asset_id == asset_id)
    )
    if category:
        query = query.where(TestType.category == category)
    if classification_id:
        query = query.where(TestEvaluation.classification_id == classification_id)
    if source_kind:
        if source_kind not in {item.value for item in EvaluationSource}:
            raise ApiError(422, "invalid_source_kind", "El origen de la evaluación no es válido.")
        query = query.where(TestEvaluation.source_kind == source_kind)
    if evaluator:
        query = query.where(TestEvaluation.evaluator_name.ilike(f"%{evaluator.strip()}%"))
    if date_from and date_to and _as_utc(date_from) > _as_utc(date_to):
        raise ApiError(422, "invalid_range", "La fecha inicial es posterior a la final.")
    if date_from is not None:
        query = query.where(TestEvaluation.evaluated_at >= _as_utc(date_from))
    if date_to is not None:
        query = query.where(TestEvaluation.evaluated_at <= _as_utc(date_to))
    if not include_voided:
        query = query.where(TestEvaluation.status == MeasurementStatus.ACTIVE.value)
    total = int(session.scalar(select(func.count()).select_from(query.subquery())) or 0)
    items = list(
        session.scalars(
            query.order_by(TestEvaluation.evaluated_at.desc(), TestEvaluation.created_at.desc())
            .limit(page_size)
            .offset((page - 1) * page_size)
        ).all()
    )
    return items, total


def active_counts(session: Session, execution_ids: list[str]) -> dict[str, int]:
    """Cantidad de evaluaciones vigentes por ejecución."""

    if not execution_ids:
        return {}
    rows = session.execute(
        select(TestEvaluation.execution_id, func.count())
        .where(
            TestEvaluation.execution_id.in_(execution_ids),
            TestEvaluation.status == MeasurementStatus.ACTIVE.value,
        )
        .group_by(TestEvaluation.execution_id)
    ).all()
    return {execution_id: int(count) for execution_id, count in rows}


# --- Historial cronológico -----------------------------------------------------


def _event_time(value: datetime) -> datetime:
    # audit_events guarda UTC sin zona (es anterior a ADR-017).
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def timeline(
    session: Session,
    asset_id: str,
    *,
    category: str | None = None,
    kinds: list[str] | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    order: str = "desc",
    page: int = 1,
    page_size: int = 100,
) -> tuple[list[dict[str, Any]], int]:
    """Hechos del historial técnico de un motor, ordenados por fecha.

    Reúne la fecha de cada prueba, sus cambios de estado (auditoría) y sus
    evaluaciones. No interpreta ni resume resultados.
    """

    _get_asset(session, asset_id)
    _check_category(category)
    if kinds and not set(kinds) <= TIMELINE_KINDS:
        raise ApiError(422, "invalid_kind", "El tipo de hecho no es válido.")
    if date_from and date_to and _as_utc(date_from) > _as_utc(date_to):
        raise ApiError(422, "invalid_range", "La fecha inicial es posterior a la final.")

    query = (
        select(TestExecution)
        .join(TestType, TestType.id == TestExecution.test_type_id)
        .where(TestExecution.asset_id == asset_id)
    )
    if category:
        query = query.where(TestType.category == category)
    executions = {item.id: item for item in session.scalars(query).all()}
    if not executions:
        return [], 0

    def base(execution: TestExecution) -> dict[str, Any]:
        return {
            "execution_id": execution.id,
            "test_type": execution.test_type,
            "modality": execution.modality,
            "execution_status": execution.status,
            "revision_number": execution.revision_number,
            "evaluation_id": None,
            "classification": None,
            "source_kind": None,
            "details": None,
        }

    events: list[dict[str, Any]] = []
    for execution in executions.values():
        events.append(
            {
                **base(execution),
                "id": f"executed-{execution.id}",
                "occurred_at": _as_utc(execution.executed_at),
                "kind": "test_executed",
                "actor_name": execution.responsible_name,
                "summary": execution.procedure,
            }
        )

    audit_rows = session.scalars(
        select(AuditEvent).where(
            AuditEvent.entity_type == "test_execution",
            AuditEvent.entity_id.in_(list(executions)),
            AuditEvent.action.in_(list(TIMELINE_ACTIONS)),
        )
    ).all()
    for row in audit_rows:
        execution = executions[row.entity_id]
        changes = row.changes or {}
        kind = TIMELINE_ACTIONS[row.action]
        actor_name = changes.get("reviewer_name")
        if kind in {"registered", "revision_registered"}:
            actor_name = execution.recorded_by_name or execution.responsible_name
        summary = changes.get("note") or changes.get("reason")
        if kind == "revision_registered":
            summary = execution.revision_reason
        events.append(
            {
                **base(execution),
                "id": f"audit-{row.id}",
                "occurred_at": _event_time(row.occurred_at),
                "kind": kind,
                "actor_name": actor_name,
                "summary": summary,
                "details": {"self_review": changes["self_review"]}
                if kind == "approved" and "self_review" in changes
                else None,
            }
        )

    evaluations = session.scalars(
        select(TestEvaluation).where(TestEvaluation.execution_id.in_(list(executions)))
    ).all()
    for evaluation in evaluations:
        execution = executions[evaluation.execution_id]
        common = {
            **base(execution),
            "evaluation_id": evaluation.id,
            "classification": evaluation.classification,
            "source_kind": evaluation.source_kind,
        }
        events.append(
            {
                **common,
                "id": f"evaluation-{evaluation.id}",
                "occurred_at": _as_utc(evaluation.evaluated_at),
                "kind": "evaluation_registered",
                "actor_name": evaluation.evaluator_name,
                "summary": evaluation.result,
                "details": {
                    "status": evaluation.status,
                    "reported_by_organization": evaluation.reported_by_organization,
                },
            }
        )
        if evaluation.voided_at is not None:
            events.append(
                {
                    **common,
                    "id": f"evaluation-voided-{evaluation.id}",
                    "occurred_at": _as_utc(evaluation.voided_at),
                    "kind": "evaluation_voided",
                    "actor_name": evaluation.voided_by_name,
                    "summary": evaluation.void_reason,
                }
            )

    if kinds:
        events = [item for item in events if item["kind"] in kinds]
    if date_from is not None:
        start = _as_utc(date_from)
        events = [item for item in events if item["occurred_at"] >= start]
    if date_to is not None:
        end = _as_utc(date_to)
        events = [item for item in events if item["occurred_at"] <= end]
    events.sort(key=lambda item: (item["occurred_at"], item["id"]), reverse=order != "asc")
    total = len(events)
    start_index = (page - 1) * page_size
    return events[start_index : start_index + page_size], total


# Categorías con señal propia en las tarjetas de la unidad. La eléctrica sale de
# los informes consolidados (FR-14), no de estas evaluaciones.
CONDITION_CATEGORIES = (TestCategory.VIBRATION.value, TestCategory.THERMOGRAPHY.value)


def latest_conditions_for_unit(session: Session, unit_code: str) -> list[dict[str, Any]]:
    """Clasificación vigente de cada motor de la unidad, por tipo de prueba.

    Toma la evaluación activa con clasificación de la prueba MÁS RECIENTE (fecha de
    ejecución, no de registro), sin contar ejecuciones reemplazadas. No calcula ni
    deduce nada: repite la clasificación que registró la persona o el informe.
    """

    from app.models.asset import Asset
    from app.models.unit import Unit

    unit = session.scalar(select(Unit).where(Unit.code == unit_code))
    if unit is None:
        raise ApiError(404, "unit_not_found", "La unidad solicitada no existe.")
    rows = session.execute(
        select(TestEvaluation, TestType.category, TestExecution.executed_at)
        .join(TestExecution, TestExecution.id == TestEvaluation.execution_id)
        .join(TestType, TestType.id == TestExecution.test_type_id)
        .join(Asset, Asset.id == TestEvaluation.asset_id)
        .where(
            Asset.unit_id == unit.id,
            TestType.category.in_(CONDITION_CATEGORIES),
            TestEvaluation.status == MeasurementStatus.ACTIVE.value,
            TestEvaluation.classification_id.is_not(None),
            TestExecution.status != ExecutionStatus.SUPERSEDED.value,
        )
        .order_by(
            TestExecution.executed_at.desc(),
            TestEvaluation.evaluated_at.desc(),
            TestEvaluation.created_at.desc(),
        )
    ).all()
    latest: dict[tuple[str, str], dict[str, Any]] = {}
    for evaluation, category, executed_at in rows:
        key = (evaluation.asset_id, category)
        if key in latest:
            continue
        latest[key] = {
            "asset_id": evaluation.asset_id,
            "category": category,
            "classification": evaluation.classification,
            "executed_at": executed_at,
            "source_kind": evaluation.source_kind,
            "evaluation_id": evaluation.id,
            "execution_id": evaluation.execution_id,
        }
    return list(latest.values())
