# ADR-018 — Evidencias sobre la biblioteca documental, series de puntos y cálculos PI/DAR

- **Estado:** Aceptada por el usuario («autorizo todo», 2026-11-08)
- **Fecha:** 2026-11-08
- **Relacionada con:** Fase 3, Hito 3B; FR-03, FR-04; CA-04, CA-05

## Contexto

Las pruebas necesitan conservar informes, datos y gráficas originales, registrar tablas de varios puntos y calcular índices definidos (PI y DAR) sin perder los valores originales. La gestión documental y las correcciones D1 a D6 se habían deshecho junto con la Fase 3 anterior. El usuario autorizó recuperarlas de la rama `respaldo/fase3-expediente`, donde ya estaban probadas.

## Decisión

1. **Recuperación:**
   - Se recuperaron del respaldo el almacenamiento privado, la validación por contenido, el límite de 200 MB, los documentos con versiones inmutables, el visor PDF.js y la suite E2E real.
   - También se recuperaron las correcciones D1 a D5.
   - No se recuperó DATA_MOTOR (atributos).
   - La migración documental se reescribió como `0005_documents_evidence`, sin el enlace con atributos.
2. **Evidencias** (`test_evidence`): enlazan una prueba con una **versión exacta** de un documento del mismo motor. Cargar un archivo desde la prueba lo guarda en la biblioteca del motor, sin copias. Solo se agregan o retiran en borrador, y retirar una evidencia la anula sin borrarla.
3. **Integridad:** `GET /test-executions/{id}/evidence/verify` recalcula el SHA-256 de cada original citado.
4. **Fuente de una medición:** `source_document_version_id` fija la versión del documento del que se tomó el dato.
5. **Series** (`test_series`, `test_series_points`):
   - Un parámetro con `series_x_quantity` se registra solo como serie, y los demás nunca como serie.
   - Las unidades de ambos ejes se validan.
   - Una serie se corrige anulándola y registrando otra.
6. **Cálculos:**
   - PI = IR(600 s)/IR(60 s) y DAR = IR(t2)/IR(t1); DAR exige t1 y t2 explícitos.
   - El resultado es `origin = calculated`, con fórmula y valores originales, y sus entradas enlazadas.
   - Las entradas de un cálculo vigente no se corrigen ni se anulan.
7. **Revisiones:** una revisión copia también las evidencias activas, que siguen apuntando a la misma versión, y las series activas con sus puntos.
8. **Visualización:** gráfica SVG nativa por serie, sin dependencias nuevas y con Arial en los ejes, sin tendencias entre pruebas.

## Consecuencias

- Única dependencia nueva del frontend: `pdfjs-dist` 6.5.438, recuperada.
- Una evidencia mantiene su significado aunque el documento reciba versiones nuevas.
- El catálogo eléctrico (`test_catalog_seed.py`) queda pendiente de validación técnica.
- Los números ADR-016 y ADR-017 del respaldo (fechas UTC y E2E real) no se restauraron como archivos. Su contenido queda cubierto por ADR-017 vigente y por `docs/validation/PHASE_3_VALIDATION.md`.
