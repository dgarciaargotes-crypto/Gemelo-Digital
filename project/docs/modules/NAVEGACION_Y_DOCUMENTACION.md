# Navegación por unidad y motor, documentación técnica y carga por arrastre

**Requisitos:** FR-12 (navegación por unidad y motor) y FR-13 (repositorio documental con arrastrar y soltar), definidos por el usuario el 2026-11-09. También se apoya en FR-02 (DATA_MOTOR) y FR-03 (documentos).
**Hitos:** 2B (DATA_MOTOR, recuperado) y 2D (navegación y carga por arrastre), implementados el 2026-11-09.
**Decisión:** ADR-020.

## 1. Flujo de pantallas

```text
Inicio ─► Unidad (U1 | U2) ─► Motor ─┬─► Eléctricas | Vibraciones | Termográficas ─► Prueba
                                       └─► Consultar documentación ─► Documento ⇄ Datos en tabla
```

| # | Pantalla | Ruta | Contenido |
|---|---|---|---|
| 1 | Inicio | `/` | Dos recuadros grandes, **U1** y **U2**, con nombre de la unidad y cantidad real de motores. El estado del sistema (API y base de datos) está solo en Configuración desde el 2026-12-30 (pedido del usuario) |
| 2 | Unidad | `/unidades/u1`, `/unidades/u2` | **Cuadrícula de tres columnas** y filas dinámicas. Cada recuadro muestra **solo el nombre** del motor. Los motores retirados se muestran con una casilla aparte. Incluye un acceso a «Administrar inventario» |
| 3 | Menú del motor | `/motores/{id}` | **Desde el 2026-12-27 (pedido del usuario):** arriba las tres pruebas (**Pruebas eléctricas**, **Pruebas de vibraciones** y **Pruebas termográficas**) con su cantidad; debajo y centrada, **Consultar documentación** (y «Ver modelo 3D» si el motor tiene plano). «Otras pruebas» aparece solo si existen. Se quitó la sección «Historial técnico» (sus páginas siguen en `/motores/{id}/pruebas/todas`, `evaluaciones` e `historial`). Enlace secundario al registro de inventario |
| 4 | Documentación técnica | `/motores/{id}/documentacion` | **Carpeta del motor** (desde el 2026-11-16): explorador tipo Windows con arrastrar y soltar, iconos o detalles, visor con pestañas, cambiar nombre y Papelera. Se retiraron de esta página la tabla de datos de placa y la ficha DATA_MOTOR (los datos se conservan; los de placa vienen de los informes de pruebas) |
| 4a | Documento | `/motores/{id}/documentacion/{documento}` | Pestañas **Documento original** (PDF.js o imagen con zoom) y **Datos en tabla**, más metadatos y versiones |
| 5 | (Eliminada el 2026-12-27) | `/motores/{id}/pruebas` | La página intermedia «Pruebas realizadas» se quitó: sus tres categorías están en el menú del motor y la dirección lleva allí |
| 5a | Categoría | `/motores/{id}/pruebas/{electricas\|vibraciones\|termograficas}` | Historial cronológico de la categoría con filtros. «Registrar prueba» ofrece solo tipos de esa categoría |
| 5b | Prueba | `/inventario/{id}/pruebas/{prueba}` | Detalle de la prueba (Fase 3). Sus migas de pan recorren unidad, motor y categoría |

Responsive (CA-19): la cuadrícula de motores pasa a dos columnas hasta 900 px y a una hasta 560 px, sin desbordamiento horizontal. Los recuadros de unidad pasan a una columna en móvil.

Compatibilidad: los enlaces anteriores `/inventario/{id}?tab=documentos` y `?tab=pruebas` redirigen a las rutas nuevas. `/inventario` sigue siendo la pantalla de administración: tabla, filtros, alta, importación, retiro y reemplazo.

## 2. Documentación técnica (punto 4 del usuario)

| Función pedida | Implementación |
|---|---|
| Ver PDF originales | PDF.js con páginas, zoom, ajuste, rotación y búsqueda (FR-03) |
| Ver imágenes | Visor con zoom (−, +, ajustar y 100 %). El original no se transforma |
| Zoom | En PDF e imágenes |
| Datos de placa | Tabla «Datos de placa»: fabricante, modelo, serie, año, potencia, tensión, corriente, frecuencia, velocidad y factor de potencia del registro del motor. Lo ausente se muestra como «No registrado» |
| Información técnica en tablas | Ficha técnica DATA_MOTOR (19 atributos configurables: eficiencia, clase de aislamiento, polos, carcasa, IP, rodamientos, etc.). Cada valor tiene tipo de fuente, referencia (página o tabla), documento fuente, verificación e historial |
| Alternar documento ↔ tabla | Pestañas del visor. «Datos en tabla» muestra los atributos de la ficha que citan ese documento y las mediciones y series de pruebas transcritas de él, con ubicación y estado. También lista las pruebas que lo citan como evidencia |

**Procedencia:** los datos de las tablas los **registra una persona**, citando el documento y su ubicación. La extracción automática (parser, OCR o IA, FR-08) es de una fase posterior y solo generará **borradores** que alguien debe aprobar. La aplicación no muestra valores inventados ni deducidos.

## 3. Pruebas realizadas (punto 5 del usuario)

Cada categoría abre su historial: fecha, prueba, modalidad, estado de revisión, responsable y cantidad de datos. Desde ahí se registra una prueba y se abre su detalle, que incluye informes (evidencias), mediciones, series y gráficas, imágenes térmicas, revisión y trazabilidad (Fase 3, hitos 3A a 3C). El seguimiento de la condición en el tiempo con tendencias es de la Fase 4.

## 4. Repositorio documental con arrastrar y soltar (punto 6 del usuario)

| Función pedida | Implementación |
|---|---|
| Cargar desde el explorador del sistema | Botón «Seleccionar desde el equipo» en cada zona de carga, con selección múltiple |
| Arrastrar y soltar | Zona en la biblioteca del motor y en las evidencias de cada prueba. Admite varios archivos a la vez |
| Organizar por unidad, motor y categoría | Cada archivo queda en la carpeta del motor donde se soltó, y el motor pertenece a su unidad. La categoría documental se asigna sola por nombre y extensión (sin diálogo, desde el 2026-11-16) |
| Ver los archivos en la aplicación | PDF e imágenes en el visor; DOCX, XLSX y CSV con metadatos y descarga controlada |
| Disponibles para consultas posteriores | Almacenamiento privado con SHA-256 verificado en cada descarga; versiones y archivado sin borrado |
| PDF, imágenes y otros formatos técnicos | PDF, DOCX, XLSX, CSV, JPG, JPEG y PNG, hasta 1 GB por archivo, validados por su contenido real. Word, Excel y CSV se ven en la aplicación en modo de solo lectura |
| Integración con documentación y pruebas | Lo soltado en una prueba se guarda en la biblioteca del motor y se cita como evidencia. Lo de la biblioteca se puede citar desde pruebas y desde la ficha técnica. El visor muestra dónde se usa cada documento |

Accesibilidad: el arrastre siempre tiene alternativa por botón, operable con teclado y lector de pantalla.

## 5. API añadida

| Ruta | Uso |
|---|---|
| `GET/PUT/POST /api/v1/assets/{id}/attributes…` y `/api/v1/attribute-definitions` | DATA_MOTOR: ficha, registro, revisión, historial y catálogo (recuperados) |
| `GET /api/v1/documents/{id}/test-usages` | Evidencias, mediciones y series de pruebas que citan un documento |

## 6. Limitaciones

1. Los datos base de placa (potencia, tensión, etc.) están en el registro del motor y **no tienen fuente por campo**. Los atributos de DATA_MOTOR sí la tienen (ADR-014 del respaldo, conservado en ADR-020).
2. No hay extracción automática de tablas desde los documentos: los datos se registran citando su fuente.
3. Al arrastrar una carpeta completa se suben todos sus archivos (también los de subcarpetas) a la carpeta del motor, sin conservar subcarpetas.
4. Sin usuarios ni roles: cualquiera en la sesión local puede cargar documentos.
