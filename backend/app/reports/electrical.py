"""Informe de pruebas eléctricas: resumen en diapositivas horizontales, como el de GECELCA.

Réplica de la estructura del resumen «Pruebas predictivas motores de 6,9 kV»:

1. Portada OFF-LINE, pruebas realizadas OFF-LINE y condiciones globales de la unidad.
2. Por cada motor del filtro, una hoja «Hallazgos y recomendaciones» OFF-LINE: a la
   izquierda qué falla y por qué, en pocas líneas; a la derecha la tabla de ensayos y
   la gráfica de tendencia de lo que falla; abajo la condición global.
3. Portada ON-LINE, pruebas realizadas ON-LINE y, por motor, la hoja ON-LINE con la
   imagen del informe original (espectro del rotor o de excentricidad) cuando existe.

No recalcula la condición: es la que declara la contratista (AGENTS 40). «Qué falla»
compara cada valor con el límite que el propio informe imprime junto al ensayo
(cálculo determinista, AGENTS 12); el «por qué» es el análisis de la contratista.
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


# Misma relación ensayo → valor → condición que la vista del motor (ReportView.tsx).
OFFLINE_ROWS = (
    Row(
        "Aislamiento",
        "Factor de potencia / tan δ @ 2 kV (máx. 1,5 %)",
        ("resultados_offline", "fp_2kv"),
        ("condiciones", "fp_tan_delta"),
        "%",
        limit=("max", 1.5),
        short="Factor de potencia @ 2 kV",
    ),
    Row(
        "Aislamiento",
        "«Tip-Up» por fases (máx. 1,0 %)",
        ("resultados_offline", "tip_up"),
        ("condiciones", "fp_tan_delta"),
        "%",
        limit=("max", 1.0),
        short="Tip-Up",
    ),
    Row(
        "Aislamiento",
        "Capacitancia por fases",
        ("resultados_offline", "capacitancia_pf"),
        ("condiciones", "fp_tan_delta"),
        "pF",
        1,
        short="Capacitancia por fases",
    ),
    Row(
        "Aislamiento",
        "R. aislamiento 1 min (mín. 100 MΩ)",
        ("resultados_offline", "ir_1min_mohm"),
        ("condiciones", "indice_polarizacion"),
        "MΩ",
        0,
        limit=("min", 100.0),
        short="Resistencia de aislamiento al minuto",
    ),
    Row(
        "Aislamiento",
        "Índice de polarización (IP ≥ 2,0)",
        ("resultados_offline", "indice_polarizacion"),
        ("condiciones", "indice_polarizacion"),
        limit=("min", 2.0),
        short="Índice de polarización",
    ),
    Row(
        "Aislamiento",
        "Step voltage, fases vs. tierra",
        None,
        ("condiciones", "step_voltage"),
        short="Step voltage",
    ),
    Row(
        "Aislamiento",
        "Capacitancia a tierra (CTG)",
        ("resultados_offline", "ctg_nf"),
        ("anexos", "capacitancia_tierra", "condicion"),
        "nF",
        1,
        short="Capacitancia a tierra",
    ),
    Row(
        "Devanados",
        "Desbalance inductivo (máx. 7 %)",
        ("resultados_offline", "desbalance_inductivo_pct"),
        ("condiciones", "inductancias"),
        "%",
        limit=("max", 7.0),
        short="Desbalance inductivo",
    ),
    Row(
        "Devanados",
        "Desbalance resistivo (máx. 3 %)",
        ("resultados_offline", "desbalance_resistivo_pct"),
        ("condiciones", "resistencia_devanados"),
        "%",
        limit=("max", 3.0),
        short="Desbalance resistivo",
    ),
)
ONLINE_ROWS = (
    Row(
        "Circuito de potencia",
        "% Desbalance de tensión (máx. 5 %)",
        ("resultados_online", "desbalance_tension_pct"),
        ("condiciones", "circuito_potencia"),
        "%",
        limit=("max", 5.0),
        short="Desbalance de tensión",
    ),
    Row(
        "Circuito de potencia",
        "% Desbalance de corriente (máx. 7 %)",
        ("resultados_online", "desbalance_corriente_pct"),
        ("condiciones", "circuito_potencia"),
        "%",
        limit=("max", 7.0),
        short="Desbalance de corriente",
    ),
    Row(
        "Calidad de potencia",
        "THD de tensión fase-fase (máx. 5 %)",
        ("resultados_online", "thd_tension_pct"),
        ("condiciones", "calidad_potencia"),
        "%",
        limit=("max", 5.0),
        short="THD de tensión",
    ),
    Row(
        "Calidad de potencia",
        "THD de corriente (máx. 7 %)",
        ("resultados_online", "thd_corriente_pct"),
        ("condiciones", "calidad_potencia"),
        "%",
        limit=("max", 7.0),
        short="THD de corriente",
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
        "Desbalance de impedancia (máx. 7 %)",
        ("resultados_online", "desbalance_impedancia_pct"),
        ("condiciones", "estator"),
        "%",
        limit=("max", 7.0),
        short="Desbalance de impedancia",
    ),
    # «≥ 54 dB» es la diferencia entre la fundamental y la Fpp: el valor (negativo) debe quedar en −54 dB o menos.
    Row(
        "Evaluación del rotor",
        "Amplitud Fpp – Δ(dB) (≥ 54 dB)",
        ("resultados_online", "fpp_db"),
        ("condiciones", "rotor"),
        "dB",
        limit=("max", -54.0),
        short="Frecuencia de paso de polos Fpp – Δ(dB)",
    ),
    Row(
        "Air gap",
        "Pico 1 (ideal < 15 dB, máx. 20 dB)",
        ("resultados_online", "pico_1_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 1 de excentricidad",
    ),
    Row(
        "Air gap",
        "Pico 2 (ideal < 15 dB, máx. 20 dB)",
        ("resultados_online", "pico_2_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 2 de excentricidad",
    ),
    Row(
        "Air gap",
        "Pico 3 (ideal < 15 dB, máx. 20 dB)",
        ("resultados_online", "pico_3_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 3 de excentricidad",
    ),
    Row(
        "Air gap",
        "Pico 4 (ideal < 15 dB, máx. 20 dB)",
        ("resultados_online", "pico_4_db"),
        ("condiciones", "air_gap"),
        "dB",
        limit=("max", 20.0),
        short="Pico 4 de excentricidad",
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

    Devuelve (condición de los anexos, fuente) cuando el resumen declara una condición
    global distinta de la peor entre los ensayos. No se resuelve: el informe muestra
    las dos y el usuario corrige con el candado si corresponde.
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
                    return other["valor"], other.get("fuente") or "anexos del informe"
    conditions = data.get("condiciones")
    annexes = worst(list(conditions.values()) if isinstance(conditions, dict) else [])
    if annexes and (declared not in SEVERITY or SEVERITY[annexes] > SEVERITY[declared]):
        return annexes, "Peor condición entre los ensayos del informe"
    return None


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


def _failing_groups(data: dict[str, Any], rows: tuple[Row, ...]) -> list[tuple[str, str]]:
    """Grupos de ensayos que la contratista no declara en Normal: [(grupo, condición)]."""

    out: dict[str, str] = {}
    for row in rows:
        condition = dig(data, row.cond)
        if condition in ("OBSERVACION", "PRECAUCION", "SEVERO"):
            out.setdefault(_group(row), condition)
    return list(out.items())


def _limit_text(row: Row) -> str:
    kind, value = row.limit or ("", 0.0)
    digits = 0 if float(value).is_integer() else 1
    shown = f"{fmt_number(value, digits)} {row.unit}".strip()
    return f"máximo {shown}" if kind == "max" else f"mínimo {shown}"


def findings(data: dict[str, Any], rows: tuple[Row, ...]) -> list[str]:
    """Qué falla: valores fuera del límite que imprime el informe, por grupo en condición.

    Si el grupo está en condición pero ningún valor sale del límite, se dice tal cual:
    la condición es la que declara la contratista (ver su análisis).
    """

    lines = []
    for group, condition in _failing_groups(data, rows):
        members = [row for row in rows if _group(row) == group]
        outside = []
        for row in members:
            value = _number(dig(data, row.path))
            if value is None or row.limit is None:
                continue
            kind, limit = row.limit
            if (kind == "max" and value > limit) or (kind == "min" and value < limit):
                verb = "supera el" if kind == "max" else "está por debajo del"
                outside.append(
                    f"{row.short}: {_value(data, row)}, {verb} {_limit_text(row)} del informe"
                )
        name = GROUP_NAMES.get(group, members[0].zone)
        if outside:
            lines.append(f"{name} ({label(condition)}). " + "; ".join(outside) + ".")
        else:
            lines.append(
                f"{name} ({label(condition)}, según la contratista). Los valores están dentro de los "
                "límites del informe; ver el análisis."
            )
    return lines


def analysis(conclusions: list[str], groups: list[str]) -> list[str]:
    """Del análisis de la contratista, las frases que hablan de lo que falla (breve).

    Toma el párrafo que menciona lo que falla y, de él, las frases que lo nombran (sin
    las referencias a anexos), hasta unas 320 letras. El texto es de la contratista; no
    se reescribe, solo se recorta en frases completas.
    """

    if not conclusions:
        return []
    words = [w for g in groups for w in GROUP_WORDS.get(g, ())]
    picked = [c for c in conclusions if any(w in c.lower() for w in words)] if words else []
    paragraph = (picked or conclusions[:1])[0]
    sentences = split_sentences(paragraph)
    sentences = [
        x
        for x in sentences
        if not x.lower().startswith(("ver anexo", "ver grafica", "ver gráfica"))
    ]
    relevant = [x for x in sentences if any(w in x.lower() for w in words)] or sentences
    out = ""
    for sentence in relevant:
        if out and len(out) + len(sentence) > 320:
            break
        out = f"{out} {sentence}".strip()
    return [out] if out else []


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
    results = [(row, _value(data, row), dig(data, row.cond)) for row in rows]
    groups = [_group(row) for row, _, _ in results]
    return (
        [[row.zone, row.test, value, label(cond)] for row, value, cond in results],
        lambda r, c, _t: results[r][2] if c == 3 else None,
        lambda r, c: groups[r] if c == 3 else (results[r][0].zone if c == 0 else None),
    )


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
        f"El informe se contradice: resumen {label(level)}, anexos {label(conflict[0])}. Se muestran las dos."
        if conflict
        else ""
    )
    top = deck.sheet("HALLAZGOS Y RECOMENDACIONES", motor.name.upper(), note)
    executed = data.get("ejecutados") if isinstance(data.get("ejecutados"), dict) else {}
    groups = [g for g, _ in _failing_groups(data, rows)]
    date = fmt_date(data.get("fecha_online" if online else "fecha_offline"))
    pages = _as_list(dig(data, ("informe", "paginas")))
    source = f"{motor.report_label}" + (f", págs. {pages[0]}–{pages[-1]}" if pages else "")

    paragraphs: list[tuple[str, bool]] = []
    headings: set[int] = set()
    if not executed.get(mode, True):
        paragraphs.append((f"No se ejecutaron pruebas {mode_title} en esta campaña.", False))
    else:
        fails = findings(data, rows)
        headings.add(len(paragraphs))
        paragraphs.append(("Qué falla", False))
        if fails:
            paragraphs += [(line, True) for line in fails]
        else:
            other = "OFF-LINE" if online else "ON-LINE"
            paragraphs.append(
                (
                    f"De los valores obtenidos en las pruebas {mode_title} no se observan "
                    "condiciones negativas en las zonas de falla analizadas.",
                    False,
                )
            )
            if level in ("OBSERVACION", "PRECAUCION", "SEVERO"):
                paragraphs.append(
                    (
                        f"El estado de {label(level).lower()} está asociado a las pruebas {other}.",
                        False,
                    )
                )
        why = analysis(
            _texts(data.get("conclusiones_online" if online else "conclusiones_offline")), groups
        )
        if fails and why:
            headings.add(len(paragraphs))
            paragraphs.append(("Por qué (análisis de la contratista)", False))
            paragraphs += [(text, False) for text in why]
        recommendations = _texts(data.get("recomendaciones"))
        if online and recommendations and level in ("OBSERVACION", "PRECAUCION", "SEVERO"):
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
        table_rows, fills, merge = _table_rows(data, rows)
        used = deck.table_at(
            RIGHT_X,
            right_top,
            RIGHT_W,
            2.95,
            ["Zona de falla", "Ensayo (límite del informe)", "Resultado", "Condición por ensayo"],
            table_rows,
            [1.4, 3.2, 1.2, 1.5],
            fills=fills,
            size=8,
            merge_key=merge,
            align_right={2},
            title=f"Modo {mode_title} · criterio de la contratista",
        )
        right_top += used + 0.1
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
                f"Anexos: {label(conflict[0])}" if conflict else "",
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
