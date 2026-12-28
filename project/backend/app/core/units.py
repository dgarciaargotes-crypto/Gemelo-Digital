"""Registro de magnitudes y unidades de medida (ADR-016).

Cada parámetro de prueba declara una magnitud. Una medición solo se acepta en
una unidad de esa magnitud. Dentro de una misma familia se normaliza con
factores **exactos por definición** (prefijos SI, 1 min = 60 s, 1 in = 25,4 mm,
1 g = 9,80665 m/s²). No hay conversiones afines (°C, K, °F) ni entre familias
distintas: en esos casos el valor normalizado queda vacío y se conserva el
original.
"""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass
from decimal import Decimal, localcontext
from fractions import Fraction


@dataclass(frozen=True)
class UnitDef:
    symbol: str
    name: str
    quantity: str
    family: str
    factor: Fraction | None  # factor hacia la unidad base de la familia


@dataclass(frozen=True)
class QuantityDef:
    code: str
    name: str


QUANTITIES: dict[str, QuantityDef] = {
    item.code: item
    for item in (
        QuantityDef("dimensionless", "Adimensional"),
        QuantityDef("fraction", "Fracción o porcentaje"),
        QuantityDef("resistance", "Resistencia o impedancia"),
        QuantityDef("voltage", "Tensión"),
        QuantityDef("current", "Corriente"),
        QuantityDef("time", "Tiempo"),
        QuantityDef("temperature", "Temperatura"),
        QuantityDef("relative_humidity", "Humedad relativa"),
        QuantityDef("frequency", "Frecuencia"),
        QuantityDef("capacitance", "Capacitancia"),
        QuantityDef("inductance", "Inductancia"),
        QuantityDef("partial_discharge", "Magnitud de descarga parcial"),
        QuantityDef("vibration_velocity", "Velocidad de vibración"),
        QuantityDef("vibration_acceleration", "Aceleración de vibración"),
        QuantityDef("vibration_displacement", "Desplazamiento de vibración"),
        QuantityDef("rotational_speed", "Velocidad de giro"),
        QuantityDef("power", "Potencia"),
        QuantityDef("length", "Longitud o distancia"),
        QuantityDef("angle", "Ángulo"),
        QuantityDef("count", "Conteo"),
        QuantityDef("level_db", "Nivel en decibelios"),
    )
}

_F = Fraction

UNITS: tuple[UnitDef, ...] = (
    UnitDef("1", "Adimensional", "dimensionless", "dimensionless", _F(1)),
    UnitDef("1", "Fracción", "fraction", "fraction", _F(1)),
    UnitDef("%", "Porcentaje", "fraction", "fraction", _F(1, 100)),
    UnitDef("µΩ", "Microohmio", "resistance", "ohm", _F(1, 10**6)),
    UnitDef("mΩ", "Miliohmio", "resistance", "ohm", _F(1, 10**3)),
    UnitDef("Ω", "Ohmio", "resistance", "ohm", _F(1)),
    UnitDef("kΩ", "Kiloohmio", "resistance", "ohm", _F(10**3)),
    UnitDef("MΩ", "Megaohmio", "resistance", "ohm", _F(10**6)),
    UnitDef("GΩ", "Gigaohmio", "resistance", "ohm", _F(10**9)),
    UnitDef("TΩ", "Teraohmio", "resistance", "ohm", _F(10**12)),
    UnitDef("mV", "Milivoltio", "voltage", "volt", _F(1, 10**3)),
    UnitDef("V", "Voltio", "voltage", "volt", _F(1)),
    UnitDef("kV", "Kilovoltio", "voltage", "volt", _F(10**3)),
    UnitDef("nA", "Nanoamperio", "current", "ampere", _F(1, 10**9)),
    UnitDef("µA", "Microamperio", "current", "ampere", _F(1, 10**6)),
    UnitDef("mA", "Miliamperio", "current", "ampere", _F(1, 10**3)),
    UnitDef("A", "Amperio", "current", "ampere", _F(1)),
    UnitDef("kA", "Kiloamperio", "current", "ampere", _F(10**3)),
    UnitDef("ms", "Milisegundo", "time", "second", _F(1, 10**3)),
    UnitDef("s", "Segundo", "time", "second", _F(1)),
    UnitDef("min", "Minuto", "time", "second", _F(60)),
    UnitDef("h", "Hora", "time", "second", _F(3600)),
    UnitDef("°C", "Grado Celsius", "temperature", "celsius", _F(1)),
    UnitDef("K", "Kelvin", "temperature", "kelvin", _F(1)),
    UnitDef("°F", "Grado Fahrenheit", "temperature", "fahrenheit", _F(1)),
    UnitDef("%HR", "Porcentaje de humedad relativa", "relative_humidity", "rh", _F(1)),
    UnitDef("Hz", "Hercio", "frequency", "hertz", _F(1)),
    UnitDef("kHz", "Kilohercio", "frequency", "hertz", _F(10**3)),
    UnitDef("MHz", "Megahercio", "frequency", "hertz", _F(10**6)),
    UnitDef("CPM", "Ciclos por minuto", "frequency", "hertz", _F(1, 60)),
    UnitDef("pF", "Picofaradio", "capacitance", "farad", _F(1, 10**12)),
    UnitDef("nF", "Nanofaradio", "capacitance", "farad", _F(1, 10**9)),
    UnitDef("µF", "Microfaradio", "capacitance", "farad", _F(1, 10**6)),
    UnitDef("F", "Faradio", "capacitance", "farad", _F(1)),
    UnitDef("µH", "Microhenrio", "inductance", "henry", _F(1, 10**6)),
    UnitDef("mH", "Milihenrio", "inductance", "henry", _F(1, 10**3)),
    UnitDef("H", "Henrio", "inductance", "henry", _F(1)),
    # La carga aparente y la amplitud en tensión no son convertibles entre sí.
    UnitDef("pC", "Picoculombio", "partial_discharge", "coulomb", _F(1, 10**12)),
    UnitDef("nC", "Nanoculombio", "partial_discharge", "coulomb", _F(1, 10**9)),
    UnitDef("mV", "Milivoltio (amplitud de pulso)", "partial_discharge", "volt", _F(1, 10**3)),
    UnitDef("V", "Voltio (amplitud de pulso)", "partial_discharge", "volt", _F(1)),
    UnitDef("dBm", "Decibelio-milivatio", "partial_discharge", "dbm", None),
    UnitDef("mm/s", "Milímetro por segundo", "vibration_velocity", "m_per_s", _F(1, 10**3)),
    UnitDef("in/s", "Pulgada por segundo", "vibration_velocity", "m_per_s", _F(254, 10**4)),
    UnitDef("m/s²", "Metro por segundo cuadrado", "vibration_acceleration", "m_per_s2", _F(1)),
    UnitDef(
        "mm/s²",
        "Milímetro por segundo cuadrado",
        "vibration_acceleration",
        "m_per_s2",
        _F(1, 10**3),
    ),
    UnitDef("g", "Gravedad estándar", "vibration_acceleration", "m_per_s2", _F(980665, 10**5)),
    UnitDef("µm", "Micrómetro", "vibration_displacement", "metre", _F(1, 10**6)),
    UnitDef("mm", "Milímetro", "vibration_displacement", "metre", _F(1, 10**3)),
    UnitDef("mil", "Milésima de pulgada", "vibration_displacement", "metre", _F(254, 10**7)),
    UnitDef("rpm", "Revoluciones por minuto", "rotational_speed", "rpm", _F(1)),
    UnitDef("W", "Vatio", "power", "watt", _F(1)),
    UnitDef("kW", "Kilovatio", "power", "watt", _F(10**3)),
    UnitDef("MW", "Megavatio", "power", "watt", _F(10**6)),
    UnitDef("mm", "Milímetro", "length", "metre", _F(1, 10**3)),
    UnitDef("cm", "Centímetro", "length", "metre", _F(1, 10**2)),
    UnitDef("m", "Metro", "length", "metre", _F(1)),
    UnitDef("°", "Grado sexagesimal", "angle", "degree", _F(1)),
    UnitDef("1", "Cantidad", "count", "count", _F(1)),
    UnitDef("dB", "Decibelio", "level_db", "db", None),
)

# Alias de escritura frecuentes. Se excluyen los ambiguos: «C» no es °C.
_ALIASES = {
    "ohm": "Ω",
    "ohms": "Ω",
    # «mohm» no se admite: no distingue miliohmio de megaohmio.
    "kohm": "kΩ",
    "gohm": "GΩ",
    "tohm": "TΩ",
    "ºc": "°C",
    "degc": "°C",
    "ºf": "°F",
    "degf": "°F",
    "r/min": "rpm",
    "cpm": "CPM",
    "m/s2": "m/s²",
    "mm/s2": "mm/s²",
    "%rh": "%HR",
    "%hr": "%HR",
    "adimensional": "1",
}

# Unidad base de cada familia: la de factor 1. Las familias cuya unidad SI no se
# acepta como entrada declaran su base explícitamente (m/s, C).
_BASE_BY_FAMILY: dict[str, str] = {"m_per_s": "m/s", "coulomb": "C"}
for _unit in UNITS:
    if _unit.factor == 1 and _unit.family not in _BASE_BY_FAMILY:
        _BASE_BY_FAMILY[_unit.family] = _unit.symbol


def _canonical_symbol(raw: str) -> str:
    text = unicodedata.normalize("NFC", raw.strip())
    # Signo micro (U+00B5) frente a letra griega mu (U+03BC) y la «u» ASCII.
    text = text.replace("μ", "µ")
    if text.startswith("u") and len(text) > 1 and text[1] in "ΩAFHmV":
        text = "µ" + text[1:]
    text = text.replace("Ohm", "Ω") if text.endswith("Ohm") else text
    return _ALIASES.get(text.lower(), text)


def units_for(quantity: str) -> list[UnitDef]:
    return [unit for unit in UNITS if unit.quantity == quantity]


def resolve_unit(quantity: str, raw_unit: str | None) -> UnitDef | None:
    """Devuelve la unidad canónica si pertenece a la magnitud; si no, None."""

    if raw_unit is None or not raw_unit.strip():
        return None
    symbol = _canonical_symbol(raw_unit)
    for unit in units_for(quantity):
        if unit.symbol == symbol:
            return unit
    return None


def normalize(value: Decimal, unit: UnitDef) -> tuple[Decimal | None, str | None]:
    """Valor en la unidad base de la familia, solo con factores exactos."""

    if unit.factor is None:
        return None, None
    base = _BASE_BY_FAMILY.get(unit.family)
    if base is None:
        return None, None
    exact = Fraction(value) * unit.factor
    with localcontext() as context:
        context.prec = 28
        normalized = Decimal(exact.numerator) / Decimal(exact.denominator)
    return normalized.normalize(), base


def is_known_quantity(code: str) -> bool:
    return code in QUANTITIES
