"""Informe de pruebas eléctricas de los motores (PowerPoint 16:9, horizontal).

Organización pedida por el usuario el 2026-12-27 («un informe resumido»):

1. Portada y «Pruebas realizadas» (OFF-LINE y ON-LINE).
2. **Primera parte, OFF-LINE**, y **segunda parte, ON-LINE**, cada una con su portada y
   **una sola hoja por motor**: la tabla con solo los ensayos señalados (condición de la
   contratista fuera de Normal o valor fuera del criterio del informe), debajo las
   gráficas de los históricos del anexo y, a la derecha, el recuadro «Comentarios»
   (recuadro en blanco o texto de la contratista) y la condición global.
3. **Resumen de la unidad:** motores fuera de Normal según la contratista y los demás.

No recalcula la condición: es la que declara la contratista (AGENTS 40). «Fuera de
rango» lleva dos marcas que nunca se mezclan: la condición de la contratista distinta de
Normal y el valor fuera del criterio de aceptación que el propio informe declara junto al
ensayo (cálculo determinista, AGENTS 12). Con «Comentarios de la contratista», el
recuadro transcribe el texto de la contratista, solo de los ensayos señalados.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from app.reports.pptx_kit import BLUE, GRAY, ChartSpec, fmt_date, fmt_number
from app.reports.slides import MARGIN, H, Slides, W, split_sentences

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


def flagged_rows(data: dict[str, Any], rows: tuple[Row, ...]) -> tuple[Row, ...]:
    """Filas que se muestran en la tabla (pedido del usuario el 2026-12-27): solo los
    ensayos cuyo grupo la contratista no declara en Normal (Observación, Precaución o
    Severo) o cuyo valor sale del criterio de aceptación que declara el informe."""

    return tuple(
        row for row in rows if dig(data, row.cond) in FLAGGED or outside_criterion(data, row)
    )


# --- Hojas ----------------------------------------------------------------------
# Orden pedido por el usuario el 2026-12-27: primera parte OFF-LINE y segunda parte
# ON-LINE, con una sola hoja por motor en cada parte (tabla de lo señalado, gráficas y
# recuadro de comentarios). Al final, el resumen de la unidad: qué motores están fuera
# de Normal según la contratista y cuáles no.

MODES = (("offline", "OFF-LINE"), ("online", "ON-LINE"))
# Aire de cada fila de las tablas (pulgadas), para leerlas con comodidad (como en trafos).
_ROW_AIR = 0.12
# Ancho de la columna derecha: «Comentarios» y la condición global.
SIDE_W = 3.6


@dataclass(frozen=True)
class History:
    """Histórico que trae el anexo del informe para un ensayo, con su criterio."""

    path: tuple[str, ...]
    title: str
    unit: str
    reference: tuple[str, float]
    criterion: str
    number_format: str = "0.00"


HISTORIES = {
    "offline": (
        History(
            ("factor_potencia", "historico_fp_2kv"),
            "Factor de potencia @ 2 kV · histórico",
            "% FP",
            ("Máximo recomendado (informe): 1,5 %", 1.5),
            "Máx. 1,5 %",
        ),
        History(
            ("resistencia_aislamiento", "historico_ip"),
            "Índice de polarización (IP) · histórico",
            "IP",
            ("Valor mínimo recomendado (informe): 2,0", 2.0),
            "IP ≥ 2,0",
        ),
    ),
    "online": (
        History(
            ("rotor", "historico_fpp_db"),
            "Evaluación del rotor Fpp – Δ(dB) · histórico",
            "dB",
            ("Nivel de observación (informe): −54 dB", -54.0),
            "≥ 54 dB",
            "0.0",
        ),
        History(
            ("potencia", "historico_corriente"),
            "Desbalance de corriente · histórico",
            "%",
            ("Máximo recomendado (informe): 7 %", 7.0),
            "Máx. 7 %",
        ),
    ),
}


def _point_label(point: dict[str, Any]) -> str:
    return f"{point.get('etiqueta') or fmt_date(point.get('fecha'))} {point.get('empresa') or ''}".strip()


def _history(data: dict[str, Any], item: History) -> tuple[ChartSpec, str] | None:
    """Gráfica del histórico y su pie («Último: …· Criterio del informe: …»)."""

    annexes = data.get("anexos") if isinstance(data.get("anexos"), dict) else {}
    usable = [
        p
        for p in _as_list(dig(annexes, item.path))
        if isinstance(p, dict) and _number(p.get("valor")) is not None
    ]
    if len(usable) < 2:
        return None
    values = [_number(p["valor"]) for p in usable]
    digits = len(item.number_format.split(".")[1]) if "." in item.number_format else 0
    spec = ChartSpec(
        title=item.title,
        kind="line",
        categories=[_point_label(p) for p in usable],
        series=[("Valor", values, BLUE, None)],
        references=[item.reference],
        y_title=item.unit,
        number_format=item.number_format,
        title_size=11,
        text_size=9,
    )
    last = usable[-1]
    unit = "" if item.unit in ("IP", "% FP") else f" {item.unit}"
    caption = (
        f"Último: {fmt_number(values[-1], digits)}{unit} ({_point_label(last)}) · "
        f"Criterio del informe: {item.criterion}"
    )
    return spec, caption


def _mode_heading(data: dict[str, Any], mode: str) -> str:
    """«PRUEBAS OFF-LINE · 06/10/2026»; sin fecha en el informe, solo el modo."""

    date = data.get("fecha_online" if mode == "online" else "fecha_offline")
    heading = f"PRUEBAS {dict(MODES)[mode]}"
    return f"{heading} · {fmt_date(date)}" if date else heading


def _subtitle(motor: MotorEntry, mode: str) -> str:
    return f"{motor.name.upper()} · {_mode_heading(motor.data, mode)}"


def _executed(data: dict[str, Any], mode: str) -> bool:
    executed = data.get("ejecutados") if isinstance(data.get("ejecutados"), dict) else {}
    return bool(executed.get(mode, True))


def _motor_sheet(deck: Slides, motor: MotorEntry, mode: str, comments: str = "own") -> None:
    """Una sola hoja por motor y por modo (pedido del usuario el 2026-12-27, «un informe
    resumido»): la tabla con solo los ensayos señalados, debajo las gráficas del histórico
    y, a la derecha, el recuadro «Comentarios» y la condición global.

    `comments`: «own» deja el recuadro en blanco para escribir; «contractor» transcribe
    el texto de la contratista de los grupos señalados del modo.
    """

    data = motor.data
    online = mode == "online"
    title = dict(MODES)[mode]
    level = data.get("condicion_global")
    conflict = global_conflict(data)
    note = (
        f"El informe se contradice: sección 8 {label(level)}, {source_name(conflict[1])} "
        f"{label(conflict[0])}. Se muestran las dos."
        if conflict
        else ""
    )
    top = deck.sheet(motor.name.upper(), _mode_heading(data, mode), note)
    left_w = W - 2 * MARGIN - SIDE_W - 0.3
    side_x = MARGIN + left_w + 0.3
    bottom = 6.75

    # Tabla: todas sus columnas, solo los ensayos señalados.
    all_rows = ONLINE_ROWS if online else OFFLINE_ROWS
    table_rows, fills, merge, any_outside = _table_rows(data, flagged_rows(data, all_rows))
    empty: set[int] = set()
    if not table_rows:
        table_rows = [
            [
                f"Ningún ensayo {title} queda fuera del criterio del informe ni tiene una "
                "condición distinta de Normal según la contratista.",
                "",
                "",
                "",
                "",
            ]
        ]
        empty = {0}
    charts = [found for item in HISTORIES[mode] if (found := _history(data, item))]
    note_h = 0.26 if any_outside else 0.0
    # La tabla manda, pero deja a las gráficas al menos 2,2 pulgadas de alto.
    table_max = bottom - top - note_h - (2.3 if charts else 0.0)
    used = deck.table_at(
        MARGIN,
        top,
        left_w,
        table_max,
        [
            "Zona de falla",
            "Ensayo",
            "Criterio de aceptación (informe)",
            "Resultado",
            "Condición (contratista)",
        ],
        table_rows,
        [1.3, 2.4, 1.9, 1.3, 1.5],
        fills=fills,
        size=12,
        merge_key=None if empty else merge,
        group_rows=empty,
        padding=0.04,
        center={0, 2, 3, 4},
        highlight={3},
        rules=True,
        strong={1},
    )
    y = top + used + 0.04
    if any_outside:
        deck._text(
            deck.slide,
            MARGIN,
            y,
            left_w,
            0.22,
            "▲ en rojo: resultado fuera del criterio de aceptación que declara el informe. "
            "No es una condición: la condición es la que declara la contratista.",
            8,
            GRAY,
            italic=True,
        )
        y += note_h

    # Gráficas del histórico, lado a lado, con el último valor y el criterio debajo.
    if charts:
        y += 0.08
        height = bottom - y
        gap = 0.25
        width = (left_w - gap * (len(charts) - 1)) / len(charts)
        caption_h = 0.3
        for index, (spec, caption) in enumerate(charts):
            x = MARGIN + index * (width + gap)
            deck.chart_at(spec, x, y, width, height - caption_h)
            deck.text_at(
                x + 0.05, y + height - caption_h, width - 0.1, caption_h, [(caption, False)], 9, 7
            )

    # Derecha: «Comentarios» y, abajo, la condición global.
    side_h = H - 1.4 - top
    if comments == "contractor":
        groups = [group for group, _ in out_of_range(data, all_rows)]
        notes: list[tuple[str, bool]] = [("Comentarios de la contratista", False)]
        notes += [(f"{names}: {text}", False) for names, text in observations(data, groups, online)]
        if len(notes) == 1:
            notes.append(("Ningún ensayo señalado: no hay observaciones que transcribir.", False))
        deck.text_at(side_x, top, SIDE_W, side_h, notes, largest=11, smallest=8, headings={0})
    else:
        deck.comment_box(side_x, top, SIDE_W, side_h, "Comentarios")
    deck.status_badge(label(level).upper(), level, "Condición global (contratista)")

    # La fuente, al pie de la hoja y en letra pequeña (pedido del usuario).
    pages = _as_list(dig(data, ("informe", "paginas")))
    source = f"{motor.report_label}" + (f", págs. {pages[0]}–{pages[-1]}" if pages else "")
    deck._text(
        deck.slide,
        MARGIN,
        6.8,
        left_w,
        0.2,
        f"Fuente: {source}. Condición declarada por la contratista.",
        7.5,
        GRAY,
        italic=True,
    )


def _part_cover(deck: Slides, mode: str, unit_name: str, count: int) -> None:
    """Portada de cada parte: primero OFF-LINE y luego ON-LINE."""

    online = mode == "online"
    deck.cover_wide(
        [
            f"Pruebas {dict(MODES)[mode]}",
            f"{'Segunda' if online else 'Primera'} parte · motor "
            f"{'en servicio' if online else 'detenido'}",
            unit_name,
        ],
        [f"{count} {'motor' if count == 1 else 'motores'}, una hoja por motor"],
    )


def _tests_sheet(deck: Slides) -> None:
    top = deck.sheet(
        "Pruebas realizadas", "OFF-LINE (motor detenido) y ON-LINE (motor en servicio)"
    )
    width = (W - 2 * MARGIN - 0.5) / 2
    for index, (title, tests) in enumerate(
        (("OFF-LINE", OFFLINE_TESTS), ("ON-LINE", ONLINE_TESTS))
    ):
        deck.text_at(
            MARGIN + index * (width + 0.5),
            top + 0.1,
            width,
            6.85 - top,
            [(title, False)] + [(f"{name}: {text}", True) for name, text in tests],
            largest=14,
            smallest=9,
            headings={0},
        )


def _flagged(data: dict[str, Any]) -> bool:
    conflict = global_conflict(data)
    return data.get("condicion_global") in FLAGGED or bool(conflict and conflict[0] in FLAGGED)


def _unit_summary(
    deck: Slides, unit_name: str, unit_rows: list[tuple[str, dict[str, Any]]]
) -> None:
    """Resumen final, como el de los transformadores: a la izquierda los motores fuera de
    Normal según la contratista y a la derecha los que están en Normal. Los motores «No
    test» y «No aplica» no se listan (pedido del usuario el 2026-12-27)."""

    top = deck.sheet(
        "Resumen · condiciones globales", f"{unit_name} · condición declarada por la contratista"
    )
    outside: list[list[str]] = []
    outside_codes: list[str | None] = []
    inside: list[list[str]] = []
    inside_codes: list[str | None] = []
    conflicts = False
    for index, (name, data) in enumerate(unit_rows, start=1):
        level = data.get("condicion_global")
        conflict = global_conflict(data)
        if _flagged(data):
            conflicts = conflicts or bool(conflict)
            outside.append(
                [
                    f"{index:02d}.",
                    name.upper(),
                    label(level).upper(),
                    f"Listado 7.1: {label(conflict[0])}" if conflict else "",
                ]
            )
            outside_codes.append(level)
        elif level not in ("NO TEST", "NO APLICA"):
            inside.append([f"{index:02d}.", name.upper(), label(level).upper()])
            inside_codes.append(level)
    out_headers = ["No", "Motor", "Condición global"]
    out_widths = [0.55, 3.1, 1.6]
    if conflicts:
        out_headers.append("Contradicción del informe")
        out_widths.append(1.5)
    else:
        outside = [row[:3] for row in outside]
    if not outside:
        outside = [["", "Ningún motor.", ""] + ([""] if conflicts else [])]
        outside_codes = [None]
    in_headers = ["No", "Motor", "Condición global"]
    in_widths = [0.55, 3.1, 1.6]
    rows_in = inside or [["", "Ningún motor.", ""]]
    codes_in = inside_codes or [None]
    gap = 0.35
    left_w = 6.6 if conflicts else 5.9
    right_w = W - 2 * MARGIN - left_w - gap
    height = 6.85 - top
    out_title = "Fuera de Normal según la contratista"
    in_title = "Normal según la contratista"
    font = min(
        deck.table_font(left_w, height, out_headers, outside, out_widths, 13, out_title, _ROW_AIR),
        deck.table_font(right_w, height, in_headers, rows_in, in_widths, 13, in_title, _ROW_AIR),
    )
    for left, width, headers, rows, widths, codes, title in (
        (MARGIN, left_w, out_headers, outside, out_widths, outside_codes, out_title),
        (MARGIN + left_w + gap, right_w, in_headers, rows_in, in_widths, codes_in, in_title),
    ):

        def fills(r: int, c: int, _t: str, codes: list[str | None] = codes) -> str | None:
            return codes[r] if c == 2 else None

        deck.table_at(
            left,
            top + 0.05,
            width,
            height,
            headers,
            rows,
            widths,
            fills=fills,
            size=font,
            title=title,
            padding=_ROW_AIR,
            center={0, 2, 3},
            rules=True,
            strong={1},
        )


def build(
    unit_name: str,
    motors: list[MotorEntry],
    levels: list[str],
    scope: str,
    unit_rows: list[tuple[str, dict[str, Any]]],
    sources: list[str],
    image_loader: Callable[[str], bytes | None] | None = None,
    comments: str = "own",
) -> bytes:
    """`motors`: los del filtro (una hoja por modo cada uno). `unit_rows`: todos los de la
    unidad (nombre, datos). `image_loader` ya no se usa: la hoja única no tiene espacio para
    la imagen del espectro (2026-12-27); se conserva por compatibilidad con el servicio."""

    deck = Slides(f"Gemelo Digital · {unit_name} · Pruebas eléctricas")
    included = ", ".join(label(level) for level in LEVEL_ORDER if level in levels)
    deck.cover_wide(
        [
            "Informe de pruebas eléctricas",
            "Motores de media tensión · OFF-LINE y ON-LINE",
            unit_name,
        ],
        [
            "Central Termoguajira",
            f"Alcance: {scope}",
            f"Condiciones incluidas: {included}",
            f"Fuente: {'; '.join(sources)}",
        ],
    )
    _tests_sheet(deck)
    # Primera parte OFF-LINE y segunda ON-LINE; una hoja por motor en cada una.
    tested = [m for m in motors if not not_tested(m.data)]
    for mode, _title in MODES:
        shown = [m for m in tested if _executed(m.data, mode)]
        if not shown:
            continue
        _part_cover(deck, mode, unit_name, len(shown))
        for motor in shown:
            _motor_sheet(deck, motor, mode, comments)
    _unit_summary(deck, unit_name, unit_rows)
    deck.closing()
    return deck.save()
