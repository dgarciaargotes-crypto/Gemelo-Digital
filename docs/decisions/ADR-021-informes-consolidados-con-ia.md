# ADR-021 — Informes consolidados de pruebas eléctricas: documento de unidad, contrato JSON y extracción con IA

- **Estado:** Propuesta. El requisito es del usuario (2026-11-09), que precisó ese día los puntos 8 y 9; el resto del diseño está pendiente de su aprobación. No hay código.
- **Nota 2026-11-16:** parcialmente reemplazada por ADR-023 (extractor determinista, sin IA obligatoria, y sin borrador previo). El contrato y la IA como adaptador opcional siguen como referencia.
- **Fecha:** 2026-11-09
- **Relacionada con:** FR-14, FR-08, FR-04; CA-27 a CA-39; ADR-014, ADR-015, ADR-018, ADR-019 y ADR-022
- **Detalle:** `docs/modules/ELECTRICAL_REPORT_IMPORT.md`

## Contexto

Los informes de pruebas eléctricas llegan consolidados por unidad: un PDF con una sección por motor. El usuario pidió cargar el informe una sola vez, interpretarlo con la API de Claude y repartir los resultados en el historial de cada motor, separados en ONLINE y OFFLINE. Fijó tres decisiones:

1. El JSON `gecelca.informe-pruebas-motor/1.0` es el contrato de salida.
2. Un informe produce múltiples registros.
3. Cada campaña se agrega al historial sin sobrescribir.

El modelo actual no lo permite por tres razones: cada documento pertenece a un motor, una evidencia solo cita documentos de su mismo motor (ADR-018) y no existe ningún proveedor de IA.

La Fase 3 excluyó de forma expresa la IA generativa y la extracción por API. Por eso FR-14 no es parte de la Fase 3: es un adelanto acotado de la Fase 5 (FR-08).

## Decisión propuesta

1. **Documento de unidad.** Un documento puede pertenecer a una unidad en lugar de a un motor. El almacenamiento, el hash, las versiones y el visor no cambian. Un documento pertenece a un motor o a una unidad, nunca a ambos.
2. **Evidencia entre unidad y motor.** Una prueba puede citar un documento de **la unidad de su motor**, con el intervalo de páginas de su sección. Sigue prohibido citar documentos de otro motor o de otra unidad. Esto modifica la regla de ADR-018.
3. **Contrato.** El JSON del usuario se adopta sin cambios como estructura por motor. Se deriva de él un esquema validable. Para un informe completo se añade una envoltura con la lista de secciones (decisión abierta D-3).
4. **Lote de importación.** Cada procesamiento crea un lote con el documento, la unidad, el proveedor, el modelo, la versión de las instrucciones, la fecha, el estado y el resultado por sección. Un lote nunca se borra.
5. **Proveedor por interfaz.** `AIProvider` con dos adaptadores: uno simulado, determinista y sin red, y uno para la API de Claude. La clave se lee del entorno en el backend. El adaptador activo se elige por configuración.
6. **La IA transcribe; el backend interpreta.** La IA devuelve texto de la fuente con su página. El análisis de números, la conversión de unidades y el emparejamiento con el inventario son deterministas y están en el backend.
7. **Emparejamiento de motores.** Coincidencia única por nombre normalizado o alias dentro de la unidad del informe. Cualquier otro caso queda sin asignar y pasa a revisión manual. La elección manual puede guardarse como alias.
8. **Borrador modificable (decisión del usuario).** La extracción termina en una previsualización editable por motor. El usuario corrige campos, cambia el motor si hace falta y aprueba o no cada sección. Solo una sección aprobada crea registros en el historial, con origen «extraído por IA» y el nombre de quien aprobó (ADR-015). Cada corrección conserva el valor transcrito y el corregido. Una sección no aprobada queda en el lote con su motivo.
9. **Condición (decisión del usuario).** La aplicación calcula la condición por ensayo y la global con reglas versionadas: ver ADR-022. El estado y la condición que declara el informe se guardan aparte, como dato del informe.
12. **Parámetros.** Lista cerrada: los del contrato. El catálogo se ajusta a ella.
13. **Presentación.** Composición de la guía HTML del usuario, con la paleta GECELCA.
10. **Persistencia doble.** Se conserva el JSON validado de cada sección y se proyectan sus mediciones al modelo tipado. El JSON se usa para mostrar las tablas; el modelo tipado, para historial y tendencias.
11. **Idempotencia.** Reprocesar un informe crea otro lote. No se duplican ejecuciones de la misma sección, motor y fecha: se ofrece comparar o crear una revisión.

## Alternativas descartadas

- **Copiar el informe en la biblioteca de cada motor:** duplica el original 23 veces y rompe la trazabilidad a un único archivo.
- **Dividir el PDF por motor:** crea derivados que pueden confundirse con originales; el usuario pidió expresamente evitar la división manual y conservar el consolidado como fuente.
- **Guardar solo el JSON:** impide el historial tipado, las unidades normalizadas y las tendencias; contradice la instrucción de no almacenar todo en un JSON sin estructura.
- **Guardar solo el modelo tipado:** pierde la composición del informe que el usuario quiere ver en pantalla.
- **Dejar que la IA asigne el motor y apruebe:** contradice AGENTS 8 y 10.

## Consecuencias

- Migración nueva: documentos de unidad, lotes, secciones extraídas y ubicación de origen por medición.
- El catálogo de pruebas eléctricas se ajusta a los parámetros del contrato: entran CTG, RIC, circuito y calidad de potencia y desbalance de impedancia; se desactivan las descargas parciales.
- Dependencia nueva en el backend: el SDK de la API de Claude. Requiere registrarla y fijar su versión.
- El procesamiento tiene costo por informe y depende de la red; el adaptador simulado mantiene las pruebas automáticas sin red.
- Antes de procesar informes reales deben registrarse el producto, el modelo y las condiciones de uso autorizadas.
