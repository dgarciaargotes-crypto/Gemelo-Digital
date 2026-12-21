"""Catálogo cerrado de parámetros de la hoja de vida de transformadores (ADR-027).

Es la lista de hojas del Excel «Trafo aux U# cuba»: una hoja por parámetro y dos
hojas de relaciones de gases. No se añaden parámetros que la hoja de vida no
tenga. Las relaciones de Rogers y Dornenburg son cocientes de gases; la
aplicación los calcula para las muestras digitadas, pero no emite diagnóstico
(no hay regla aprobada: AGENTS 43). Los diagnósticos importados se transcriben.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.core.text import normalize_search


@dataclass(frozen=True)
class Parameter:
    key: str
    label: str
    unit: str | None
    group: str  # fisicoquimico | gases | rogers | dornenburg
    tab: str  # pestaña (hoja del Excel) donde se muestra
    kind: str = "number"  # number | text
    # Cociente de gases (numerador, denominador) para las relaciones.
    ratio: tuple[str, str] | None = None
    # Texto del subencabezado en las hojas de relaciones.
    header: str | None = None


PARAMETERS: tuple[Parameter, ...] = (
    Parameter("rigidez", "Rigidez dieléctrica", "kV", "fisicoquimico", "Rigidez dieléctrica"),
    Parameter("agua", "Contenido de agua", "ppm", "fisicoquimico", "Contenido de agua"),
    Parameter(
        "neutralizacion",
        "Número de neutralización",
        "mg KOH/g",
        "fisicoquimico",
        "Número de neutralización",
    ),
    Parameter("gravedad", "Gravedad específica", "a 15 °C", "fisicoquimico", "Gravedad específica"),
    Parameter(
        "tension_interfacial",
        "Tensión interfacial",
        "mN/m",
        "fisicoquimico",
        "Tensión interfacial",
    ),
    Parameter("agua_papel", "Agua en papel", "%", "fisicoquimico", "Agua en papel"),
    Parameter("indice_calidad", "Índice de calidad", None, "fisicoquimico", "Índice de calidad"),
    Parameter("fp100", "Factor de potencia a 100 °C", "%", "fisicoquimico", "fp 100 °C"),
    Parameter("fp25", "Factor de potencia a 25 °C", "%", "fisicoquimico", "fp 25 °C"),
    Parameter("h2", "Hidrógeno (H₂)", "ppm", "gases", "Hidrógeno"),
    Parameter("co", "Monóxido de carbono (CO)", "ppm", "gases", "CO"),
    Parameter("ch4", "Metano (CH₄)", "ppm", "gases", "Metano"),
    Parameter("c2h4", "Etileno (C₂H₄)", "ppm", "gases", "Etileno"),
    Parameter("c2h6", "Etano (C₂H₆)", "ppm", "gases", "Etano"),
    Parameter("c2h2", "Acetileno (C₂H₂)", "ppm", "gases", "Acetileno"),
    Parameter(
        "rogers_ch4_h2",
        "CH₄/H₂",
        None,
        "rogers",
        "Relación de Rogers",
        ratio=("ch4", "h2"),
        header="CH4/H2",
    ),
    Parameter(
        "rogers_c2h4_c2h6",
        "C₂H₄/C₂H₆",
        None,
        "rogers",
        "Relación de Rogers",
        ratio=("c2h4", "c2h6"),
        header="C2H4/C2H6",
    ),
    Parameter(
        "rogers_c2h2_c2h4",
        "C₂H₂/C₂H₄",
        None,
        "rogers",
        "Relación de Rogers",
        ratio=("c2h2", "c2h4"),
        header="C2H2/C2H4",
    ),
    Parameter(
        "rogers_diagnostico",
        "Diagnóstico (Rogers)",
        None,
        "rogers",
        "Relación de Rogers",
        kind="text",
        header="Diagnostico",
    ),
    Parameter(
        "dorn_ch4_h2",
        "CH₄/H₂",
        None,
        "dornenburg",
        "Relación de Dornenburg",
        ratio=("ch4", "h2"),
        header="CH4/H2",
    ),
    Parameter(
        "dorn_c2h2_c2h4",
        "C₂H₂/C₂H₄",
        None,
        "dornenburg",
        "Relación de Dornenburg",
        ratio=("c2h2", "c2h4"),
        header="C2H2/C2H4",
    ),
    Parameter(
        "dorn_c2h6_c2h2",
        "C₂H₆/C₂H₂",
        None,
        "dornenburg",
        "Relación de Dornenburg",
        ratio=("c2h6", "c2h2"),
        header="C2H6/C2H2",
    ),
    Parameter(
        "dorn_c2h2_ch4",
        "C₂H₂/CH₄",
        None,
        "dornenburg",
        "Relación de Dornenburg",
        ratio=("c2h2", "ch4"),
        header="C2H2/CH4",
    ),
    Parameter(
        "dorn_diagnostico",
        "Diagnóstico (Dornenburg)",
        None,
        "dornenburg",
        "Relación de Dornenburg",
        kind="text",
        header="Diagnostico",
    ),
)

BY_KEY: dict[str, Parameter] = {p.key: p for p in PARAMETERS}

# Parámetros que se piden al digitar una muestra (las relaciones se calculan).
INPUT_KEYS: tuple[str, ...] = tuple(
    p.key for p in PARAMETERS if p.group in ("fisicoquimico", "gases")
)
RATIO_KEYS: tuple[str, ...] = tuple(p.key for p in PARAMETERS if p.ratio)

# Hoja de una sola columna de valor (columna B) -> parámetro.
_SINGLE_SHEETS: dict[str, str] = {
    "rigidez dielectrica": "rigidez",
    "contenido de agua": "agua",
    "numero de neutralizacion": "neutralizacion",
    "gravedad especifica": "gravedad",
    "tension interfacial": "tension_interfacial",
    "agua en papel": "agua_papel",
    "indice de calidad": "indice_calidad",
    "hidrogeno": "h2",
    "co": "co",
    "metano": "ch4",
    "etileno": "c2h4",
    "etano": "c2h6",
    "acetileno": "c2h2",
}


def sheet_kind(name: str) -> tuple[str, str] | None:
    """(«single», parámetro) o («rogers»|«dornenburg», grupo) según el nombre de la hoja."""
    key = normalize_search(name)
    if key in _SINGLE_SHEETS:
        return ("single", _SINGLE_SHEETS[key])
    if key.startswith("fp 100"):
        return ("single", "fp100")
    if key.startswith("fp 25"):
        return ("single", "fp25")
    if key.startswith("relacion de rogers"):
        return ("ratios", "rogers")
    if key.startswith("relacion de dornenburg") or key.startswith("relacion de doernenburg"):
        return ("ratios", "dornenburg")
    return None


def ratio_param(group: str, header: str) -> str | None:
    """Parámetro de una columna de la hoja de relaciones según su subencabezado."""
    wanted = normalize_search(header).replace(" ", "")
    for param in PARAMETERS:
        if param.group != group or not param.header:
            continue
        if normalize_search(param.header).replace(" ", "") == wanted:
            return param.key
    return None
