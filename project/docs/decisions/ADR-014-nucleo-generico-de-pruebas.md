# ADR-014 — Núcleo genérico de pruebas configurado por catálogo

- **Estado:** Aceptada por el usuario (plan de la Fase 3 aprobado el 2026-11-08)
- **Fecha:** 2026-11-08
- **Relacionada con:** Fase 3, Hito 3A; FR-04; CA-05

## Contexto

PRUEBA_MOTOR debe registrar pruebas eléctricas ONLINE y OFFLINE, vibraciones, termografías y técnicas futuras. Una tabla por prueba obligaría a migrar el esquema y escribir código cada vez que la planta adopte un ensayo o un parámetro. Guardar todos los valores en un JSON libre impediría validar tipos y unidades y consultar mediciones.

## Decisión

1. Un catálogo de datos define cada técnica: `test_types` (código, categoría, modalidad, estado, validación técnica y `config_version`) y `test_parameter_definitions` (tipo de dato, magnitud, unidad por defecto, opciones, obligatoriedad y qué contexto admite: fase, punto, dirección y tiempo de lectura).
2. Las ejecuciones (`test_executions`) y las mediciones (`test_measurements`) son comunes a todas las técnicas. Cada medición tiene columnas tipadas: solo se llena la que corresponde al tipo del parámetro.
3. Cada medición conserva el texto y la unidad originales (`raw_value`, `raw_unit`), su unidad canónica y, solo con factor exacto, un valor normalizado (ADR-016).
4. Se distinguen valor medido y calculado (`value_kind`). Un cálculo del sistema (`origin = calculated`) exige fórmula y registra sus entradas en `test_measurement_inputs`. Un valor calculado impreso en un informe se registra como transcrito, con su informe de origen. Un valor calculado no se acepta como dato digitado sin fuente.
5. El rango informativo de un parámetro solo marca `out_of_informative_range` para advertir posibles errores de captura. Nunca aprueba, rechaza ni clasifica.
6. Los campos que definen el significado de un parámetro (código, tipo de dato, magnitud y tipo de valor) no se editan; para cambiarlos se crea otro parámetro. No se pueden quitar opciones que ya tienen mediciones.
7. Cada ejecución guarda la `config_version` del tipo con que se registró. Agregar o editar un parámetro, o cambiar la modalidad, incrementa esa versión.
8. El catálogo inicial (Hito 3B) se cargará con el estado de validación «pendiente» hasta que lo confirme Servicios Técnicos Eléctricos.

## Consecuencias

- Una técnica o parámetro nuevo se crea desde la API (y en 3B desde la interfaz) sin migraciones.
- Las validaciones de tipo, unidad y contexto son las mismas para todas las técnicas.
- Las series de muchos puntos (step voltage, tip-up, espectros) y las evidencias se añaden en 3B y 3C sobre este núcleo.
