# ADR-023 — Extractor determinista de informes eléctricos, resultados visibles al subir y edición con candado

- **Estado:** Aceptada e implementada (2026-11-16). Decisión del usuario sobre el rumbo de FR-14; la elección «sin IA» la tomó el agente por delegación del usuario.
- **Fecha:** 2026-11-16
- **Relacionada con:** FR-14; ADR-021, ADR-022, ADR-015, ADR-018; decisiones D-7, D-11 y D-15
- **Reemplaza:** de ADR-021, la extracción obligatoria con IA; de FR-14, la regla de borrador y aprobación previa (P-1; AGENTS 8 y 38 para FR-14)
- **Detalle:** `docs/modules/ELECTRICAL_REPORT_IMPORT.md`

## Contexto

El usuario pidió que ningún dato de documentación del motor ni de pruebas eléctricas se capture a mano: el informe consolidado de la unidad (U1: 23 motores; U2: 17) se sube con un botón en la página de la unidad y la aplicación reparte a cada motor sus ensayos, con tablas y gráficas dinámicas. Quiso poder corregir errores del informe y hacer comparaciones, y dejó al agente decidir si usar la API de Claude.

Los dos informes reales salen de una plantilla fija de Excel de GEW: texto por posición, tablas con la misma forma y páginas «8.N. RESULTADOS MOTOR …» seguidas de «ANEXO 1/ANEXO 2». Los espectros del analizador son mapas de bits dentro del PDF.

## Decisión

1. **Extractor determinista, sin IA.** `electrical_report_parser.py` usa PyMuPDF, lee el texto por posición, descarta texto blanco u oculto, parte el PDF por motor y extrae placa, fechas, condiciones, tablas OFF-LINE/ON-LINE, conclusiones, Anexos 1 y 2 e históricos. Los espectros se guardan como derivados PNG con zoom.
2. **Asignación por clave normalizada** `familia:letra:unidad` contra el inventario; solo coincidencia única, si no queda sin asignar (AGENTS 39).
3. **Resultados visibles al subir.** Se rotulan con informe y páginas de origen. No hay borrador ni aprobación previa.
4. **Candado.** Habilita editar todos los datos. Guardar exige motivo y registra ruta, antes, después, actor y fecha (`electrical_report_edits`). Los datos extraídos se conservan inmutables en `original_data`; «Restaurar datos del informe» los recupera. La insignia «dato corregido» marca lo editado. Control de concurrencia con `row_version` (409).
5. **Original una vez por unidad** (SHA-256, sin dividir); no se admite el mismo archivo dos veces (409); un informe se puede eliminar.
6. **Sin captura manual** de pruebas eléctricas ni de documentación del motor; se retira «Nueva prueba» eléctrica.
7. **Condición:** se muestra la declarada por la contratista. El criterio calculado (ADR-022) sigue bloqueado por D-11.
8. **IA futura:** adaptador `AIProvider` opcional para informes que no sigan la plantilla; requiere resolver D-7 y la regla 17.

## Alternativas

| Alternativa | Por qué no |
|---|---|
| API de Claude (ADR-021) | Costo, clave y aprobación de envío de datos de planta (D-7) aún sin resolver; resultados no deterministas y difíciles de verificar. La plantilla fija permite extracción exacta |
| Mantener borrador y aprobación previa | Contradice la petición del usuario de ver los resultados al subir; la auditoría y la restauración dan la misma garantía sin bloquear la consulta |
| Edición sin registro | Pierde trazabilidad (AGENTS 6 y 12) |
| OCR de los espectros | Son imágenes del analizador; solo se muestran como derivado, sin interpretar |

## Consecuencias

- Verificado con los informes reales: U1 23/23 motores asignados; U2 17/17 (tres «No Test» sin páginas). Los históricos son de mejor esfuerzo; los errores restantes se corrigen con el candado.
- Un informe con otra plantilla no se extrae bien: queda como motivo del adaptador de IA futuro.
- Dependencia nueva: `pymupdf`. Migración `0009_electrical_reports`.
- Un dato mal extraído es visible hasta que alguien lo corrija; se mitiga con el rótulo de origen y páginas y la auditoría.
- Los resultados de informe no pasan por el flujo de revisiones de ADR-015; su equivalente es el registro de ediciones.
