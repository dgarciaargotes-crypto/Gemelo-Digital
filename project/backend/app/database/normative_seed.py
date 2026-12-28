"""Semilla del Hito 3D: referencias normativas y clasificaciones de evaluación.

Origen de los datos:
- Referencias con edición: `docs/NORMAS_TECNICAS.md`, secciones A, B y C
  (ediciones consultadas en catálogos oficiales el 2026-10-29).
- Referencias sin edición: lista entregada por el usuario el 2026-11-09
  (`docs/NORMAS_TECNICAS.md` §F), registradas tal como llegaron.
- Clasificaciones: niveles del contrato `gecelca.informe-pruebas-motor/1.0`,
  con el texto del propio contrato.

Todas las referencias entran como `referencia_pendiente`. La semilla no carga
cláusulas, límites ni valores: esos datos los registra y aprueba una persona.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.evaluation import EvaluationClassification, NormativeReference
from app.schemas.evaluation import ClassificationCreate, NormativeReferenceCreate
from app.services import audit, test_evaluations

ACTOR = "seed-catalog"
USER_LIST = "Lista de referencias entregada por el usuario el 2026-11-09."
PENDING_EDITION = (
    "Edición no indicada. Registrar la edición consultada y las cláusulas antes de usarla "
    "como criterio."
)


def _ref(
    organization: str,
    code: str,
    title: str,
    *,
    edition: str | None = None,
    year: int | None = None,
    category: str | None = None,
    scope: str | None = None,
    source: str | None = None,
    note: str | None = None,
) -> dict[str, Any]:
    return {
        "organization": organization,
        "code": code,
        "title": title,
        "edition": edition,
        "year": year,
        "test_category": category,
        "scope": scope,
        "source_document": source,
        "validation_note": note,
    }


NORMATIVE_REFERENCES: list[dict[str, Any]] = [
    # --- docs/NORMAS_TECNICAS.md §A: pruebas eléctricas -------------------------
    _ref(
        "IEC",
        "IEC 60034-27-4",
        "Measurement of insulation resistance and polarization index of winding insulation "
        "of rotating electrical machines",
        edition="2018",
        year=2018,
        category="electrical",
        scope="Resistencia de aislamiento e índice de polarización de devanados de máquinas "
        "rotativas.",
        source="https://webstore.iec.ch/en/publication/31645",
    ),
    _ref(
        "IEC",
        "IEC 60034-27-3",
        "Dielectric dissipation factor measurement on stator winding insulation of rotating "
        "electrical machines",
        edition="2015",
        year=2015,
        category="electrical",
        scope="Tan delta y capacitancia. Alcance descrito para máquinas de 6 kV o más con "
        "recubrimientos conductores de ranura.",
        source="https://webstore.iec.ch/en/publication/23948",
    ),
    _ref(
        "IEC",
        "IEC 60034-27-1",
        "Off-line partial discharge measurements on the winding insulation",
        edition="2017",
        year=2017,
        category="electrical",
        scope="Descargas parciales fuera de línea.",
        source="https://webstore.iec.ch/en/publication/29254",
    ),
    _ref(
        "IEC",
        "IEC 60034-27-2",
        "On-line partial discharge measurements on the stator winding insulation",
        edition="2023",
        year=2023,
        category="electrical",
        scope="Descargas parciales en línea. Máquinas no alimentadas por convertidor, de 3 kV "
        "o más.",
        source="https://webstore.iec.ch/en/publication/64620",
    ),
    _ref(
        "IEEE",
        "IEEE 522",
        "Guide for Testing Turn Insulation of Form-Wound Stator Coils for AC Electric Machines",
        edition="2023",
        year=2023,
        category="electrical",
        scope="Aislamiento entre espiras de bobinas estatóricas de forma bobinada.",
        source="https://standards.ieee.org/ieee/522/6940/",
    ),
    _ref(
        "IEC",
        "IEC 60034-1",
        "Rotating electrical machines: Rating and performance",
        edition="2026",
        year=2026,
        category="electrical",
        scope="Características nominales y desempeño. No es un criterio de diagnóstico predictivo.",
        source="https://webstore.iec.ch/en/publication/89961",
    ),
    _ref(
        "ANSI/NETA",
        "ANSI/NETA MTS",
        "Standard for Maintenance Testing Specifications for Electrical Power Equipment "
        "and Systems",
        edition="2023",
        year=2023,
        category="electrical",
        scope="Pruebas e inspecciones de mantenimiento; incluye maquinaria rotativa.",
        source="https://www.netaworld.org/standards/ansi-neta-mts",
    ),
    # --- docs/NORMAS_TECNICAS.md §B: vibración ---------------------------------
    _ref(
        "ISO",
        "ISO 20816-1",
        "Mechanical vibration: Measurement and evaluation of machine vibration. Part 1: "
        "General guidelines",
        edition="2026",
        year=2026,
        category="vibration",
        scope="Principios generales de medición y evaluación.",
        source="https://www.iso.org/standard/89921.html",
    ),
    _ref(
        "ISO",
        "ISO 20816-3",
        "Mechanical vibration: Measurement and evaluation of machine vibration. Part 3: "
        "Industrial machines with operating speeds between 120 r/min and 30 000 r/min",
        edition="2026",
        year=2026,
        category="vibration",
        scope="Evaluación in situ de máquinas industriales dentro de su ámbito.",
        source="https://www.iso.org/standard/89922.html",
    ),
    _ref(
        "ISO",
        "ISO 13373-1",
        "Condition monitoring and diagnostics of machines: Vibration condition monitoring. "
        "Part 1: General procedures",
        edition="2002",
        year=2002,
        category="vibration",
        scope="Procedimientos generales de medición y recolección de datos de vibración.",
        source="https://www.iso.org/standard/21831.html",
    ),
    # --- docs/NORMAS_TECNICAS.md §C: termografía -------------------------------
    _ref(
        "ISO",
        "ISO 18434-1",
        "Condition monitoring and diagnostics of machines: Thermography. Part 1: General "
        "procedures",
        edition="2008",
        year=2008,
        category="thermography",
        scope="Procedimientos de termografía y requisitos de informes.",
        source="https://www.iso.org/standard/41648.html",
    ),
    _ref(
        "ASTM",
        "ASTM E1934",
        "Standard Guide for Examining Electrical and Mechanical Equipment with Infrared "
        "Thermography",
        edition="99a(2024)",
        year=2024,
        category="thermography",
        scope="Contenido documentado de inspecciones termográficas.",
        source="https://store.astm.org/e1934-99ar24.html",
    ),
    # --- docs/NORMAS_TECNICAS.md §F: lista del usuario, sin edición -------------
    _ref(
        "IEEE",
        "IEEE Std 112",
        "IEEE Standard Test Procedure for Polyphase Induction Motors and Generators",
        category="electrical",
        source=USER_LIST,
        note=PENDING_EDITION,
    ),
    _ref(
        "IEEE",
        "IEEE Std 1415",
        "IEEE Guide for Induction Machinery Maintenance Testing and Failure Analysis",
        category="electrical",
        source=USER_LIST,
        note=PENDING_EDITION,
    ),
    _ref(
        "IEEE",
        "IEEE Std 43",
        "IEEE Recommended practices for testing insulation resistance of rotating machinery",
        category="electrical",
        source=USER_LIST,
        note=PENDING_EDITION
        + " IEEE 43-2013 figura como inactiva en el catálogo de IEEE: confirmar cuál se usa.",
    ),
    _ref(
        "IEEE",
        "IEEE Std 286",
        "IEEE Recommended practice for measurements of power factor tip-up of electrical "
        "machinery stator coil insulation",
        category="electrical",
        source=USER_LIST,
        note=PENDING_EDITION,
    ),
    _ref(
        "IEEE",
        "IEEE Std 519",
        "IEEE Recommended Practices and Requirements for Harmonic Control in Electrical "
        "Power Systems",
        category="electrical",
        source=USER_LIST,
        note=PENDING_EDITION,
    ),
    _ref(
        "NEMA",
        "NEMA MG-1",
        "Motors and Generators",
        category="electrical",
        source=USER_LIST,
        note=PENDING_EDITION,
    ),
    _ref(
        "EPRI",
        "EPRI Motors",
        "Motors",
        category="electrical",
        source=USER_LIST,
        note="Documento de referencia. Identificar el documento exacto y su edición.",
    ),
    _ref(
        "DOBLE",
        "DOBLE Rotating Machinery",
        "Reference Book on Rotating Machinery",
        category="electrical",
        source=USER_LIST,
        note="Documento de referencia. Registrar edición y páginas antes de usarlo como criterio.",
    ),
    _ref(
        "ABB-MARCOMBO",
        "ABB-MARCOMBO Mantenimiento",
        "Técnicas para el mantenimiento y diagnóstico de máquinas eléctricas rotativas",
        category="electrical",
        source=USER_LIST,
        note="Documento de referencia. Registrar edición y páginas antes de usarlo como criterio.",
    ),
    _ref(
        "ABECEDARIO",
        "ABECEDARIO Motores de inducción",
        "Motores de inducción: Técnicas de mantenimiento predictivo",
        category="electrical",
        source=USER_LIST,
        note="Documento de referencia. Identificar el documento exacto y su edición.",
    ),
    _ref(
        "ISO",
        "ISO 10816",
        "Vibración mecánica: Evaluación de la vibración en una máquina mediante medidas en "
        "partes no rotativas",
        edition="1995",
        year=1995,
        category="vibration",
        source=USER_LIST,
        note="Entregada como «ISO 10816-1995». Confirmar la parte de la norma y la clase de "
        "máquina. La serie ISO 20816 recoge ediciones posteriores.",
    ),
]

# --- Sección «Normativas» (2026-11-16) -------------------------------------------
# Normas citadas en los informes de GEW que faltaban en el catálogo y la norma
# que el usuario indicó para las pruebas termográficas.
GEW_REPORTS = "Informes de pruebas eléctricas de GEW (U1 2025, U1 2026 y U2 2026)."
NORMATIVE_REFERENCES += [
    _ref(
        "IEEE",
        "IEEE Std 115",
        "IEEE Guide for Test Procedures for Synchronous Machines",
        category="electrical",
        source=GEW_REPORTS,
        note=PENDING_EDITION,
    ),
    _ref(
        "IEEE",
        "IEEE Std 62.2",
        "IEEE Guide for Diagnostic Field Testing of Electric Power Apparatus: Electrical "
        "Machinery",
        category="electrical",
        source=GEW_REPORTS,
        note=PENDING_EDITION,
    ),
    _ref(
        "ANSI/NETA",
        "ANSI/NETA ATS",
        "Standard for Acceptance Testing Specifications for Electrical Power Equipment and "
        "Systems",
        edition="2009",
        year=2009,
        category="thermography",
        scope="Especificaciones de pruebas de aceptación de equipos eléctricos; incluye la "
        "inspección termográfica.",
        source="https://webstore.ansi.org/standards/neta/ansinetaats2009",
        note="Indicada por el usuario el 2026-11-16 para las pruebas termográficas. Registrar "
        "la sección y la tabla que se usan antes de tomarla como criterio.",
    ),
]

# Dónde se usa cada norma y estado de su edición. Solo hechos comprobados: lo que
# dicen los informes de GEW, lo que indicó el usuario y lo que publica el organismo.
# `annotate_normative_catalog` completa estos dos campos si están vacíos.
ANNOTATIONS: dict[tuple[str, str, str | None], dict[str, str]] = {
    ("IEEE", "IEEE Std 43", None): {
        "usage_note": "Citada en los informes de GEW para resistencia de aislamiento, índice "
        "de polarización y Step Voltage (equipo Megger S1-1568). El informe menciona la "
        "edición 2013 («IEEE 43 del 2013»).",
        "edition_status": "por_verificar",
    },
    ("IEEE", "IEEE Std 286", None): {
        "usage_note": "Citada en los informes de GEW para factor de potencia, capacitancia y "
        "Tip-Up (equipo Doble M4000). El informe menciona IEEE 286-2000.",
        "edition_status": "por_verificar",
    },
    ("IEEE", "IEEE Std 115", None): {
        "usage_note": "Citada en los informes de GEW, junto con IEEE Std 62.2, para "
        "resistencia de devanados e inductancia.",
        "edition_status": "por_verificar",
    },
    ("IEEE", "IEEE Std 62.2", None): {
        "usage_note": "Citada en los informes de GEW, junto con IEEE Std 115, para "
        "resistencia de devanados e inductancia.",
        "edition_status": "por_verificar",
    },
    ("IEEE", "IEEE Std 112", None): {
        "usage_note": "Listada en las referencias de los informes de GEW.",
        "edition_status": "por_verificar",
    },
    ("IEEE", "IEEE Std 1415", None): {
        "usage_note": "Listada en las referencias de los informes de GEW.",
        "edition_status": "por_verificar",
    },
    ("IEEE", "IEEE Std 519", None): {
        "usage_note": "Listada en las referencias de los informes de GEW (THD de tensión y de "
        "corriente).",
        "edition_status": "por_verificar",
    },
    ("NEMA", "NEMA MG-1", None): {
        "usage_note": "Listada en las referencias de los informes de GEW (desbalance de "
        "tensión). NEMA anunció en abril de 2021 la descarga digital gratuita de MG 1, "
        "con registro en su tienda en línea.",
        "edition_status": "por_verificar",
    },
    ("EPRI", "EPRI Motors", None): {
        "usage_note": "Listada en las referencias de los informes de GEW.",
    },
    ("DOBLE", "DOBLE Rotating Machinery", None): {
        "usage_note": "Listada en las referencias de los informes de GEW.",
    },
    ("ISO", "ISO 10816", "1995"): {
        "usage_note": "Listada en las referencias de los informes de GEW («ISO 10816-1995»).",
        "edition_status": "reemplazada",
    },
    ("ISO", "ISO 20816-1", "2026"): {
        "usage_note": "Indicada por el usuario el 2026-11-16 para las pruebas de vibraciones "
        "(escrita «ISO 20186»). ISO 20816-1:2016 anuló y reemplazó a ISO 10816-1:1995.",
        "edition_status": "por_verificar",
    },
    ("ISO", "ISO 20816-3", "2026"): {
        "usage_note": "Indicada por el usuario el 2026-11-16 para las pruebas de vibraciones "
        "(escrita «ISO 20186»). Parte aplicable a motores de más de 15 kW.",
        "edition_status": "por_verificar",
    },
    ("ANSI/NETA", "ANSI/NETA ATS", "2009"): {
        "usage_note": "Indicada por el usuario el 2026-11-16 para las pruebas termográficas.",
        "edition_status": "reemplazada",
    },
    ("ISO", "ISO 18434-1", "2008"): {"edition_status": "vigente"},
    ("ISO", "ISO 13373-1", "2002"): {"edition_status": "vigente"},
}


# Niveles y textos del contrato gecelca.informe-pruebas-motor/1.0.
CLASSIFICATIONS: list[dict[str, Any]] = [
    {
        "code": "NORMAL",
        "name": "Normal",
        "description": "Motores en condiciones normales (no requieren intervención).",
        "severity_order": 10,
        "is_condition": True,
    },
    {
        "code": "OBSERVACION",
        "name": "Observación",
        "description": "Motores en estado de observación (aumentar frecuencias de pruebas).",
        "severity_order": 20,
        "is_condition": True,
    },
    {
        "code": "PRECAUCION",
        "name": "Precaución",
        "description": "Motores en condiciones de precaución (requieren intervención planeada).",
        "severity_order": 30,
        "is_condition": True,
    },
    {
        "code": "SEVERO",
        "name": "Severo",
        "description": "Motores en condiciones severas (requieren intervención prioritaria).",
        "severity_order": 40,
        "is_condition": True,
    },
    {
        "code": "NO_APLICA",
        "name": "No aplica",
        "description": "El ensayo no aplica a este motor o a esta campaña.",
        "severity_order": 90,
        "is_condition": False,
    },
    {
        "code": "NO_TEST",
        "name": "No test",
        "description": "Motores no intervenidos.",
        "severity_order": 95,
        "is_condition": False,
    },
]


@dataclass(frozen=True)
class NormativeSeedSummary:
    references_created: int
    references_skipped: int
    classifications_created: int
    classifications_skipped: int
    references_annotated: int = 0


def seed_normative_catalog(session: Session) -> NormativeSeedSummary:
    """Crea lo que falte. No modifica referencias ni clasificaciones existentes."""

    created_refs = skipped_refs = 0
    for definition in NORMATIVE_REFERENCES:
        key = test_evaluations.reference_key(
            definition["organization"], definition["code"], definition["edition"]
        )
        if session.scalar(
            select(NormativeReference.id).where(NormativeReference.reference_key == key)
        ):
            skipped_refs += 1
            continue
        test_evaluations.create_reference(
            session, NormativeReferenceCreate.model_validate(definition), actor=ACTOR
        )
        created_refs += 1

    created_cls = skipped_cls = 0
    for definition in CLASSIFICATIONS:
        if session.scalar(
            select(EvaluationClassification.id).where(
                EvaluationClassification.code == definition["code"]
            )
        ):
            skipped_cls += 1
            continue
        test_evaluations.create_classification(
            session, ClassificationCreate.model_validate(definition), actor=ACTOR
        )
        created_cls += 1
    annotated = annotate_normative_catalog(session)
    return NormativeSeedSummary(created_refs, skipped_refs, created_cls, skipped_cls, annotated)


def annotate_normative_catalog(session: Session) -> int:
    """Completa la nota de uso y el estado de la edición cuando están vacíos."""

    changed = 0
    for (organization, code, edition), fields in ANNOTATIONS.items():
        key = test_evaluations.reference_key(organization, code, edition)
        reference = session.scalar(
            select(NormativeReference).where(NormativeReference.reference_key == key)
        )
        if reference is None:
            continue
        updates = {
            name: value for name, value in fields.items() if getattr(reference, name) is None
        }
        if not updates:
            continue
        for name, value in updates.items():
            setattr(reference, name, value)
        reference.row_version += 1
        audit.record(
            session,
            entity_type="normative_reference",
            entity_id=reference.id,
            action="annotated",
            actor=ACTOR,
            changes={name: {"before": None, "after": value} for name, value in updates.items()},
        )
        changed += 1
    session.commit()
    return changed
