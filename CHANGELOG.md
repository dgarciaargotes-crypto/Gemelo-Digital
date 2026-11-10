# CHANGELOG

## v0.12 — 2026-11-09 — Precisiones del usuario sobre FR-14 (solo documentación)
- **Borrador modificable:** la distribución automática termina en una previsualización editable; el usuario aprueba o no cada sección. Las correcciones conservan el valor transcrito.
- **Condición calculada (ADR-022):** la aplicación calcula la condición por ensayo y la global con reglas basadas en las normas y la documentación. Cambia el principio anterior de no clasificar. Sigue sin porcentajes de salud. **Bloqueada** hasta recibir los umbrales por nivel (D-11).
- **Dos criterios activables:** por normativas y de la contratista, que se muestran lado a lado cuando ambos están activos (CA-39). El de la contratista no depende de la tabla de umbrales.
- **Confirmado por el usuario:** la bomba de circulación C de la Unidad 2 existe; «Precaución» usa azul oscuro; el Hito 3D va primero.
- **Referencias técnicas del usuario** registradas en `docs/NORMAS_TECNICAS.md` §F, sin edición ni cláusulas.
- **Contrato JSON:** gráfica 2 corregida a 1,05 % y colores del tema llevados a la paleta GECELCA.
- **Parámetros eléctricos:** lista cerrada, la del JSON. Descargas parciales salen del catálogo activo cuando se implemente.
- **Guía visual** del usuario en `docs/reference/informe_motor_u1.guia-visual.html`; se toma la composición, no los colores.
- **Unidad 2:** 19 motores, con las bombas de circulación A y B. Total inicial: 42.
- **Marca:** isotipo «G» en blanco guardado en `frontend/public/assets/branding/`.
- **SDD:** `spec.md` v0.12 (CA-35 a CA-39), AGENTS reglas 38, 40 y 43 a 46, ADR-021 actualizado y ADR-022 nuevo.

## v0.11 — 2026-11-09 — Especificación de FR-14 e inventario de la Unidad 2 (solo documentación)
- **FR-14 (nuevo):** informes consolidados de pruebas eléctricas por unidad, interpretados con la API de Claude y distribuidos por motor en ONLINE y OFFLINE. Especificado en `docs/modules/ELECTRICAL_REPORT_IMPORT.md` y ADR-021 (propuesta). **Sin código.**
- **Contrato de salida:** `docs/contracts/informe-pruebas-motor-v1.0.ejemplo-u1.json`, entregado por el usuario.
- **Criterios de aceptación** CA-27 a CA-34 y reglas 35 a 42 de AGENTS.
- **Inventario de la Unidad 2:** 17 motores en `docs/UNIT2_MOTOR_INVENTORY.md` y `data/seeds/unidad_2_motores.csv`. No se cargó en la base. Total inicial: 40 motores (ampliado en la v0.12).
- **ROADMAP:** hitos 5A a 5C; Hito 3D autorizado; orden 3D → 5A → 5B → 5C → Fase 4 propuesto.
- **Termografía:** el usuario confirmó que dispone de HIKMICRO Analyzer; se documenta la vía de importación de su exportación.
- **AGENTS.md:** sección «Por dónde empezar» para cualquier agente de IA.
- **Commit** del Hito 3C con 2B y 2D (`ed15d6b`), autorizado por el usuario.

## v0.10 — 2026-11-09 — Hitos 2B y 2D: navegación por unidad y motor, DATA_MOTOR y carga por arrastre
- **Inicio:** selección de unidad con **U1** y **U2** en grande y la cantidad real de motores.
- **Unidad:** cuadrícula de **tres columnas** con solo el nombre de cada motor; adaptable a móvil; retirados opcionales.
- **Menú del motor:** «Consultar documentación» y «Consultar pruebas realizadas».
- **Documentación técnica:**
  - tabla de datos de placa;
  - ficha técnica DATA_MOTOR con fuente por dato (recuperada del respaldo, migración `0007_attributes`, ADR-020);
  - biblioteca con **arrastrar y soltar** varios archivos y categoría sugerida que el usuario confirma;
  - visor con zoom para imágenes;
  - pestañas **Documento original | Datos en tabla**, con los datos de la ficha y los resultados de pruebas que citan ese documento.
- **Pruebas realizadas:** menú con tres categorías e historial por categoría. El registro de pruebas solo ofrece tipos de esa categoría. Arrastrar y soltar también en las evidencias de cada prueba.
- **API:** DATA_MOTOR recuperado y `GET /documents/{id}/test-usages`.
- **Corrección:** la ficha técnica recarga la lista de documentos al abrir el editor, para que un documento recién cargado pueda citarse como fuente.
- **Documentación SDD:** FR-12, FR-13, CA-21 a CA-26, Hito 2D en el ROADMAP, `docs/modules/NAVEGACION_Y_DOCUMENTACION.md`, ADR-020 y AGENTS 32 a 34.

## v0.9 — 2026-11-08 — Fase 3, Hito 3C: vibraciones y termografía
- **Vibraciones:** tipo `VIBRATION` con velocidad RMS, aceleración, desplazamiento, frecuencia dominante, armónicos, espectros, velocidad de giro, estado operacional, temperatura del punto y sensor. Admite varios puntos y direcciones por ejecución, sin límites genéricos.
- **Espectros desde CSV:** importación desde un CSV citado como evidencia, con origen «extraído de archivo» y cita del documento y de las columnas usadas.
- **Termografía:** tipo `THERMOGRAPHY`. El termograma se lee al cargarlo con un lector propio de solo lectura (EXIF, XMP, IPTC y bloques de fabricante), sin dependencias nuevas.
  - **HIKMICRO M30:** se detectan modelo, serie, firmware y la matriz de 384 × 288, que queda **sin decodificar**. Se proponen la emisividad y la escala de colores, ambas corroboradas en la muestra del usuario.
  - **FLIR:** se detecta su segmento propio.
  - **Revisión:** un borrador de extracción que se acepta o se rechaza con motivo, y puntos T1…Tn como capa sobre la imagen (ADR-019).
  - **Original:** nunca se modifica.
- **Correcciones:** EXIF en UTF-8; normalización de in/s y pC, que no tenían unidad base.
- **Migración** `0006_thermal`; base local migrada con respaldo `gemelo.backup-pre-0006-thermal.db` y catálogo ampliado a 13 tipos.
- **Pruebas:** backend 154/154 (17 nuevas), Vitest 30/30, E2E simuladas 31/31, E2E reales 13/13 y 0 vulnerabilidades. La imagen real se usó solo en validación local; no está en el repositorio.

## v0.8 — 2026-11-08 — Fase 3, Hito 3B: pruebas eléctricas
- **Recuperado del respaldo**, con autorización del usuario:
  - correcciones D1 a D5: un motor retirado ya no se reactiva, un tag no repite alias ajenos, las horas salen en UTC con zona, los alias rechazados salen de la búsqueda y `%` y `_` dejan de funcionar como comodines;
  - gestión documental con PDF.js y límite de 200 MB;
  - suite E2E contra el backend real (D6).

  No se recuperó DATA_MOTOR.
- **Catálogo eléctrico inicial:** 8 tipos OFFLINE y 3 ONLINE con 51 parámetros, sin límites y con validación técnica pendiente (`docs/modules/ELECTRICAL_TESTS.md`).
- **Cálculo de PI y DAR** con fórmula, valores originales y entradas protegidas. El DAR exige los tiempos del procedimiento.
- **Series de puntos** (step voltage, tip-up, espectro MCSA) con gráfica SVG.
- **Evidencias:** carga o cita de originales del mismo motor por versión exacta, verificación de SHA-256 y fuente documental por medición (ADR-018).
- **Interfaz:**
  - pestaña PRUEBA_MOTOR en la ficha del motor;
  - página de la prueba con mediciones, cálculo, series, evidencias, revisión y trazabilidad;
  - catálogo en Configuración.

  Los estados se distinguen sin usar el rojo crítico, y la autorrevisión se muestra como etiqueta.
- **Migración** `0005_documents_evidence`; base local migrada con respaldo `gemelo.backup-pre-0005-evidence.db` y catálogo cargado.
- **Pruebas:** backend 137/137, Vitest 30/30, E2E simuladas 31/31, E2E reales 11/11 y 0 vulnerabilidades de producción.

## v0.7 — 2026-11-08 — Fase 3, Hito 3A: núcleo de PRUEBA_MOTOR
- **Fase 3 anterior deshecha por decisión del usuario (opción B).** La estabilización, DATA_MOTOR y los documentos con PDF.js quedaron respaldados en la rama `respaldo/fase3-expediente` (commit `341a169`). El código volvió a la línea base `24f842c` y la base local a su respaldo previo a `0004`, sin perder datos. Vuelven a estar presentes los defectos D1 a D6 de la auditoría (ver `docs/validation/PHASE_3_VALIDATION.md` §0).
- **Catálogo configurable** de tipos de prueba y parámetros: categoría, modalidad ONLINE/OFFLINE/no aplica, validación técnica, versión de configuración, magnitud, unidad, obligatoriedad y contexto (fase, punto, dirección, tiempo). Una técnica nueva no requiere migraciones (ADR-014).
- **Ejecuciones y mediciones tipadas** con valor y unidad originales, unidad canónica, normalización exacta (ADR-016), procedencia (digitado, transcrito con informe y ubicación), medido frente a calculado y rango solo informativo.
- **Revisión y trazabilidad:** borrador → pendiente → aprobada o rechazada; correcciones con motivo, responsable y valor anterior; anulación sin borrado; revisiones que sustituyen a una prueba aprobada sin modificarla; nombre del revisor obligatorio y autorrevisión marcada (ADR-015).
- **Fechas con zona en UTC** en las tablas nuevas (ADR-017). Un motor retirado solo admite pruebas anteriores a su retiro.
- **API:** 17 rutas nuevas para el catálogo, las unidades, las ejecuciones, las mediciones, la revisión y el historial. Aún sin interfaz gráfica.
- **Migración** `0004_test_core`; base local migrada con respaldo `gemelo.backup-pre-0004-test-core.db`.
- **Pruebas:** `test_prueba_motor_core.py` (33) y una comparación de modelos frente a migraciones. Backend 66/66, frontend 26/26.
- **Documentación:** `docs/modules/PRUEBA_MOTOR.md`, `docs/architecture/TEST_DATA_MODEL.md`, ADR-014 a ADR-017, `docs/validation/PHASE_3_VALIDATION.md`. Reparado `DECISIONS.md` (byte nulo y caracteres de control en ADR-011 a ADR-013).

## v0.6 — 2026-11-02 — Fase 2, Hito 2A: Inventario de motores
- **Interfaz del inventario:** `/inventario` con indicadores calculados desde la base, buscador, pestañas por unidad, filtros combinables (estado, verificación, tag, fabricante, ubicación), ordenamiento, paginación y tabla adaptable con «No registrado» explícito.
- **Ficha del motor:** UUID, tag oficial y clave de importación rotulados por separado; alias con verificación; ciclo de vida con predecesor y sucesor; historial de auditoría; retiro con motivo y confirmación.
- **Alta, edición y reemplazo:** formulario por secciones con campos técnicos opcionales, validación local y del backend, control de versión.
- **Importación CSV/XLSX:** asistente de 3 pasos con previsualización, corrección y exclusión de filas, confirmación transaccional e informe final; plantillas descargables.
- **Vistas de Unidad 1 y Unidad 2** con su inventario real. Buscador global de la barra superior activo.
- **Correcciones del backend:** claves normalizadas sin tildes con la migración `0003_normalize_keys` (ADR-011); error 500 al importar valores numéricos; confirmación que ya no importa parcialmente en silencio (ADR-012); aviso de `estado_verificacion`; año máximo de fabricación dinámico.
- **Pruebas:** nuevas `test_imports.py`, `test_seed_assets.py`, `test_persistence.py`, `inventory.test.tsx` e `inventory.spec.ts`. Las E2E usan siempre la API simulada (ADR-013). Resultado: 32 + 26 + 31 pruebas aprobadas.
- **Documentación:** `docs/development/IMPORT_TEMPLATE.md`, `docs/validation/PHASE_2_VALIDATION.md`; especificaciones de 2B (`DATA_MOTOR.md`) y 2C (`DOCUMENT_MANAGEMENT.md`) como hitos futuros, no implementados.
- La base local se migró a `0003` (respaldo en `data/runtime/gemelo.backup-pre-0003.db`) y se cargó la semilla de U1 (23 motores, idempotente). U2 sigue sin motores.

## v0.5 — 2026-10-30
- Adoptada GECELCA Brand Spec 1.0 como fuente de verdad visual, reemplazando el diseño minimalista anterior.
- Actualizada la paleta con `#002F6D`, `#91D9EA`, grises corporativos y rojo semántico restringido `#C00000`.
- Establecido Urbanist como única fuente de interfaz y Arial para gráficas; eliminado el selector Aptos.
- Definidos temas Automático/Claro/Oscuro, menú lateral 264px, layout móvil, grafismos, logos por variante, componentes y criterios AA.
- Registrada la decisión ADR-005 y añadidos `docs/brand/gecelca-brand-spec-v1.0.json` y tokens CSS.
- Aclarado que solo se adopta la identidad visual del JSON: no se importan los módulos de la aplicación "Medidas de Generación". Se conserva la arquitectura modular React/TypeScript/Vite + FastAPI.

## v0.4 — 2026-10-29
- Incorporado listado preliminar de 23 motores de Unidad 1 y CSV semilla importable; las claves U1-SEED son temporales, no tags oficiales.
- Reflejado que Unidad 2 está pendiente y que el total informado supera 30 motores.
- Añadida la propuesta visual inicial con modo claro/oscuro, tipografías Urbanist/Aptos y logotipos PNG; esta propuesta fue posteriormente reemplazada por GECELCA Brand Spec 1.0 en v0.5.
- Añadidos criterios de aceptación y pruebas de UI, importación idempotente y preservación de documentos.

## v0.3 — 2026-10-29
- Corregido el inventario: son más de 30 motores entre las unidades; se elimina el supuesto de menos de 30 y cualquier límite fijo.
- Especificado stack de prototipo: React/TypeScript/Vite, FastAPI/Pydantic, SQLAlchemy/Alembic, SQLite local/PostgreSQL futuro, PDF.js y Recharts.
- Añadido catálogo técnico con normas de referencia para IR/PI, tan delta, PD online/offline, vibración y termografía.
- Añadido tratamiento específico de JPEG/R-JPEG radiométrico, preservación de originales y restricciones para extraer temperatura por píxel.
- Ampliado modelo de datos con alias, campos extensibles, extracción documental, análisis termográfico y reglas normativas versionadas.
- Actualizados roadmap, riesgos, validación y decisiones ADR.
- Separados proveedores de IA, almacenamiento e identidad para facilitar una futura integración empresarial y Microsoft Graph/SharePoint.

## v0.2 — 2026-10-29
- Actualizado alcance a prototipo académico con intención de uso posterior.
- Añadidos riesgos de acceso TI, disponibilidad documental y requisitos de IA.
- Plan acelerado de seis semanas.

## v0.1
- Estructura inicial de requisitos y documentos SDD.
