# Módulo DOCUMENT_MANAGEMENT — Biblioteca documental y visor PDF.js (Hito 2C)

**Estado:** **implementado** el 2026-11-08 dentro del Hito 3B. Se recuperó de la rama `respaldo/fase3-expediente` sin el enlace con DATA_MOTOR, y se añadieron categorías para evidencias de prueba (ADR-018). Límite: **1 GB por archivo** desde el 2026-11-16 (antes 200 MB).
**Cambio del 2026-11-16 (decisión del usuario):** la documentación del motor funciona como una **carpeta de Windows**, sin formularios ni datos digitados. Se arrastran archivos o carpetas completas (o «Subir archivos»); la categoría se asigna sola por nombre y extensión y el título es el nombre del archivo. Vista de iconos (miniatura en imágenes) o detalles, búsqueda y orden por nombre, fecha, tamaño o tipo; doble clic abre el archivo en un visor con pestañas (PDF continuo tipo OneDrive con barra de iconos; imágenes; Word, Excel y CSV en vista de solo lectura: el HTML del Word se depura con DOMPurify y no se ejecutan macros ni fórmulas). «Cambiar nombre» (F2) cambia el nombre visible y el de descarga, conserva la extensión y no toca el original (`PATCH /documents/{id}`, auditado, 409 si el nombre ya existe en la carpeta). Subir un archivo con el mismo nombre crea una versión nueva; si es idéntico, se omite. «Eliminar» lo mueve a la Papelera (archivado), de donde se restaura. Componentes: `frontend/src/features/documents/folder/`.
**Última actualización:** 2026-11-09. Añadidos: carga por arrastrar y soltar con varios archivos y categoría sugerida que el usuario confirma (FR-13), zoom de imágenes, vista «Datos en tabla» por documento y consulta de usos en pruebas (`GET /documents/{id}/test-usages`). Ver `NAVEGACION_Y_DOCUMENTACION.md`.
**Depende de:** `ASSET_MANAGEMENT` (UUID) y, para vincular la fuente de los valores de la ficha, `DATA_MOTOR` (2B).
**Inicio:** solo con autorización explícita, después de 2B.

## 1. Propósito
Cada motor tendrá una biblioteca documental con los originales preservados, versiones, metadatos y previsualización. La experiencia será similar a una biblioteca de SharePoint/OneDrive: lista con columnas, categorías, búsqueda, panel de detalles y visor.

## 2. Alcance
- **Categorías iniciales:** placa de especificaciones, datasheet, manual del fabricante, plano dimensional, plano eléctrico, esquemas, fotografías, informes técnicos y otros.
- **Formatos:** PDF, DOCX, XLSX, CSV, JPG, JPEG y PNG.
- **Visor PDF.js:** zoom, rotación, navegación entre páginas, ajustar a página o a ancho, búsqueda de texto cuando exista texto extraíble y descarga del original. Los colores del visor siguen la identidad GECELCA; el PDF nunca se invierte ni se modifica al cambiar de tema.
- **Otros formatos:** metadatos y descarga controlada; las imágenes se previsualizan sin recomprimir el original.
- **R-JPEG:** se conserva el archivo original. No se asume que todo JPEG contiene temperatura; el análisis radiométrico se deja para una fase posterior.

## 3. Diseño propuesto

### 3.1 `documents` — documento lógico
`id` (UUID), `asset_id` (FK, RESTRICT), `category`, `title`, `document_date` (si se conoce), `current_version_id`, `status` (`active` / `archived`), `created_by`, `created_at`.

### 3.2 `document_versions` — archivo físico inmutable
`id`, `document_id`, `version_number` (único por documento), `original_filename` (solo para mostrar), `mime_type` (detectado del contenido), `extension`, `size_bytes`, `sha256`, `storage_provider`, `storage_key` (opaca), `uploaded_by` (cuando exista autenticación), `uploaded_at`, `notes`.

- Una versión nueva **nunca** sobrescribe ni borra la anterior.
- `storage_key` se genera a partir del UUID de la versión (`ab/cd/<uuid>.bin`); nunca a partir del nombre recibido.
- Si se carga un archivo idéntico (mismo SHA-256) para el mismo motor, se advierte del duplicado.

### 3.3 `StorageProvider` (interfaz)
```text
put(stream, key) -> StoredObject      get(key) -> stream
exists(key) -> bool                    delete: no existe (originales inmutables)
```
- `LocalPrivateStorage`: carpeta fuera de `frontend/public` y del directorio estático, configurada por variable de entorno.
- `GraphStorage` (futuro): Microsoft Graph / OneDrive / SharePoint, solo cuando TI lo autorice. No se implementa en 2C.

### 3.4 API prevista
`GET/POST /assets/{id}/documents`, `GET /documents/{id}`, `POST /documents/{id}/versions`, `GET /documents/{id}/versions/{v}/content` (descarga autorizada por el backend con `Content-Disposition` y sin exponer rutas).

## 4. Seguridad
1. Validar extensión, MIME real (firma del archivo) y tamaño máximo configurable.
2. No exponer rutas físicas en la API, la interfaz ni los registros.
3. Calcular el SHA-256 al recibir el archivo y verificarlo al servir.
4. Autorizar cada descarga en el backend (preparado para roles).
5. Tratar el contenido como datos no confiables; no ejecutar macros ni interpretar instrucciones contenidas en los documentos.
6. Registrar en auditoría la carga, la nueva versión y el archivado.

## 5. Dependencias previstas
- `pdfjs-dist` (frontend), una versión estable fijada, con el worker servido localmente.
- Detección de MIME en el backend: `python-magic` o firma manual. Se decidirá en el plan de 2C con un ADR si añade dependencias nativas.

## 6. Pruebas previstas
- Cargar y descargar con hash idéntico.
- Rechazar extensión o MIME no permitido y archivos demasiado grandes.
- Una versión nueva conserva la anterior.
- El nombre original malicioso (`../../x.pdf`) no afecta la ruta física.
- Descarga sin autorización denegada (cuando existan roles).
- Documentos de un predecesor no aparecen en el sucesor.
- Visor: abrir, zoom, rotación y navegación entre páginas (E2E).
- Un JPEG no se recomprime (hash idéntico).

## 7. Criterios de aceptación
CA-03 (documentos por activo), CA-04 (PDF.js), CA-10 (JPEG original intacto), conservación de originales y versiones.
