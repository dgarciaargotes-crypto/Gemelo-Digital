"""Endpoints del Hito 3D: evaluaciones, referencias normativas e historial cronológico."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.security import Actor, get_actor
from app.database.session import get_db
from app.models.enums import (
    CatalogStatus,
    NormativeValidation,
    TestCategory,
)
from app.models.evaluation import TestEvaluation
from app.schemas.evaluation import (
    ClassificationCreate,
    ClassificationRead,
    ClassificationUpdate,
    EvaluationCorrection,
    EvaluationCreate,
    EvaluationExecutionBrief,
    EvaluationListResponse,
    EvaluationRead,
    EvaluationReferenceRead,
    EvaluationVoid,
    NormativeReferenceCreate,
    NormativeReferenceRead,
    NormativeReferenceUpdate,
    TimelineEvent,
    TimelineResponse,
    UnitTestCondition,
    UnitTestConditionList,
)
from app.schemas.test import SourceDocumentRead, TestTypeBrief
from app.services import test_evaluations as service

router = APIRouter(tags=["PRUEBA_MOTOR · Evaluaciones e historial"])

DbSession = Annotated[Session, Depends(get_db)]
ActorInfo = Annotated[Actor, Depends(get_actor)]
SourceKind = Literal["engineer", "contractor_report", "rule"]


def _evaluation(db: Session, evaluation: TestEvaluation) -> EvaluationRead:
    execution = evaluation.execution
    version = evaluation.source_version
    source = (
        SourceDocumentRead(
            document_id=version.document_id,
            version_id=version.id,
            version_number=version.version_number,
            title=version.document.title,
            original_filename=version.original_filename,
        )
        if version is not None
        else None
    )
    return EvaluationRead(
        id=evaluation.id,
        execution_id=evaluation.execution_id,
        asset_id=evaluation.asset_id,
        execution=EvaluationExecutionBrief(
            id=execution.id,
            test_type=TestTypeBrief.model_validate(execution.test_type),
            executed_at=execution.executed_at,
            modality=execution.modality,
            status=execution.status,
            revision_number=execution.revision_number,
        ),
        source_kind=evaluation.source_kind,
        classification=ClassificationRead.model_validate(evaluation.classification)
        if evaluation.classification
        else None,
        result=evaluation.result,
        findings=evaluation.findings,
        observations=evaluation.observations,
        justification=evaluation.justification,
        recommendations=evaluation.recommendations,
        evaluator_name=evaluation.evaluator_name,
        evaluator_role=evaluation.evaluator_role,
        evaluated_at=evaluation.evaluated_at,
        reported_by_organization=evaluation.reported_by_organization,
        source_document=source,
        source_locator=evaluation.source_locator,
        references=[
            EvaluationReferenceRead(
                reference_id=item.reference_id,
                organization=item.reference.organization,
                code=item.reference.code,
                title=item.reference.title,
                edition=item.reference.edition,
                year=item.reference.year,
                validation_status=item.reference.validation_status,
                clause=item.clause,
                note=item.note,
            )
            for item in evaluation.references
        ],
        status=evaluation.status,
        void_reason=evaluation.void_reason,
        voided_by_name=evaluation.voided_by_name,
        voided_at=evaluation.voided_at,
        replaces_id=evaluation.replaces_id,
        replaced_by_id=service.replaced_by_id(db, evaluation.id),
        created_by=evaluation.created_by,
        created_at=evaluation.created_at,
    )


# --- Referencias normativas ----------------------------------------------------


@router.get(
    "/normative-references",
    response_model=list[NormativeReferenceRead],
    summary="Catálogo de referencias normativas",
)
def list_references(
    db: DbSession,
    test_category: TestCategory | None = None,
    validation_status: NormativeValidation | None = None,
    reference_status: Annotated[CatalogStatus | None, Query(alias="status")] = None,
) -> list[NormativeReferenceRead]:
    items = service.list_references(
        db,
        test_category=test_category.value if test_category else None,
        validation_status=validation_status.value if validation_status else None,
        status=reference_status.value if reference_status else None,
    )
    return [NormativeReferenceRead.model_validate(item) for item in items]


@router.post(
    "/normative-references",
    response_model=NormativeReferenceRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar una referencia normativa",
)
def create_reference(
    payload: NormativeReferenceCreate, db: DbSession, actor: ActorInfo
) -> NormativeReferenceRead:
    return NormativeReferenceRead.model_validate(
        service.create_reference(db, payload, actor=actor.identifier)
    )


@router.patch(
    "/normative-references/{reference_id}",
    response_model=NormativeReferenceRead,
    summary="Actualizar una referencia normativa o su estado de validación",
)
def update_reference(
    reference_id: str, payload: NormativeReferenceUpdate, db: DbSession, actor: ActorInfo
) -> NormativeReferenceRead:
    return NormativeReferenceRead.model_validate(
        service.update_reference(db, reference_id, payload, actor=actor.identifier)
    )


# --- Clasificaciones -----------------------------------------------------------


@router.get(
    "/evaluation-classifications",
    response_model=list[ClassificationRead],
    summary="Clasificaciones configurables de evaluación",
)
def list_classifications(
    db: DbSession,
    classification_status: Annotated[CatalogStatus | None, Query(alias="status")] = None,
) -> list[ClassificationRead]:
    items = service.list_classifications(
        db, status=classification_status.value if classification_status else None
    )
    return [ClassificationRead.model_validate(item) for item in items]


@router.post(
    "/evaluation-classifications",
    response_model=ClassificationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear una clasificación",
)
def create_classification(
    payload: ClassificationCreate, db: DbSession, actor: ActorInfo
) -> ClassificationRead:
    return ClassificationRead.model_validate(
        service.create_classification(db, payload, actor=actor.identifier)
    )


@router.patch(
    "/evaluation-classifications/{classification_id}",
    response_model=ClassificationRead,
    summary="Actualizar o desactivar una clasificación",
)
def update_classification(
    classification_id: str, payload: ClassificationUpdate, db: DbSession, actor: ActorInfo
) -> ClassificationRead:
    return ClassificationRead.model_validate(
        service.update_classification(db, classification_id, payload, actor=actor.identifier)
    )


# --- Evaluaciones --------------------------------------------------------------


@router.get(
    "/test-executions/{execution_id}/evaluations",
    response_model=list[EvaluationRead],
    summary="Evaluaciones técnicas de una prueba",
)
def list_execution_evaluations(
    execution_id: str, db: DbSession, include_voided: bool = True
) -> list[EvaluationRead]:
    items = service.list_for_execution(db, execution_id, include_voided=include_voided)
    return [_evaluation(db, item) for item in items]


@router.post(
    "/test-executions/{execution_id}/evaluations",
    response_model=EvaluationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar la evaluación técnica de una prueba aprobada",
)
def create_evaluation(
    execution_id: str, payload: EvaluationCreate, db: DbSession, actor: ActorInfo
) -> EvaluationRead:
    return _evaluation(
        db, service.create_evaluation(db, execution_id, payload, actor=actor.identifier)
    )


@router.post(
    "/test-evaluations/{evaluation_id}/void",
    response_model=EvaluationRead,
    summary="Anular una evaluación, con motivo",
)
def void_evaluation(
    evaluation_id: str, payload: EvaluationVoid, db: DbSession, actor: ActorInfo
) -> EvaluationRead:
    return _evaluation(
        db, service.void_evaluation(db, evaluation_id, payload, actor=actor.identifier)
    )


@router.post(
    "/test-evaluations/{evaluation_id}/correct",
    response_model=EvaluationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Corregir una evaluación conservando la anterior",
)
def correct_evaluation(
    evaluation_id: str, payload: EvaluationCorrection, db: DbSession, actor: ActorInfo
) -> EvaluationRead:
    return _evaluation(
        db, service.correct_evaluation(db, evaluation_id, payload, actor=actor.identifier)
    )


@router.get(
    "/assets/{asset_id}/test-evaluations",
    response_model=EvaluationListResponse,
    summary="Evaluaciones técnicas de un motor, con filtros",
)
def list_asset_evaluations(
    asset_id: str,
    db: DbSession,
    category: TestCategory | None = None,
    classification_id: Annotated[str | None, Query(max_length=36)] = None,
    source_kind: SourceKind | None = None,
    evaluator: Annotated[str | None, Query(max_length=160)] = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    include_voided: bool = False,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> EvaluationListResponse:
    items, total = service.list_for_asset(
        db,
        asset_id,
        category=category.value if category else None,
        classification_id=classification_id,
        source_kind=source_kind,
        evaluator=evaluator,
        date_from=date_from,
        date_to=date_to,
        include_voided=include_voided,
        page=page,
        page_size=page_size,
    )
    return EvaluationListResponse(
        items=[_evaluation(db, item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


# --- Historial cronológico -----------------------------------------------------


def _timeline_event(item: dict[str, Any]) -> TimelineEvent:
    classification = item.get("classification")
    return TimelineEvent(
        **{
            **item,
            "test_type": TestTypeBrief.model_validate(item["test_type"]),
            "classification": ClassificationRead.model_validate(classification)
            if classification is not None
            else None,
        }
    )


@router.get(
    "/assets/{asset_id}/test-timeline",
    response_model=TimelineResponse,
    summary="Historial cronológico de pruebas, estados y evaluaciones de un motor",
)
def asset_timeline(
    asset_id: str,
    db: DbSession,
    category: TestCategory | None = None,
    kind: Annotated[list[str] | None, Query(max_length=20)] = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    order: Literal["asc", "desc"] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=500)] = 100,
) -> TimelineResponse:
    items, total = service.timeline(
        db,
        asset_id,
        category=category.value if category else None,
        kinds=kind,
        date_from=date_from,
        date_to=date_to,
        order=order,
        page=page,
        page_size=page_size,
    )
    return TimelineResponse(
        items=[_timeline_event(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/units/{unit_code}/test-conditions",
    response_model=UnitTestConditionList,
    summary="Clasificación vigente de cada motor de la unidad, por tipo de prueba",
)
def unit_test_conditions(unit_code: str, db: DbSession) -> UnitTestConditionList:
    return UnitTestConditionList(
        items=[
            UnitTestCondition(
                asset_id=item["asset_id"],
                category=item["category"],
                classification=ClassificationRead.model_validate(item["classification"]),
                executed_at=item["executed_at"],
                source_kind=item["source_kind"],
                evaluation_id=item["evaluation_id"],
                execution_id=item["execution_id"],
            )
            for item in service.latest_conditions_for_unit(db, unit_code)
        ]
    )
