# CHANGELOG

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
