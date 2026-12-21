"""Informe de pruebas eléctricas: resumen en diapositivas horizontales, como el de GECELCA.

Réplica de la estructura del resumen «Pruebas predictivas motores de 6,9 kV»:

1. Portada OFF-LINE, pruebas realizadas OFF-LINE y condiciones globales de la unidad.
2. Por cada motor del filtro, una hoja «Hallazgos y recomendaciones» OFF-LINE: a la
   izquierda «Fuera de rango» y «Observaciones y análisis» de lo señalado; a la derecha
   la tabla de ensayos con su criterio y la gráfica de tendencia con sus valores; abajo
   la condición global.
3. Portada ON-LINE, pruebas realizadas ON-LINE y, por motor, la hoja ON-LINE con la
   imagen del informe original (espectro del rotor o de excentricidad) cuando existe.

No recalcula la condición: es la que declara la contratista (AGENTS 40). «Fuera de
rango» lleva dos marcas que nunca se mezclan: la condición de la contratista distinta de
Normal y el valor fuera del criterio de aceptación que el propio informe declara junto al
ensayo (cálculo determinista, AGENTS 12). «Observaciones y análisis» transcribe el texto
de la contratista, solo de los ensayos señalados.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from app.reports.pptx_kit import BLUE, GRAY, ChartSpec, fmt_date, fmt_number
from app.reports.slides import MARGIN, Slides, W, split_sentences

LEVEL_LABEL = {
    "NORMAL": "Normal",
    "OBSERVACION": "Observación",
    "PRECAUCION": "Precaución",
    "SEVERO": "Severo",
    "NO TEST": "No test",
    "NO APLICA": "No aplica",
}
LEVEL_ORDER = ["SEVERO", "PRECAUCION", "OBSERVACION", "NORMAL", "NO TEST", "NO APLICA"]
SEVERITY = {"NORMAL": 1, "OBSERVACION": 2, "PRECAUCION": 3, "SEVERO": 4}


@dataclass(frozen=True)
class Row:
    zone: str
    test: str
    path: tuple[str, ...] | None
    cond: tuple[str, ...]
    unit: str = ""
    digits: int = 2
    # Límite que imprime el informe junto al ensayo: ("max" | "min", valor).
    limit: tuple[str, float] | None = None
    short: str = ""
    # Criterio de aceptación tal como lo declara el informe (columna de la tabla).
    criterion: str = ""


# Misma relación ensayo → valor → condición que la vista del motor (ReportView.tsx).
OFFLINE_ROWS = (
    Row(
        "Aislamiento",
        "Factor de potencia / tan δ @ 2 kV",
        ("resultados_offline", "fp_2kv"),
        ("condiciones", "fp_tan_delta"),
        "%",
        limit=("max", 1.5),
        short="Factor de potencia @ 2 kV",
        criterion="Máx. 1,5 %",
    ),
    Row(
        "Aislamiento",
        "«Tip-Up» por fases",
        ("resultados_offline", "tip_up"),
        ("condiciones", "fp_tan_delta"),
        "%",
        limit=("max", 1.0),
        short="Tip-Up",
        criterion="Máx. 1,0 %",
    ),
    Row(
        "Aislamiento",
        "Capacitancia por fases",
        ("resultados_offline", "capacitancia_pf"),
        ("condiciones", "fp_tan_delta"),
        "pF",
        1,
        short="Capacitancia por fases",
        criterion="Diferencia entre escalones ≤ 3,0 %",
    ),
    Row(
        "Aislamiento",
        "R. aislamiento 1 min, fases vs. tierra",
        ("resultados_offline", "ir_1min_mohm"),
        ("condiciones", "indice_polarizacion"),
        "MΩ",
        0,
        limit=("min", 100.0),
        short="Resistencia de aislamiento al minuto",
        criterion="Mín. 100 MΩ",
    ),
    Row(
        "Aislamiento",
        "Índice de polarización",
        ("resultados_offline", "indice_polarizacion"),
        ("condiciones", "indice_polarizacion"),
        limit=("min", 2.0),
        short="Índice de polarización",
        criterion="IP ≥ 2,0",
    ),
    Row(
        "Aislamiento",
        "Step voltage, fases vs. tierra",
        None,
        ("condiciones", "step_voltage"),
        short="Step voltage",
        criterion="Cualitativo: comportamiento de la tendencia",
    ),
    Row(
        "Aislamiento",
        "Capacitancia a tierra (CTG)",
        ("resultados_offline", "ctg_nf"),
        ("anexos", "capacitancia_tierra", "condicion"),
        "nF",
        1,
        short="Capacitancia a tierra",
        criterion="Cualitativo",
    ),
    Row(
        "Devanados",
        "Desbalance inductivo",
        ("resultados_offline", "desbalance_inductivo_pct"),
        ("condiciones", "inductancias"),
        "%",
        limit=("max", 7.0),
        short="Desbalance inductivo",
        criterion="Máx. 7 %",
    ),
    Row(
        "Devanados",
        "Desbalance resistivo",
        ("resultados_offline", "desbalance_resistivo_pct"),
        ("condiciones", "resistencia_devanados"),
        "%",
        limit=("max", 3.0),
        short="Desbalance resistivo",
        criterion="Máx. 3 %",
    ),
)
ONLINE_ROWS = (
    Row(
        "Circuito de potencia",
        "% Desbalance de tensión",
        ("resultados_online", "desbalance_tension_pct"),
        ("condiciones", "circuito_potencia"),
        "%",
        limit=("max", 5.0),
        short="Desbalance de tensión",
        criterion="Máx. 5 %",
    ),
    Row(
        "Circuito de potencia",
        "% Desbalance de corriente",
        ("resultados_online", "desbalance_corriente_pct"),
        ("condiciones", "circuito_potencia"),
        "%",
        limit=("max", 7.0),
        short="Desbalance de corriente",
        criterion="Máx. 7 %",
    ),
    Row(
        "Calidad de potencia",
        "THD de tensión fase-fase",
        ("resultados_online", "thd_tension_pct"),
        ("condiciones", "calidad_potencia"),
        "%",
        limit=("max", 5.0),
        short="THD de tensión",
        criterion="Máx. 5 %",
    ),
    Row(
        "Calidad de potencia",
        "THD de corriente",
        ("resultados_online", "thd_corriente_pct"),
        ("condiciones", "calidad_potencia"),
        "%",
        limit=("max", 7.0),
        short="THD de corriente",
        criterion="Máx. 7 %",
    ),
    Row(
        "Calidad de potencia",
        "Cos φ (factor de potencia)",
        ("resultados_online", "cos_phi"),
        ("condiciones", "calidad_potencia"),
        short="Cos φ",
    ),
    Row(
        "Calidad de potencia",
        "HVF",
        ("resultados_online", "hvf_pct"),
        ("condiciones", "calidad_potencia"),
        "%",
        short="HVF",
    ),
    Row(
        "Estator",
        "Desbalance de impedancia",
        ("resultados_online", "desbalance_impedancia_pct"),
        ("condiciones", "estator"),
        "%",
        limit=("max", 7.0),
        short="Desbalance de impedancia",
        criterion="Máx. 7 %",
    ),
    # «≥ 54 dB» es la diferencia entre la fundamental y la Fpp: el valor (negativo) debe quedar en −54 dB o menos.
    Row(
        "Evaluación del rotor",
        "Amplitud Fpp – Δ(dB)",
        ("resultados_online", "fpp_db"),
        ("condiciones", "rotor"),
        "dB",
        limit=("max", -54.0),
        short="Frecuencia de paso de polos Fpp – Δ(dB)",
        criterion="≥ 54 dB",
    ),
    Row(
        "Air gap",
        "Pico 1",
        ("resultados_online", "pico_1_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 1 de excentricidad",
        criterion="Ideal < 15 dB; máx. 20 dB",
    ),
    Row(
        "Air gap",
        "Pico 2",
        ("resultados_online", "pico_2_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 2 de excentricidad",
        criterion="Ideal < 15 dB; máx. 20 dB",
    ),
    Row(
        "Air gap",
        "Pico 3",
        ("resultados_online", "pico_3_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 3 de excentricidad",
        criterion="Ideal < 15 dB; máx. 20 dB",
    ),
    Row(
        "Air gap",
        "Pico 4",
        ("resultados_online", "pico_4_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 4 de excentricidad",
        criterion="Ideal < 15 dB; máx. 20 dB",
    ),
)

OFFLINE_TESTS = (
    (
        "Resistencia de aislamiento DC",
        "Prueba en corriente continua que muestra el estado superficial del aislamiento. A diez minutos da el "
        "índice de polarización (IP), que según su valor indica humedad, contaminación o agrietamiento.",
    ),
    (
        "Step Voltage",
        "La tensión de ensayo sube en cinco pasos iguales de un minuto y al final de cada uno se registra la "
        "resistencia de aislamiento; cualquier disminución o valor inusual indica debilidad del aislamiento.",
    ),
    (
        "Factor de potencia / tangente delta «Tip-Up»",
        "Medidas en corriente alterna, muy sensibles a defectos internos del aislante. A menor tangente delta, "
        "menores pérdidas dieléctricas y mejor aislamiento.",
    ),
    (
        "Resistencia de devanados",
        "Detecta contactos deficientes en conexiones, soldaduras de barras o empalmes, que crean puntos de alta "
        "impedancia y aumentos de temperatura.",
    ),
    (
        "Medida de inductancia",
        "Lecturas girando el rotor una cara de polo completa para interpretar problemas del estator (corto entre "
        "espiras), del rotor (barras rotas) y excentricidad.",
    ),
)
ONLINE_TESTS = (
    (
        "Calidad de potencia",
        "Armónicos de la red, distorsión armónica (THD) y factor de decremento por armónicos de tensión (HVF), "
        "según NEMA MG 1.",
    ),
    (
        "Circuito de potencia",
        "Desbalances de tensión que originan desbalances de corriente, aumentos de temperatura y menor potencia "
        "de salida (factor de decremento según NEMA MG 1).",
    ),
    (
        "Estator",
        "Formas de onda de corriente, magnitud, ángulo y desequilibrio de impedancias para detectar "
        "cortos entre espiras.",
    ),
    (
        "Rotor",
        "Fallas o su desarrollo en el rotor: conexión entre barras y anillo de corto, barras rotas o "
        "agrietadas, o problemas severos.",
    ),
    (
        "Excentricidad",
        "Estado del entrehierro, para verificar si existe una condición especial o si empeora "
        "con el tiempo.",
    ),
)

# Palabras con que se elige, del análisis de la contratista, el párrafo de lo que falla.
GROUP_WORDS = {
    "fp_tan_delta": ("factor de potencia", "tangente", "tip-up", "tip up"),
    "indice_polarizacion": ("polariz", "aislamiento", "i.p"),
    "step_voltage": ("step voltage", "aislamiento"),
    "capacitancia_tierra": ("capacitancia",),
    "inductancias": ("inductanc",),
    "resistencia_devanados": ("devanados", "resistencia de devanado"),
    "circuito_potencia": ("desbalance", "circuito"),
    "calidad_potencia": ("armónic", "armonic", "calidad", "thd"),
    "estator": ("estator", "impedanc"),
    "rotor": ("rotor", "barra", "polos"),
    "air_gap": ("excentric", "air gap", "entrehierro"),
}
GROUP_NAMES = {
    "fp_tan_delta": "Factor de potencia / tan δ y «Tip-Up»",
    "indice_polarizacion": "Resistencia de aislamiento e índice de polarización",
    "step_voltage": "Step voltage",
    "capacitancia_tierra": "Capacitancia a tierra",
    "inductancias": "Inductancias",
    "resistencia_devanados": "Resistencia de devanados",
    "circuito_potencia": "Circuito de potencia",
    "calidad_potencia": "Calidad de potencia",
    "estator": "Estator",
    "rotor": "Evaluación del rotor",
    "air_gap": "Air gap (excentricidad)",
}


def dig(data: Any, path: tuple[str, ...] | None) -> Any:
    if path is None:
        return None
    for key in path:
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data


def label(level: str | None) -> str:
    return LEVEL_LABEL.get(level or "", level or "Sin dato")


def worst(levels: list[str | None]) -> str | None:
    ranked = [lvl for lvl in levels if lvl in SEVERITY]
    return max(ranked, key=SEVERITY.__getitem__) if ranked else None


def _as_list(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        return [value] if value.strip() else []
    return []


def _texts(value: Any) -> list[str]:
    """Conclusiones y recomendaciones: lista de textos aunque llegue un texto suelto."""

    return [str(item) for item in _as_list(value) if str(item).strip()]


def global_conflict(data: dict[str, Any]) -> tuple[str, str] | None:
    """Contradicción del propio informe sobre la condición global (AGENTS, regla 46).

    La condición global se transcribe de la sección 8. Devuelve (otra condición, su
    fuente) cuando otro lugar del informe, como el listado 7.1, declara otra. No se
    calcula nada: solo se repite lo que el informe dice en dos sitios.
    """

    declared = data.get("condicion_global")
    for item in _as_list(data.get("discrepancias")):
        if isinstance(item, dict) and item.get("campo") == "condicion_global":
            for other in _as_list(item.get("otros")):
                if (
                    isinstance(other, dict)
                    and other.get("valor") in SEVERITY
                    and other.get("valor") != declared
                ):
                    return other["valor"], str(other.get("fuente") or "otra parte del informe")
    return None


def source_name(source: str) -> str:
    """«Listado de motores (7.1) · pág. 5» → «listado de motores (7.1)»."""

    name = source.split(" · ")[0].strip()
    return name[:1].lower() + name[1:] if name else "otra parte del informe"


def not_tested(data: dict[str, Any]) -> bool:
    executed = data.get("ejecutados") if isinstance(data.get("ejecutados"), dict) else {}
    return (
        data.get("condicion_global") == "NO TEST"
        and not executed.get("offline")
        and not executed.get("online")
    )


@dataclass
class MotorEntry:
    asset_id: str
    name: str
    data: dict[str, Any]
    report_label: str
    test_date: str | None
    # Imágenes del informe original: {clave, titulo, pagina, storage_key}.
    images: list[dict[str, Any]] = field(default_factory=list)


def _number(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value) if math.isfinite(value) else None


def _value(data: dict[str, Any], row: Row) -> str:
    if row.path is None:
        return "Ver anexo"
    value = dig(data, row.path)
    if value is None:
        return "—"
    text = fmt_number(value, row.digits) if isinstance(value, int | float) else str(value)
    return f"{text} {row.unit}".strip()


def _group(row: Row) -> str:
    return row.cond[-2] if row.cond[-1] == "condicion" else row.cond[-1]


FLAGGED = ("OBSERVACION", "PRECAUCION", "SEVERO")

# Dónde guarda el extractor el análisis que la contratista escribe en el anexo de cada grupo.
ANNEX_ANALYSIS = {
    "fp_tan_delta": (("factor_potencia", "analisis"), ("factor_potencia", "analisis_tendencia")),
    "indice_polarizacion": (("resistencia_aislamiento", "analisis"),),
    "step_voltage": (("step_voltage", "analisis"),),
    "capacitancia_tierra": (("capacitancia_tierra", "analisis"),),
    "inductancias": (("inductancias", "analisis"),),
    "resistencia_devanados": (("resistencia_devanados", "analisis"),),
    "rotor": (("rotor", "analisis_tendencia"),),
    "air_gap": (("excentricidad", "analisis_tendencia"),),
}
# Remisiones a otras partes del informe: no aportan en la hoja y se quitan.
REFERENCES = ("ver ", "anexo", "(", "grafica", "gráfica", "página", "del presente", "sección")
OBSERVATION_CHARS = 360


def outside_criterion(data: dict[str, Any], row: Row) -> bool:
    """El valor queda fuera del criterio de aceptación que el informe declara (determinista)."""

    value = _number(dig(data, row.path))
    if value is None or row.limit is None:
        return False
    kind, limit = row.limit
    return value > limit if kind == "max" else value < limit


def out_of_range(data: dict[str, Any], rows: tuple[Row, ...]) -> list[tuple[str, list[str]]]:
    """Fuera de rango, por grupo de ensayos, con dos marcas que nunca se mezclan.

    - «Condición de la contratista»: el grupo que el informe no declara en Normal.
    - «Fuera del criterio del informe»: el valor comparado con el criterio de aceptación
      que el propio informe declara junto al ensayo (cálculo determinista, AGENTS 12).

    Un valor fuera del criterio en un grupo que la contratista declara Normal se muestra
    tal cual, con las dos marcas: la contradicción no se resuelve (AGENTS 46).
    Devuelve [(grupo, líneas)] en el orden de la tabla.
    """

    marks = []
    for group in dict.fromkeys(_group(row) for row in rows):
        members = [row for row in rows if _group(row) == group]
        condition = dig(data, members[0].cond)
        outside = [row for row in members if outside_criterion(data, row)]
        if condition not in FLAGGED and not outside:
            continue
        name = GROUP_NAMES.get(group, members[0].zone)
        lines = [f"Condición de la contratista · {name}: {label(condition)}."]
        lines += [
            f"Fuera del criterio del informe · {row.short}: {_value(data, row)} "
            f"(criterio: {row.criterion})."
            for row in outside
        ]
        marks.append((group, lines))
    return marks


def _useful(sentences: list[str]) -> list[str]:
    kept: list[str] = []
    for sentence in sentences:
        if sentence.lower().startswith(REFERENCES) or sentence in kept:
            continue
        kept.append(sentence)
    return kept


def observations(data: dict[str, Any], groups: list[str], online: bool) -> list[tuple[str, str]]:
    """Observaciones y análisis de la contratista, solo de los grupos señalados.

    Transcribe, sin reescribir, lo que el informe dice de cada grupo: primero las frases de
    sus conclusiones que lo nombran y después el análisis de su anexo. Quita las remisiones
    («Ver anexo…», «Ver gráfica…») y corta en frases completas, unas 360 letras por grupo.
    Si dos grupos comparten las mismas frases, se nombran juntos. Devuelve [(grupos, texto)].
    """

    conclusions = _texts(data.get("conclusiones_online" if online else "conclusiones_offline"))
    annexes = data.get("anexos") if isinstance(data.get("anexos"), dict) else {}
    entries: list[tuple[list[str], list[str]]] = []
    used: set[str] = set()
    for group in groups:
        words = GROUP_WORDS.get(group, ())
        found = [
            sentence
            for paragraph in conclusions
            for sentence in split_sentences(paragraph)
            if any(word in sentence.lower() for word in words)
        ]
        for path in ANNEX_ANALYSIS.get(group, ()):
            found += [x for text in _texts(dig(annexes, path)) for x in split_sentences(text)]
        found = _useful(found)
        name = GROUP_NAMES.get(group, group)
        fresh = [x for x in found if x not in used]
        shared = next((e for e in entries if any(x in e[1] for x in found)), None)
        if found and not fresh and shared:
            shared[0].append(name)
            continue
        picked: list[str] = []
        for sentence in fresh:
            if picked and sum(len(x) + 1 for x in picked) + len(sentence) > OBSERVATION_CHARS:
                break
            picked.append(sentence)
        used.update(picked)
        entries.append(([name], picked))
    return [
        (
            " y ".join(names),
            f"«{' '.join(picked)}»"
            if picked
            else "El informe no trae análisis escrito de este ensayo.",
        )
        for names, picked in entries
    ]


def _history_chart(
    points: Any,
    title: str,
    unit: str,
    reference: tuple[str, float] | None,
    number_format: str = "0.00",
) -> ChartSpec | None:
    usable = [
        p for p in _as_list(points) if isinstance(p, dict) and _number(p.get("valor")) is not None
    ]
    if len(usable) < 2:
        return None
    return ChartSpec(
        title=title,
        kind="line",
        categories=[
            f"{p.get('etiqueta') or fmt_date(p.get('fecha'))} {p.get('empresa') or ''}".strip()
            for p in usable
        ],
        series=[("Valor", [_number(p["valor"]) for p in usable], BLUE, None)],
        references=[reference] if reference else [],
        y_title=unit,
        number_format=number_format,
    )


def _offline_chart(data: dict[str, Any], groups: list[str]) -> ChartSpec | None:
    annexes = data.get("anexos") if isinstance(data.get("anexos"), dict) else {}
    ip = _history_chart(
        dig(annexes, ("resistencia_aislamiento", "historico_ip")),
        "Comparativo histórico del índice de polarización (IP)",
        "IP",
        ("Valor mínimo recomendado (informe): 2,0", 2.0),
    )
    fp = _history_chart(
        dig(annexes, ("factor_potencia", "historico_fp_2kv")),
        "Comparativo histórico del factor de potencia @ 2 kV",
        "% FP",
        ("Máximo recomendado (informe): 1,5 %", 1.5),
    )
    if "fp_tan_delta" in groups and fp:
        return fp
    return ip or fp


def _online_chart(data: dict[str, Any], groups: list[str]) -> ChartSpec | None:
    annexes = data.get("anexos") if isinstance(data.get("anexos"), dict) else {}
    fpp = _history_chart(
        dig(annexes, ("rotor", "historico_fpp_db")),
        "Análisis de tendencias · evaluación del rotor Fpp – Δ(dB)",
        "dB",
        ("Nivel de observación (informe): −54 dB", -54.0),
        "0.0",
    )
    current = _history_chart(
        dig(annexes, ("potencia", "historico_corriente")),
        "Histórico del desbalance de corriente",
        "%",
        ("Máximo recomendado (informe): 7 %", 7.0),
    )
    if "circuito_potencia" in groups and current:
        return current
    return fpp or current


ONLINE_IMAGES = {"rotor": "espectro_rotor", "air_gap": "espectro_excentricidad"}


def _online_image(motor: MotorEntry, groups: list[str]) -> dict[str, Any] | None:
    for group in groups:
        key = ONLINE_IMAGES.get(group)
        found = next(
            (i for i in motor.images if isinstance(i, dict) and i.get("clave") == key), None
        )
        if found:
            return found
    return None


def _table_rows(data: dict[str, Any], rows: tuple[Row, ...]):
    """Filas de la tabla: el resultado fuera del criterio va en rojo con «▲»; la condición,
    con el color de su nivel. Son dos marcas distintas y cada una tiene su columna."""

    results = [
        (row, _value(data, row), dig(data, row.cond), outside_criterion(data, row)) for row in rows
    ]
    groups = [_group(row) for row, *_ in results]
    table = [
        [
            row.zone,
            row.test,
            row.criterion or "El informe no lo declara",
            f"{value} ▲" if outside else value,
            label(cond),
        ]
        for row, value, cond, outside in results
    ]

    def fills(r: int, c: int, _text: str) -> str | None:
        if c == 3 and results[r][3]:
            return "FUERA_CRITERIO"
        return results[r][2] if c == 4 else None

    def merge(r: int, c: int) -> str | None:
        return groups[r] if c == 4 else (results[r][0].zone if c == 0 else None)

    return table, fills, merge, any(outside for *_, outside in results)


# --- Hojas ----------------------------------------------------------------------

LEFT_W = 4.75
RIGHT_X = MARGIN + LEFT_W + 0.35
RIGHT_W = W - MARGIN - RIGHT_X


def _motor_sheet(
    deck: Slides, motor: MotorEntry, mode: str, image_loader: Callable[[str], bytes | None] | None
) -> None:
    data = motor.data
    online = mode == "online"
    mode_title = "ON-LINE" if online else "OFF-LINE"
    rows = ONLINE_ROWS if online else OFFLINE_ROWS
    level = data.get("condicion_global")
    conflict = global_conflict(data)
    note = (
        f"El informe se contradice: sección 8 {label(level)}, {source_name(conflict[1])} {label(conflict[0])}. Se muestran las dos."
        if conflict
        else ""
    )
    top = deck.sheet("HALLAZGOS Y RECOMENDACIONES", motor.name.upper(), note)
    executed = data.get("ejecutados") if isinstance(data.get("ejecutados"), dict) else {}
    marks = out_of_range(data, rows)
    groups = [group for group, _ in marks]
    date = fmt_date(data.get("fecha_online" if online else "fecha_offline"))
    pages = _as_list(dig(data, ("informe", "paginas")))
    source = f"{motor.report_label}" + (f", págs. {pages[0]}–{pages[-1]}" if pages else "")

    paragraphs: list[tuple[str, bool]] = []
    headings: set[int] = set()
    if not executed.get(mode, True):
        paragraphs.append((f"No se ejecutaron pruebas {mode_title} en esta campaña.", False))
    else:
        headings.add(len(paragraphs))
        paragraphs.append(("Fuera de rango", False))
        if marks:
            paragraphs += [(line, True) for _group, lines in marks for line in lines]
        else:
            paragraphs.append(
                (
                    f"Ningún ensayo {mode_title} queda fuera del criterio del informe ni tiene "
                    "una condición distinta de Normal según la contratista.",
                    False,
                )
            )
            if level in FLAGGED:
                other = "OFF-LINE" if online else "ON-LINE"
                paragraphs.append(
                    (
                        f"El estado de {label(level).lower()} está asociado a las pruebas {other}.",
                        False,
                    )
                )
        notes = observations(data, groups, online)
        if notes:
            headings.add(len(paragraphs))
            paragraphs.append(("Observaciones y análisis (texto de la contratista)", False))
            paragraphs += [(f"{names}: {text}", False) for names, text in notes]
        recommendations = _texts(data.get("recomendaciones"))
        if online and recommendations and level in FLAGGED:
            headings.add(len(paragraphs))
            paragraphs.append(("Recomendación", False))
            paragraphs.append((recommendations[0], False))
    deck._text(
        deck.slide, MARGIN, top, LEFT_W, 0.28, f"PRUEBAS {mode_title} · {date}", 11, BLUE, bold=True
    )
    deck.text_at(
        MARGIN,
        top + 0.34,
        LEFT_W,
        6.85 - (top + 0.34) - 0.75,
        paragraphs,
        largest=12.5,
        smallest=8.5,
        headings=headings,
    )
    deck._text(
        deck.slide,
        MARGIN,
        6.4,
        LEFT_W,
        0.4,
        f"Fuente: {source}. Condición declarada por la contratista.",
        8,
        GRAY,
        italic=True,
    )

    # Derecha: imagen del informe (ON-LINE) o tabla de ensayos, y la tendencia de lo que falla.
    right_top = top
    picture = _online_image(motor, groups) if online else None
    content = (
        image_loader(picture["storage_key"])
        if image_loader and picture and picture.get("storage_key")
        else None
    )
    if content:
        deck.image_at(
            content,
            RIGHT_X,
            right_top,
            RIGHT_W,
            2.7,
            caption=f"{picture.get('titulo', 'Imagen')} · informe de la contratista, pág. {picture.get('pagina')}",
        )
        right_top += 2.8
    else:
        table_rows, fills, merge, any_outside = _table_rows(data, rows)
        used = deck.table_at(
            RIGHT_X,
            right_top,
            RIGHT_W,
            2.95,
            [
                "Zona de falla",
                "Ensayo",
                "Criterio de aceptación (informe)",
                "Resultado",
                "Condición (contratista)",
            ],
            table_rows,
            [1.25, 2.2, 1.85, 1.05, 1.3],
            fills=fills,
            size=8,
            merge_key=merge,
            align_right={3},
            title=f"Modo {mode_title} · resultados, criterio del informe y condición de la contratista",
        )
        right_top += used + 0.04
        if any_outside:
            deck._text(
                deck.slide,
                RIGHT_X,
                right_top,
                RIGHT_W,
                0.22,
                "▲ en rojo: resultado fuera del criterio de aceptación que declara el informe. "
                "No es una condición: la condición es la que declara la contratista.",
                7.5,
                GRAY,
                italic=True,
            )
            right_top += 0.24
        right_top += 0.06
    chart = _online_chart(data, groups) if online else _offline_chart(data, groups)
    if chart:
        chart_h = min(2.65, 6.85 - right_top - 0.05)
        if chart_h > 1.4:
            deck.chart_at(chart, RIGHT_X, right_top, RIGHT_W - 3.2, chart_h)
    deck.status_badge(label(level).upper(), level, "Condición global (contratista)")


def build(
    unit_name: str,
    motors: list[MotorEntry],
    levels: list[str],
    scope: str,
    unit_rows: list[tuple[str, dict[str, Any]]],
    sources: list[str],
    image_loader: Callable[[str], bytes | None] | None = None,
) -> bytes:
    """`motors`: los del filtro (hojas de hallazgos). `unit_rows`: todos los de la unidad (nombre, datos)."""

    deck = Slides(f"Gemelo Digital · {unit_name} · Pruebas eléctricas")
    included = ", ".join(label(level) for level in LEVEL_ORDER if level in levels)
    tested = [m for m in motors if not not_tested(m.data)]

    for mode, tests in (("offline", OFFLINE_TESTS), ("online", ONLINE_TESTS)):
        title = "OFF-LINE" if mode == "offline" else "ON-LINE"
        deck.cover_wide(
            ["RESUMEN", "PRUEBAS PREDICTIVAS", "MOTORES DE MEDIA TENSIÓN", title],
            [
                f"{unit_name} · Central Termoguajira",
                f"Alcance: {scope}",
                f"Condiciones incluidas: {included}",
                f"Fuente: {'; '.join(sources)}",
            ]
            if mode == "offline"
            else [f"{unit_name} · Central Termoguajira"],
        )
        top = deck.sheet("PRUEBAS REALIZADAS", title)
        deck.text_at(
            1.0,
            top + 0.2,
            W - 2.0,
            6.7 - top,
            [(f"{name}: {text}", True) for name, text in tests],
            largest=15,
            smallest=10,
        )
        if mode == "offline":
            _global_conditions(deck, unit_name, unit_rows)
        for motor in tested:
            _motor_sheet(deck, motor, mode, image_loader)
    deck.closing()
    return deck.save()


def _global_conditions(
    deck: Slides, unit_name: str, unit_rows: list[tuple[str, dict[str, Any]]]
) -> None:
    top = deck.sheet("CONDICIONES GLOBALES")
    rows = []
    notes = []
    for index, (name, data) in enumerate(unit_rows, start=1):
        conflict = global_conflict(data)
        notes.append(conflict)
        rows.append(
            [
                f"{index:02d}.",
                name.upper(),
                label(data.get("condicion_global")).upper(),
                f"Listado 7.1: {label(conflict[0])}" if conflict else "",
            ]
        )
    has_notes = any(notes)
    headers = ["No", f"Listado de motores intervenidos – {unit_name}", "Condición global del motor"]
    widths = [0.6, 5.4, 2.4]
    if has_notes:
        headers.append("Contradicción del informe")
        widths.append(2.0)
    else:
        rows = [r[:3] for r in rows]
    width = 8.4 if not has_notes else 10.4
    deck.table_at(
        (W - width) / 2,
        top,
        width,
        6.85 - top,
        headers,
        rows,
        widths,
        fills=lambda r, c, _t: unit_rows[r][1].get("condicion_global") if c == 2 else None,
        size=9,
    )
