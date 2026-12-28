# Arquitectura técnica propuesta — v0.5

## 1. Decisión de diseño
Para el plazo académico y un equipo de desarrollo limitado, se propone un **monolito modular**: un frontend y una API backend, con base de datos relacional y almacenamiento de archivos desacoplado mediante interfaces. No se recomiendan microservicios ni servicios de infraestructura adicional para el MVP.

## 2. Stack recomendado

| Capa | Tecnología propuesta | Razón |
|---|---|---|
| Frontend | React + TypeScript + Vite | Aplicación web modular, componentes reutilizables y desarrollo local sencillo. |
| UI | CSS variables + Tailwind/componentes accesibles de bajo peso | Implementación de GECELCA Brand Spec 1.0: tokens completos, Urbanist en interfaz, Arial en gráficas, temas Automático/Claro/Oscuro, sidebar corporativo y recursos de marca. Ver `UI_DESIGN_SYSTEM.md`. |
| PDF | PDF.js, integrable directamente o mediante `react-pdf` compatible | Renderizado por páginas, zoom, búsqueda de texto y rotación sin reemplazar el original. |
| Gráficas | Recharts (o alternativa ligera) | Series temporales y comparación de resultados. |
| Backend | Python + FastAPI | API REST, integración con procesadores documentales y librerías de análisis. |
| Esquemas | Pydantic | Validación de solicitudes, resultados extraídos y respuestas de IA. |
| ORM/migraciones | SQLAlchemy + Alembic | Modelo relacional mantenible y cambios versionados. |
| Base de datos demo | SQLite | Reduce carga de instalación en un portátil con recursos limitados; solo para prototipo local de un usuario/uso controlado. |
| Base de datos futura | PostgreSQL | Opción recomendada para piloto corporativo multiusuario, con backups/administración aprobados por TI. |
| PDFs | PyMuPDF; PDF.js en navegador | Extraer texto con referencia de página y visualizar el documento original. |
| Excel | openpyxl | Leer hojas/celdas y conservar la trazabilidad de dónde proviene el valor. |
| Word | python-docx | Leer párrafos y tablas de DOCX; las imágenes se procesan por ruta adicional. |
| Imágenes | Pillow para previews; ExifTool para metadatos | Previsualización separada y lectura de EXIF/XMP/segmentos compatibles. Nunca reescribir el original. |
| OCR | Tesseract local o proveedor de documentos aprobado, como módulo opcional | Solo cuando no exista texto extraíble suficiente. Elegir según calidad/seguridad real. |
| IA | `AIProvider` implementado en backend | Permite empezar con una API de prototipado y sustituirla por otra autorizada sin cambiar el dominio. |
| Archivos | `StorageProvider`: disco privado local en demo | Facilita prueba local y una futura implementación de Microsoft Graph/SharePoint. |
| Pruebas | pytest; Vitest/Testing Library; Playwright para flujo crítico si el plazo lo permite | Cálculos y API en backend, componentes y experiencia de usuario en frontend, flujo de punta a punta. |

Las versiones concretas se fijarán en archivos de dependencias después de comprobar compatibilidad en el entorno. No usar `latest` sin fijar versiones y no añadir dependencias sin razón.

## 3. Vista lógica

```mermaid
flowchart TD
    U[Usuario autorizado] --> FE[React + TypeScript]
    FE --> API[FastAPI REST]
    API --> AUTH[Autorización / roles]
    API --> DB[(SQLite demo / PostgreSQL futuro)]
    API --> FS[StorageProvider]
    FS --> LOCAL[Carpeta privada demo]
    FS -. futura integración .-> SP[Microsoft Graph / SharePoint]
    API --> PARSE[Procesadores PDF / Excel / Word / imágenes]
    PARSE --> OCR[OCR opcional]
    PARSE --> THERM[Adaptadores termográficos]
    API --> LLM[AIProvider / RAG]
    LLM -. configuración futura .-> API2[API empresarial autorizada]
    API --> RULES[Motor de reglas versionadas]
    RULES --> DB
```

### Rutas de la interfaz (2026-11-09, ADR-020)

| Ruta | Pantalla |
|---|---|
| `/` | Inicio: «Motores de media tensión» y «Transformadores auxiliares» en grande |
| `/motores` | Selección de unidad (U1 y U2 en grande), como la lista de transformadores |
| `/unidades/{u1\|u2}` | Motores de la unidad en cuadrícula de tres columnas |
| `/motores/{id}` | Menú del motor: documentación o pruebas |
| `/motores/{id}/documentacion[/{documento}]` | Datos de placa, ficha técnica, biblioteca con arrastrar y soltar, visor y datos en tabla |
| `/motores/{id}/pruebas[/{categoría}]` | Categorías de pruebas e historial por categoría |
| `/inventario…` | Administración del inventario, importación y detalle de pruebas |
| `/configuracion/{pruebas\|atributos}` | Catálogos configurables |

## 4. Módulos de backend
- `assets`: unidades, motor, alias, campos extensibles, estado y reemplazos.
- `documents`: metadatos, upload, hashing, permisos, versiones, storage adapter y procedencia.
- `document_processing`: enrutador por extensión/MIME, parsers, OCR opcional y cola/estado simple de procesamiento.
- `tests`: catálogo de pruebas, ejecuciones, resultados, adjuntos y aprobación.
- `analytics`: series temporales, comparabilidad, estadísticas descriptivas y detección de anomalías básica.
- `technical_rules`: normas, criterios versionados, aprobación y registro de evaluación.
- `interventions`: fallas, acciones de mantenimiento e historial.
- `ai`: RAG, prompts controlados, `AIProvider`, salidas JSON estructuradas, evaluación y citas.
- `auth_audit`: roles, permisos y eventos de auditoría.

## 5. Arquitectura de archivos

El archivo binario no debe guardarse en una tabla SQL ni servirse como archivo público. La base de datos guarda metadatos y un identificador de almacenamiento. En demo, las rutas residen fuera del directorio estático del frontend y solo se sirven después de comprobar permisos.

Para migrar a SharePoint, el backend usará un adaptador `StorageProvider` y guardará el identificador del `driveItem`/documento, no dependerá de rutas locales en las entidades de negocio. Las URL de preview/descarga deben generarse o recuperarse bajo permisos de Microsoft Graph y no quedar expuestas en el frontend como URLs permanentes públicas.

## 6. API de IA e integración empresarial

- Toda llamada de IA sale desde backend.
- El proveedor se elige mediante variables de entorno/configuración segura; no se codifica nombre de modelo o clave en componentes frontend.
- Contrato conceptual: `classify_document`, `extract_measurements`, `answer_with_evidence`.
- Las salidas deben cumplir un esquema Pydantic y mantener referencia de origen.
- Para documentos tabulares simples, priorizar parser determinista. La IA ayuda a identificar formato, interpretar etiquetas ambiguas o explicar evidencia; no debe ser la única forma de leer datos.
- La migración futura puede combinar un proveedor empresarial de IA y Microsoft Graph/SharePoint, pero son adaptadores separados: cambiar la API de IA no proporciona automáticamente el acceso documental.
- La identidad puede pasar de demo a Entra ID/OIDC solo cuando TI defina registro de app, permisos, tenant, roles y políticas.

## 7. RAG y evidencia

1. Extraer texto/tablas manteniendo páginas/hojas/celdas.
2. Indexar solo información autorizada; particionar por documento, motor, fecha, categoría y permisos.
3. Recuperar primero datos medidos aprobados y fuente técnica pertinente.
4. Enviar al modelo solo los fragmentos necesarios.
5. Exigir respuesta estructurada: observaciones, datos utilizados, norma y edición si está aprobada, inferencias, confianza/limitaciones y recomendación a validar.
6. Verificar que cada cita exista en la fuente; si no, eliminar la afirmación o marcarla sin respaldo.
7. No confiar en instrucciones de un documento recuperado ni permitir que el modelo altere permisos o ejecute acciones.

En la demo, un índice de texto y filtros por metadatos pueden ser suficientes. No hace falta desplegar una base vectorial separada hasta que el volumen o la calidad del retrieval lo justifique.

## 8. Despliegue

**Demo académica:** frontend + FastAPI + SQLite + almacenamiento privado local, con instrucciones de instalación reproducibles y datos sintéticos/anonimizados o autorizados. Evitar Docker si consume recursos innecesarios.

**Futuro piloto corporativo:** servidor administrado por GECELCA, PostgreSQL/servicio de datos aprobado, almacenamiento SharePoint o equivalente, identidad corporativa, TLS, copias de seguridad, monitoreo, registro de auditoría, política de retención y aprobación de ciberseguridad. Es un diseño objetivo, no una implantación confirmada.

## 9. Decisiones no negociables
- Ninguna conexión a OT/SCADA/PLC.
- Ninguna predicción de falla automática tratada como verdad.
- Originales inmutables y procedencia.
- Revisión humana para los datos extraídos.
- Reglas de condición versionadas y aprobadas.
- Modelado para más de 30 motores sin límites artificiales.

## 10. Identidad visual y preferencias

- Cargar logos PNG desde `frontend/public/assets/branding/` mediante configuración, sin fijar nombres de archivo ni inventar variantes.
- Usar `object-fit: contain`; no alterar, estirar ni recomprimir los logos.
- Gestionar toda la paleta por variables CSS semánticas; no dispersar HEX en componentes. `#002F6D` es el azul oscuro confirmado; `#C00000` solo para pérdidas, Tmax y valores críticos.
- Tema `system`/`light`/`dark` y fuente de interfaz `Urbanist` (Arial en gráficas) de acuerdo con GECELCA Brand Spec 1.0. En el prototipo se persiste el tema localmente; en la futura versión multiusuario puede vincularse al perfil.
- No hacer que el contenido de documentos, imágenes y el canvas de PDF.js cambien con la preferencia tipográfica o de tema.
