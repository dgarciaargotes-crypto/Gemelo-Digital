# Roadmap SDD — ejecución acelerada de seis semanas (v0.5)

La fecha exacta de entrega sigue pendiente, pero el plazo declarado es inferior a dos meses. Se reserva un plan base de seis semanas; ajustar al calendario del tutor. La memoria y los resultados académicos se documentan en paralelo al software.

## Estado real (2026-11-16)

- [x] **FR-14 determinista (Hito 5A-bis), 2026-11-16:** carga del informe consolidado por unidad (botón en la página U1/U2), extractor determinista PyMuPDF sin IA, asignación por motor (U1 23/23, U2 17/17 en los informes reales), vistas OFF-LINE/ON-LINE con gráficas dinámicas, espectros con zoom y edición con candado auditada y reversible. Migración `0009_electrical_reports`; ADR-023. Reemplaza la aprobación previa; sin captura manual.
- [x] **Rectificación de FR-14 y carpeta de documentación, 2026-11-16:** extractor `plantilla-gew/2` corregido con auditoría sobre los tres informes reales; contradicciones del PDF señaladas (ADR-024); nombre automático y editable del informe; eliminar y volver a leer informes; resultados por fecha de prueba (migración `0010_report_name_test_date`). Documentación del motor como carpeta de Windows (sin datos digitados, visor con pestañas, cambiar nombre, Papelera, 1 GB por archivo) y visor de PDF tipo OneDrive.
- [x] **Semilla de la Unidad 2 cargada** (19 motores, `--assets-u2`), 2026-11-16.
- [x] **Hoja de vida de los transformadores auxiliares, 2026-12-20** (ADR-027, `docs/modules/TRANSFORMER_HISTORY.md`): importación transcrita de los libros de U1 y U2, historial por año y por hoja con gráficas, tablas y comentarios, y captura manual paso a paso sin diagnóstico. Pendiente de aprobación del usuario.
- [x] **Modelo 3D del motor con parámetros simulados, 2026-12-20** (ADR-026, `docs/modules/MOTOR_3D_MODEL.md`): visor three.js de los pulverizadores de carbón de U1 desde su plano, vista en corte, RPM y panel SIMULADO con gráficas. Faltan los planos de los demás motores.

- [x] **Fase 1 — Base técnica:** API, unidades, navegación, marca y temas.
- [x] **Fase 2, Hito 2A — Inventario (FR-01):** aprobado por el usuario el 2026-11-03.
- [x] **Fase 2, Hito 2B — DATA_MOTOR (FR-02):** recuperado de la rama `respaldo/fase3-expediente` el 2026-11-09 e integrado en la documentación técnica (migración `0007_attributes`).
- [x] **Fase 2, Hito 2C — Documentos y PDF.js (FR-03):** recuperado del respaldo e incorporado en el Hito 3B (2026-11-08).
- [x] **Fase 2, Hito 2D — Navegación por unidad y motor, documentación técnica y carga por arrastre (FR-12, FR-13):** hito nuevo, añadido por los requisitos del usuario del 2026-11-09 e implementado ese día.
- [~] **Fase 3 — PRUEBA_MOTOR (FR-04):**
  - [x] Hito 3A — Núcleo: catálogo, parámetros, ejecuciones, mediciones, unidades, estados, correcciones y revisiones (API).
  - [x] Hito 3B — Pruebas eléctricas ONLINE/OFFLINE, cálculos PI/DAR, series, evidencias e interfaz.
  - [x] Hito 3C — Vibraciones, espectros desde CSV y termografía. La HIKMICRO M30 se detecta, pero sus temperaturas no se decodifican.
  - [ ] Hito 3D — Historial técnico, evaluaciones y referencias normativas. **Autorizado por el usuario el 2026-11-09; sin empezar.**
- [x] **Defectos D1 a D6 de la auditoría del 2026-11-03:** corregidos otra vez en el Hito 3B, recuperados del respaldo con pruebas de regresión.
- [ ] **Fase 4 — Tendencias y reglas (FR-06, FR-07).**
- [~] **Fase 5 — IA acotada (FR-08, FR-09, FR-14).**
  - [x] Hito 5A-bis — FR-14 determinista (2026-11-16), que sustituye al 5A original (lote, adaptador simulado, previsualización con aprobación).
  - [x] Hito 5B — **Asistente técnico con IA** (2026-12-08, ADR-025): `AIProvider` (OpenRouter gratuito por defecto; Mistral, Claude y Ollama como alternativas), base de conocimiento con todas las pruebas y normas (contexto enfocado en planes gratuitos), ventana emergente que se habilita desde Configuración (desde el 2026-12-27; antes, desde la sección de pruebas). Falta la clave gratuita de OpenRouter y registrar D-7. La lectura con IA de informes fuera de plantilla queda como extensión futura del mismo adaptador.
  - [ ] Hito 5C — Consulta ONLINE y OFFLINE con la composición de la guía visual; catálogo ajustado a los parámetros del contrato; reglas de condición y condición global calculada (ADR-022). **El cálculo está bloqueado hasta recibir la tabla de criterios (D-11).**
  - [ ] Resto de FR-08 y FR-09 (otros documentos y análisis con evidencia).
- [ ] **Fase 6 — Validación, manuales y sustentación.**

**Pendientes transversales (2026-11-09):**
- Recibir los umbrales por nivel de cada parámetro eléctrico, con norma, edición y cláusula.
- Usar en la interfaz el isotipo «G» recibido y recibir los demás logotipos.
- Termografía: flujo para importar la exportación de HIKMICRO Analyzer como evidencia y contrastarla con la cámara.
- Registrar las condiciones de uso de la API de Claude antes de procesar informes reales.

Convención: [x] hecho, [ ] pendiente, [~] en curso, [!] bloqueado o con defectos conocidos. El plan por semanas se conserva abajo como referencia de contenido.

**Cambio de fases del 2026-11-09:**
- Se añadió el Hito 2D a la Fase 2, porque el recorrido de navegación y el repositorio documental son la base de consulta sobre la que se apoyan PRUEBA_MOTOR y las fases siguientes.
- La extracción automática de tablas técnicas desde los documentos queda en la Fase 5 (FR-08) y producirá borradores sobre el modelo de DATA_MOTOR.
- Los números de migración siguen el orden de ejecución, no el de los hitos: 2B es `0007_attributes`.

**Cambio de fases del 2026-11-09 (FR-14):**
- El usuario pidió la importación de informes consolidados de pruebas eléctricas con la API de Claude. La Fase 3 excluye la IA y la extracción por API, así que el requisito se ubica en la Fase 5, dividido en los hitos 5A a 5C.
- **Orden:** 3D primero, confirmado por el usuario el 2026-11-09. Después, propuesto: 5A → 5B → 5C → Fase 4. Las tendencias de la Fase 4 se benefician de los datos que aporte la importación. Este orden adelanta la Fase 5 respecto al plan por semanas de abajo.
- El Hito 3D debe modelar las evaluaciones de forma que queden separadas la condición **calculada por regla**, la **declarada por un informe** y la evaluación **del ingeniero**. Su catálogo de referencias normativas es la base de las reglas de ADR-022, e incluye las referencias que entregó el usuario.

## Semana 1 — Cerrar alcance, fuente de datos y stack
- Confirmar fecha de entrega, stack, entorno local y criterios del tutor.
- Identificar proveedor/producto de IA y registrar las condiciones de autorización aplicables.
- Importar como semilla los 23 motores preliminares de U1; solicitar y conciliar la lista U2. No certificar IDs/tensión/placas sin evidencia.
- Conseguir documentos autorizados/anónimos; verificar si una termografía disponible es R-JPEG.
- Recibir y verificar los logos PNG y los grafismos corporativos oficiales; comprobar la carga de Urbanist y el tema Automático/Claro/Oscuro.
- Levantar alias/códigos del motor y lista de pruebas/parámetros reales.
- Revisar con el responsable técnico la matriz normativa propuesta.
- Crear estructura de proyecto, API y frontend, pruebas y configuración local.

**Salida:** decisión técnica aceptada y entorno ejecutable reproduciblemente.

## Semana 2 — DATA_MOTOR y documentos
- Unidades 1/2, importar 23 posiciones preliminares U1, completar listado U2 cuando esté disponible, búsqueda, ficha y alta/edición individual.
- Implementar GECELCA Brand Spec 1.0: tokens, Urbanist, tema Automático/Claro/Oscuro, sidebar 264px, menú responsive y recursos de marca cuando sean entregados.
- Importación por plantilla XLSX/CSV sin límite artificial de activos.
- Alias y detección de duplicados.
- Upload privado, hash, metadatos, previsualización de PDFs mediante PDF.js, descarga controlada.
- Prueba de conservación de archivo original y permisos.

**Salida:** se puede crear, buscar y revisar el historial documental de un motor.

## Semana 3 — PRUEBA_MOTOR e intervenciones
- Catálogo inicial de pruebas confirmado.
- Registro de ejecución, múltiples mediciones y unidades originales.
- Aprobación/rechazo, trazabilidad al documento/página/hoja.
- Historial de pruebas, fallas e intervenciones.
- Primer flujo de JPEG/R-JPEG con metadata y estado de decodificación.

**Salida:** una prueba queda asociada a motor y fuente sin perder procedencia.

## Semana 4 — Tendencias, estadística y reglas versionadas
- Gráficas temporales para parámetros que tengan datos comparables.
- Cambios absolutos/relativos y pendiente cuando se cumplan criterios mínimos.
- Estado de vigencia y completitud de datos.
- Motor de reglas deterministas con fuente, edición, alcance y aprobador.
- Contrastar cálculos manualmente con casos conocidos.

**Salida:** tendencias defendibles sin depender de IA generativa.

## Semana 5 — IA/document parsing acotado
- Seleccionar uno o dos tipos de documento representativos.
- Implementar extractores deterministas para campos estructurados; OCR si hace falta.
- Conectar el proveedor aprobado por el backend mediante `AIProvider`.
- Mostrar extracción propuesta frente al original y permitir corrección/aprobación.
- Medir exactitud campo a campo sobre un conjunto manualmente etiquetado; reportar la muestra y límites.
- RAG acotado sobre datos validados/documentación permitida, con referencias reales.

**Salida:** demo de IA trazable; si API real se bloquea, usar adaptador simulado y dataset sintético, dejando la limitación explícita.

## Semana 6 — Validación, manuales y sustentación
- Ejecutar pruebas funcionales, integridad de archivos, accesos y casos ambiguos.
- Validar cálculo de tendencias y normas/criterios con personal técnico si está disponible.
- Evaluar usabilidad mediante tareas y usuarios disponibles; no reportar usuarios simulados como reales.
- Entregar instrucciones, manual de usuario, manual técnico, limitaciones, riesgos y trabajo futuro.
- Preparar memoria académica, resultados y capturas de la demo.

**Salida:** prototipo reproducible, criterio de aceptación por requisito y registro transparente de límites.

## Prioridad si el plazo real es menor
1. Inventario/ficha/documentos + historial.
2. Registro estructurado de pruebas.
3. Tendencias deterministas y fuente.
4. Extracción de IA de un único formato bien representado.
5. Vista de R-JPEG solo si hay un archivo representativo y SDK compatible.

No recortar: preservación de original, ID correcto, estados de validación, trazabilidad ni verificaciones de cálculo. Diferir: SharePoint live, SSO corporativo, integración CMMS, ML de fallas y decodificación universal de termografía.
