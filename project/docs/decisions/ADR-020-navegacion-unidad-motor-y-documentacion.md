# ADR-020 — Navegación centrada en unidad y motor, DATA_MOTOR recuperado y carga por arrastre

- **Estado:** Aceptada por el usuario (requisitos del 2026-11-09)
- **Fecha:** 2026-11-09
- **Relacionada con:** FR-02, FR-03, FR-12 y FR-13; CA-21 a CA-26; hitos 2B y 2D

## Contexto

El usuario definió el flujo principal de la aplicación:
1. Inicio con selección de unidad, U1 y U2 en grande. *Cambio del 2026-12-22 (decisión del usuario):* el inicio muestra «Motores de media tensión» y «Transformadores auxiliares»; U1 y U2 en grande pasan a la página `/motores`, que funciona como la lista de transformadores.
2. Motores de la unidad en una cuadrícula de tres columnas.
3. Menú por motor con documentación y pruebas.
4. Documentación con datos de placa, información técnica en tablas y alternancia entre documento y tabla.
5. Pruebas por categoría.
6. Repositorio documental con arrastrar y soltar, al estilo de OneDrive o SharePoint.

La aplicación tenía un inicio informativo, la unidad como tabla de inventario y la ficha del motor con pestañas. La ficha técnica DATA_MOTOR, que respalda los datos con su documento fuente, se había deshecho con la opción B el 2026-11-08 y estaba en la rama `respaldo/fase3-expediente`.

## Decisión

1. **Navegación:** la ruta principal es Inicio → `/unidades/{u}` → `/motores/{id}` → documentación o pruebas → categoría. El inventario tabular (`/inventario`) queda para administración. Los enlaces anteriores con `?tab=` redirigen a las rutas nuevas.
2. **Unidad:** cuadrícula CSS de tres columnas en escritorio, dos hasta 900 px y una hasta 560 px. Cada recuadro muestra solo el nombre. Los motores retirados se ocultan por defecto y se muestran con una casilla.
3. **DATA_MOTOR recuperado** (hito 2B) del respaldo, ya probado:
   - Incluye modelos, servicio, API, catálogo de 19 atributos sin valores, pruebas y la interfaz de la ficha.
   - La migración se rehízo como `0007_attributes`, encadenada a `0006_thermal`, e incluye `source_document_id`.
   - Los datos base de placa siguen en `assets`.
4. **Datos en tabla:** el visor de documentos muestra los atributos que citan ese documento y, mediante `GET /documents/{id}/test-usages`, las mediciones, series y evidencias de pruebas que lo usan. No hay extracción automática: los datos vienen de registros con fuente.
5. **Arrastrar y soltar:**
   - `DropZone` es un componente reutilizable con alternativa por botón y entrada de archivos múltiple.
   - En la biblioteca del motor abre `BatchUploadDialog`, con una categoría sugerida por archivo que el usuario confirma y carga secuencial con progreso.
   - En las evidencias de una prueba, cada archivo se carga y se cita con el tipo elegido.
6. **Zoom de imágenes** en el visor, solo sobre la vista.
7. **Sin dependencias nuevas.**

## Consecuencias

- La aplicación se usa siguiendo el recorrido del usuario, y la administración del inventario sigue disponible.
- Las tablas técnicas siempre muestran procedencia. La extracción asistida (FR-08) llegará como borradores sobre este mismo modelo.
- Los números de migración ya no siguen el orden de los hitos (2B es `0007`): queda documentado en `docs/ROADMAP.md`.
