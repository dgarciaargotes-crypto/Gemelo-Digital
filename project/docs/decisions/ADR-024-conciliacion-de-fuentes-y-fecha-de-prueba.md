# ADR-024: Conciliación de fuentes del informe, nombre y orden por fecha de prueba

**Estado:** aceptada (2026-11-16)
**Contexto de decisión:** el usuario subió el informe de U1 de 2025 y encontró errores de transcripción (por ejemplo, el pulverizador de carbón A). Pidió «rectificar bien la transcripción», poder eliminar un informe subido por error, nombrar los informes («Informe año 2026») de forma automática y editable, y que siempre se muestre el resultado del informe más reciente **por fecha de las pruebas**, no por fecha de carga.
**Relacionada con:** ADR-021, ADR-023, `docs/modules/ELECTRICAL_REPORT_IMPORT.md` (apartado «Rectificación del extractor…»).

## Contexto

Una auditoría de coherencia sobre los tres informes reales (U1-2025, U1-2026 y U2-2026) separó dos clases de diferencia:

1. **Errores del extractor:** separador decimal distinto entre informes, columnas de la sección 8 desplazadas, etiquetas de fecha en dos renglones, marcas del eje tomadas como datos, textos duplicados, fechas mal digitadas y mediciones en casillas sin fecha. Se corrigieron (`plantilla-gew/2`).
2. **Contradicciones del propio PDF:** el mismo dato aparece en el resumen del motor, en el resumen general, en la tabla del anexo y en su gráfica, y la plantilla de Excel del contratista arrastra valores de campañas anteriores. Ejemplos: la tabla ON-LINE del resumen repite el primer valor histórico en casi todos los motores; en U2 el texto «% Desbalance» repite la campaña anterior mientras la tabla del analizador y la gráfica traen la actual; en 2026 algunas fechas OFF-LINE del encabezado son de 2025.

La regla 37 anterior impedía resolver discrepancias, de modo que se mostraba el valor del resumen aunque fuera de otra campaña.

## Decisión

1. **Se muestra la fuente de medición** de cada dato: tabla del anexo 1 (OFF-LINE); punto actual de la gráfica del anexo 2.4 (desbalances ON-LINE, que coincide con la tabla del analizador, una imagen en el PDF); anexo 2.4.3 (THD, cos φ, HVF); tablas de los anexos 2.1 y 2.2 (FPP y picos); encabezado de cada anexo (fechas). **Enmienda del 2026-12-11 (decisión del usuario):** las condiciones, por ensayo y global, se transcriben de la sección 8; el encabezado del anexo y el listado 7.1, si dicen otra cosa, quedan como contradicción.
2. **Cada contradicción queda registrada** en `data.discrepancias` con el valor mostrado, su fuente y página, y los otros valores con las suyas. La aplicación las lista en el motor («El informe se contradice en N datos»). No se calcula ni se inventa ningún valor: solo se elige entre lo que el informe ya dice. El redondeo del resumen no cuenta como contradicción.
3. La condición global se transcribe de la sección 8. Si el listado 7.1 declara otra, se señalan las dos. Ya no se compara con el peor nivel de los ensayos (enmienda del 2026-12-11).
4. Cada informe tiene **nombre** (`name`, «Informe año AAAA», automático y editable) y **fecha de prueba** (`test_date`, la prueba más reciente de sus motores).
5. Los informes y los resultados de cada motor se ordenan y se eligen por **fecha de prueba**. Cada motor muestra su prueba más reciente; uno sin prueba en la última campaña muestra la anterior.
6. Un informe se puede **eliminar** (queda en la auditoría; por la regla de originales inmutables el almacenamiento no borra el PDF, que queda sin referencia) y **volver a leer** con el extractor actual, conservando las correcciones hechas con el candado.

## Consecuencias

- Los valores mostrados pueden diferir de la página de resumen del PDF; el recuadro de contradicciones explica por qué y dónde está cada valor.
- La regla 37 de AGENTS cambia: el extractor sigue sin corregir cifras, pero elige la fuente de medición y señala la contradicción.
- Si el contratista corrige su plantilla, las contradicciones desaparecen solas al volver a leer el informe.
- Migración `0010_report_name_test_date`; API `PATCH /electrical-reports/{id}` y `POST /electrical-reports/{id}/reprocess`.
