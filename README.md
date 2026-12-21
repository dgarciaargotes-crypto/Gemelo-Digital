# Central Termoguajira · Gemelo Digital para Motores de Media Tensión · Historial de Transformadores Auxiliares

**Paquete SDD v0.5 — identidad visual GECELCA Brand Spec 1.0**  
**Fecha de actualización:** 2026-11-09 (especificación v0.12)

## Estado

Base de especificación para el proyecto de grado. El alcance principal está definido como un prototipo web demostrable con intención de uso futuro en GECELCA. La arquitectura corporativa se prepara para una posible migración, pero la puesta en producción requiere aprobación de TI, ciberseguridad y responsables del proceso.

## Contexto confirmado

- Activos: motores de media tensión de las unidades 1 y 2. Inventario inicial de **42 motores**: 23 en la Unidad 1 y 19 en la Unidad 2. Son listados semilla que deben validarse.
- Fuentes documentales dispersas: PDF, Excel, Word, imágenes y posiblemente JPEG radiométricos de termografía.
- Hay algunos informes de ejemplo y registros históricos de intervenciones/órdenes de trabajo.
- La consistencia de los códigos que identifican motores en los informes está pendiente de investigación.
- El plazo declarado es inferior a dos meses; falta registrar la fecha exacta.
- El acceso futuro debe limitarse a personal autorizado desde la red corporativa o VPN.
- No hay permisos confirmados de TI/Microsoft 365 para integración ni alojamiento corporativo.
- El usuario confirma que existe un proveedor/API de IA autorizado y condiciones aprobadas; el proveedor, producto, alcance de datos y condiciones técnicas deben registrarse antes de procesar documentos reales.
- Debe utilizarse PDF.js para la visualización web de PDF.
- Unidad 1: 23 posiciones, cargadas como semilla. Unidad 2: 19 posiciones (2026-11-09), semilla cargada el 2026-11-16.
- Los informes de pruebas eléctricas llegan consolidados por unidad. FR-14 (implementado el 2026-11-16) los importa con un extractor determinista, sin IA, y los distribuye por motor, con edición auditada mediante candado; requiere `pymupdf` (se instala con `requirements.txt`). El cálculo de la condición por normas sigue bloqueado.
- Cámara termográfica HIKMICRO M30; se dispone de HIKMICRO Analyzer.
- Identidad visual vigente: GECELCA Brand Spec 1.0, con Urbanist, paleta corporativa completa, grafismos, logos variantes, menú lateral azul oscuro y temas Automático/Claro/Oscuro.
- El color previamente incompleto `#002F6` queda confirmado como `#002F6D`; `#C00000` se limita a pérdidas, Tmax y valores críticos.
- Los logotipos corporativos PNG serán aportados por el usuario y se ubicarán en `frontend/public/assets/branding/`.

## Estado de implementación

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Base técnica, marca y temas | Hecha |
| 2 | Inventario, DATA_MOTOR, documentos con PDF.js, navegación por unidad y motor, carga por arrastre | Hecha (2A a 2D) |
| 3 | PRUEBA_MOTOR: núcleo, eléctricas, vibraciones y termografía | 3A a 3C hechos; 3D autorizado, sin empezar |
| 4 | Tendencias y reglas | Pendiente |
| 5 | IA acotada y FR-14 (informes consolidados) | FR-14 implementado (extractor determinista); IA pendiente |
| 6 | Validación y sustentación | Pendiente |

El detalle está en `docs/ROADMAP.md`. Un agente de IA que retome el proyecto empieza por `AGENTS.md`, sección «Por dónde empezar».

## Documentos de autoridad

1. `AGENTS.md`: normas de trabajo que debe seguir cualquier agente de IA.
2. `spec.md`: alcance, prioridades y criterios de aceptación.
3. `docs/PROJECT_BLUEPRINT.md`: idea completa estructurada para presentación y aprobación.
4. `docs/NORMAS_TECNICAS.md`: normas propuestas, ámbito y cautelas de aplicación.
5. `docs/THERMOGRAPHY_RJPEG.md`: conservación e interpretación de JPEG/R-JPEG.
6. `docs/UNIT1_MOTOR_INVENTORY.md`, `docs/UNIT2_MOTOR_INVENTORY.md` y `data/seeds/`: inventarios semilla de 23 y 19 motores.
7. `docs/UI_DESIGN_SYSTEM.md`: diseño visual, marca, temas y tipografía.
6. `docs/ARCHITECTURE.md`: stack y arquitectura recomendados.
9. `docs/DATA_MODEL.md`: entidades y procedencia de datos.
10. `docs/SECURITY.md`: acceso, privacidad y seguridad de IA.
11. `docs/RISK_REGISTER.md`: riesgos y controles.
12. `docs/ROADMAP.md`: plan acelerado de seis semanas.
13. `docs/validation/VALIDATION_PLAN.md`: plan de pruebas.
14. `docs/decisions/`: decisiones arquitectónicas (ADR).
15. `docs/modules/`: especificación por módulo. `ELECTRICAL_REPORT_IMPORT.md` describe FR-14.
16. `docs/contracts/`: contratos de datos, como el JSON de referencia de los informes eléctricos.
17. `docs/reference/`: material de referencia del usuario, como la guía visual HTML de los informes.

## Ejecución y pruebas locales

**Asistente técnico con IA (gratuito, OpenRouter):** cree una clave en openrouter.ai (Settings → Keys), escriba `OPENROUTER_API_KEY=…` en `.env` (raíz) y reinicie el backend; se habilita en la sección de pruebas de un motor. Ver `docs/modules/AI_ASSISTANT.md`.

Backend (carpeta `backend`):

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.database.seed --all     # unidades, motores U1 y U2, catálogo de pruebas y atributos (U2 sola: --assets-u2)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
.\.venv\Scripts\python.exe -m pytest
```

Frontend (carpeta `frontend`):

```powershell
npm ci
npm run dev              # http://localhost:5173 (copia antes los recursos de PDF.js)
npm test                 # Vitest
npm run test:e2e         # Playwright con API simulada
npm run test:e2e:real    # Playwright contra el backend real, con base y almacenamiento temporales
```

`python -m app.database.seed --attributes` carga solo los 19 atributos de DATA_MOTOR, sin valores. `python -m app.database.seed --test-catalog` carga solo el catálogo de PRUEBA_MOTOR. La carga es idempotente y deja el catálogo con validación técnica pendiente.

## Enfoque de desarrollo SDD

1. Leer `AGENTS.md`, `spec.md` y los documentos pertinentes antes de codificar.
2. Implementar solo un hito por vez.
3. Antes de cambiar código, describir requisitos, archivos afectados, plan y pruebas.
4. Validar cada requisito con los criterios de aceptación. No considerar terminado un hito solo porque compila.
5. Cuando cambie una decisión, actualizar el requisito, ADR y changelog.
6. No inventar datos de motores, valores, límites normativos, páginas de fuentes ni resultados.

## Instrucción inicial para OpenCode

> Lee `AGENTS.md`, `spec.md` y toda la documentación de `docs/`. Usa `docs/PROJECT_BLUEPRINT.md` como contexto funcional y `docs/NORMAS_TECNICAS.md` como catálogo de referencias que requieren validación de aplicabilidad por el responsable técnico. No programes todavía. Propón un plan de implementación por hitos y verifica si el entorno cumple los requisitos. El inventario supera 30 motores; no fijes un límite artificial. Usa el inventario preliminar de 23 posiciones de U1 como semilla, no como catálogo verificado; no conviertas claves temporales en tags oficiales. Aplica estrictamente `docs/UI_DESIGN_SYSTEM.md` y `docs/brand/gecelca-brand-spec-v1.0.json`: Urbanist en interfaz, Arial en gráficas, tema Automático/Claro/Oscuro, paleta completa con `#002F6D`, menú lateral de 264px y grafismos oficiales solo si se aportan sus recursos originales. No importes los módulos funcionales de "Medidas de Generación". Mantén la arquitectura modular existente; el formato HTML autocontenido citado en el JSON no sustituye el stack React/FastAPI. Conserva archivos originales, incluidos JPEG/R-JPEG radiométricos; no recomprimas ni elimines sus metadatos. Implementa PDF.js para PDF. Mantén proveedores de IA, almacenamiento e identidad detrás de interfaces para permitir futura integración con API empresarial y Microsoft Graph/SharePoint. Nunca des por aprobados límites técnicos sin norma, alcance y aprobación trazables.

## Criterio de éxito académico

La demostración debe recorrer, de extremo a extremo, al menos un motor desde su ficha, documento original y prueba asociada hasta mediciones verificadas, tendencia y análisis con evidencia. Se documentarán las limitaciones de la muestra y la diferencia entre un prototipo académico y un despliegue de producción corporativo.
