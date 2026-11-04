# Arquitectura implementada — Gemelo Digital

**Estado:** Fase 1 cerrada; Fase 2A (inventario) en implementación.
**Última actualización:** 2026-11-02.
**Fuente de verdad del esquema:** `docs/architecture/DATA_MODEL.md`.
**Decisiones:** `docs/architecture/DECISIONS.md` y `docs/decisions/`.

## 1. Decisión arquitectónica

Se mantiene un **monolito modular**: un frontend React y una API FastAPI en el mismo repositorio, con persistencia relacional y límites de módulo claros. No se introducen microservicios, colas ni infraestructura adicional para el prototipo.

```mermaid
flowchart LR
    U[Usuario] --> FE[React + TypeScript + Vite]
    FE -->|JSON / multipart| API[FastAPI /api/v1]
    API --> SVC[Servicios de dominio]
    SVC --> DB[(SQLite local)]
    SVC --> AUD[Auditoría]
    SVC --> IMP[Importación CSV/XLSX]
    IMP --> DB
```

## 2. Stack real

| Capa | Tecnología | Versión fijada |
|---|---|---|
| Frontend | React + TypeScript + Vite | `frontend/package.json` |
| Pruebas frontend | Vitest + Testing Library + Playwright | `frontend/package.json` |
| Backend | Python + FastAPI | 3.14 / FastAPI 0.162.0 |
| Validación | Pydantic + pydantic-settings | 2.14.2 / 2.16.2 |
| Persistencia | SQLAlchemy + Alembic | 2.1.6 / 1.20.1 |
| Base local | SQLite | `data/runtime/gemelo.db` |
| Importación | csv estándar + openpyxl + python-multipart | openpyxl 3.1.5 |
| Pruebas backend | pytest | 9.2.0 |

La base corporativa futura prevista es PostgreSQL, pero no está implementada ni aprovisionada.

## 3. Estructura del repositorio

```text
project/
├── backend/
│   ├── alembic/versions/
│   │   ├── 0001_units.py
│   │   └── 0002_assets.py
│   ├── app/
│   │   ├── api/v1/routes/        # health, units, assets, asset_imports
│   │   ├── core/                 # config, errores, seguridad demo, texto
│   │   ├── database/             # engine, sesión, semillas
│   │   ├── models/               # Unit, Asset, alias, reemplazo, auditoría, importación
│   │   ├── schemas/              # contratos Pydantic
│   │   ├── services/             # reglas de dominio y transacciones
│   │   └── main.py
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── components/           # UI reutilizable y marca
│   │   ├── features/             # hooks/contextos por dominio
│   │   ├── layouts/              # AppShell, Sidebar, Topbar
│   │   ├── pages/                # Inicio, Unidades, Inventario, Documentación
│   │   ├── services/api.ts       # cliente HTTP
│   │   ├── styles/               # tokens y estilos globales
│   │   └── types/api.ts
│   └── tests/                    # unit y e2e
├── data/
│   ├── runtime/gemelo.db
│   └── seeds/unidad_1_motores.csv
└── docs/
```

## 4. Límites de módulo

### Implementado en Fase 1
- Catálogo `Unit` con U1 y U2.
- Salud de API/base y estado del sistema.
- Navegación, temas, preferencias y documentación.
- Pruebas y validación base.

### Implementado en Fase 2A (backend)
- `Asset`: motor con UUID interno, unidad, identidad, datos base, estado y retiro lógico.
- `AssetAlias`: alias históricos separados del tag y de la clave de importación.
- `AssetReplacement`: relación predecesor → sucesor sin transferir historial.
- `AuditEvent`: eventos de operaciones importantes.
- `ImportBatch` / `ImportRow`: previsualización, errores, duplicados, selección y confirmación transaccional.
- Semilla explícita e idempotente de los 23 motores preliminares de U1.
- Búsqueda, filtros combinables, ordenamiento y paginación reales.
- Endpoints de inventario, alias, retiro, reemplazo, auditoría y plantillas.

### Fase 2A (frontend) — en implementación
- Listado, filtros, ficha, alta/edición e importación en la interfaz.
- Hasta que la interfaz esté terminada, `InventoryPage` no debe describirse como funcional.

### Fuera de 2A
- **2B — DATA_MOTOR:** ficha técnica ampliada, documentos y atributos extensibles.
- **2C — PRUEBA_MOTOR:** ejecuciones, mediciones, tendencias y análisis.
- IA/OCR, PDF.js, SharePoint/Graph, autenticación corporativa y datos de U2.

## 5. Flujo de una operación de escritura

1. El frontend envía JSON o multipart a `/api/v1`.
2. FastAPI valida el contrato con Pydantic.
3. El servicio de dominio aplica reglas de identidad, duplicados, versión y ciclo de vida.
4. La operación y su evento de auditoría se confirman en una sola transacción.
5. La API devuelve el recurso y el frontend refresca la vista.

Los errores usan un sobre estable:

```json
{
  "error": {
    "code": "duplicate_plant_tag",
    "message": "Ya existe un motor no retirado con ese tag oficial de planta.",
    "details": []
  }
}
```

## 6. Identidad y autorización

- Cada activo recibe un UUID interno permanente; no se reutiliza.
- El tag oficial de planta es opcional y único solo entre activos no retirados.
- `import_key` es una referencia de importación; la semilla U1 usa `U1-SEED-###` únicamente aquí.
- Los alias son registros separados, con estado `pending`, `verified` o `rejected`.
- No existe borrado físico de activos.
- Las escrituras reciben un `Actor` por dependencia. Hoy es `demo-local`, no autenticado. La interfaz permite sustituirlo por identidad corporativa sin reescribir servicios.

## 7. Persistencia y migraciones

- Alembic resuelve la URL de SQLite desde `app.core.config`; `alembic.ini` no contiene una URL fija.
- `0001_units` crea el catálogo de unidades.
- `0002_assets` crea el inventario y las tablas de identidad, auditoría e importación.
- Las pruebas crean el esquema con `Base.metadata.create_all`; la aplicación real usa `alembic upgrade head`.
- La semilla de inventario no se ejecuta al arrancar. Comando explícito: `python -m app.database.seed --assets-u1`.

## 8. Seguridad y datos

- No se exponen rutas del sistema de archivos en respuestas ni en el frontend.
- La importación no guarda el archivo original en disco: conserva nombre saneado, tamaño, tipo y SHA-256 en la base.
- Límites configurables: 10 MB y 5000 filas por archivo.
- CORS restringido a los orígenes locales conocidos y métodos `GET`, `POST`, `PATCH`, `OPTIONS`.
- No se implementa autenticación en 2A; el diseño queda preparado para roles futuros.
- Ver `docs/SECURITY.md`.

## 9. UI y marca

- Se aplica GECELCA Brand Spec 1.0 según `docs/UI_DESIGN_SYSTEM.md`.
- Urbanist en interfaz; Arial solo en gráficas.
- Sidebar de 264 px, temas Automático/Claro/Oscuro, foco visible, objetivos táctiles de 44 px y WCAG AA.
- `#C00000` se reserva para pérdidas, Tmax y valores críticos.
- Los logos y grafismos oficiales no existen todavía en el repositorio; se usa un placeholder neutro.

## 10. Documentos relacionados

- `docs/modules/ASSET_MANAGEMENT.md`
- `docs/modules/DATA_MOTOR.md`
- `docs/modules/DOCUMENT_MANAGEMENT.md`
- `docs/architecture/DATA_MODEL.md`
- `docs/architecture/DECISIONS.md`
- `docs/development/DEVELOPMENT.md`
- `docs/development/IMPORT_TEMPLATE.md`
- `docs/validation/PHASE_1_VALIDATION.md`
- `docs/validation/PHASE_2_VALIDATION.md`
- `docs/SECURITY.md`
- `docs/RISK_REGISTER.md`
