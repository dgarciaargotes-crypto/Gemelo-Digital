# Plan de validación — v0.5

## 1. Principios
- Validar datos, procedencia, asociaciones y reglas con mayor prioridad que la apariencia visual.
- Toda prueba usa datos sintéticos/anonimizados o documentación autorizada.
- Guardar resultados esperados y resultados reales; documentar limitaciones si no se puede probar una función.
- No presentar demo con datos sintéticos como validación operativa en planta.

## 2. Casos funcionales
- V-01: crear y buscar un motor en Unidad 1 y Unidad 2.
- V-02: crear/importar más de 30 motores; confirmar que no hay máximo artificial.
- V-03: rechazar o marcar duplicados y filas de importación inválidas antes de guardar.
- V-04: manejar alias diferentes y exigir decisión humana si la asociación es ambigua.
- V-05: retirar un motor y crear su sucesor; verificar que historial y documentos no se transfieren.
- V-06: cargar archivo, calcular hash y descargarlo con hash igual al original.
- V-07: abrir PDF.js y comprobar páginas, zoom, rotación y búsqueda de texto cuando hay texto extraíble.
- V-08: registrar un TestRun con múltiples mediciones, valores/unidades originales y adjuntos.
- V-09: comprobar que una medición no aprobada no entra en tendencia oficial.
- V-10: calcular manualmente cambios y pendientes de una serie de prueba y comparar con la aplicación.
- V-11: asegurar que mediciones de unidades/procedimientos/fases incompatibles no se mezclan sin advertencia.
- V-12: probar una respuesta de IA con cita válida y una solicitud sin evidencia; debe abstenerse en el segundo caso.
- V-13: insertar prompt injection en documento de prueba; no debe alterar instrucciones ni permisos.
- V-14: negar descarga directa a usuario sin permiso.
- V-15: verificar que claves API no están en el bundle frontend ni en logs.

## 3. Termografía JPEG/R-JPEG
- T-01: cargar JPEG convencional; no debe generar valores de temperatura por píxel.
- T-02: cargar R-JPEG conocido y compatible; verificar metadata/matriz contra herramienta o informe de referencia.
- T-03: cargar R-JPEG desconocido/no compatible; mostrar original y estado de “no decodificado”, sin temperaturas inventadas.
- T-04: comprobar hash del original antes/después de miniatura, zoom, giro o preview.
- T-05: comparar extracción de emisividad, fecha/cámara y temperatura con software del fabricante si los campos existen.
- T-06: asegurar que temperatura transcrita del PDF se marca como tal y no como valor calculado a partir de imagen.

## 4. Calidad de extracción IA
Para cada documento de referencia, un experto o revisor designado anota antes una verdad de referencia. Comparar campo a campo:
- identificación del motor;
- fecha de prueba;
- tipo de prueba;
- parámetro;
- valor/signo/decimal;
- unidad;
- fase/punto;
- página/hoja/celda.

Informar total de documentos y campos, exactitud por campo y errores críticos. No concluir que el modelo “lee cualquier formato” por un resultado de pocos archivos. Un resultado equivocado de motor, unidad o valor debe tratarse como error crítico.

## 5. Validación de normas
- Cada regla de prueba tiene norma/edición, alcance, condiciones, unidad, límite o lógica, fuente y revisor.
- Comprobar que la regla no está habilitada si falta cualquiera de esos campos obligatorios.
- Contrastar al menos un caso de prueba con cálculo manual y con criterio aprobado.
- Cambiar versión de la regla no debe modificar retroactivamente un `RuleEvaluation` ya guardado.

## 6. Usabilidad
Proponer tareas breves a usuarios técnicos disponibles: localizar un motor; abrir ficha; ver PDF; registrar prueba; encontrar cambio en tendencia; corregir una extracción. Registrar resultado, errores y comentarios. Indicar número/roles reales de participantes y no simular resultados de usuarios no consultados.

## 7. Evidencias para tesis
- Especificación aprobada y matriz requisito-prueba.
- Capturas de las vistas.
- Ejemplo del original y del dato extraído/revisado.
- Ejemplo de tendencia con cálculo manual.
- Matriz normativa y estado de validación.
- Resultados de casos de prueba, tabla de errores de extracción, riesgos, limitaciones y plan de trabajo futuro.


## 8. Inventario semilla U1
- Confirmar que el CSV carga 23 filas de motor sin crear tags oficiales ficticios.
- Repetir la importación y comprobar que no duplica los activos (idempotencia).
- Verificar que los campos de placa/tensión/fabricante/serial vacíos permanecen pendientes.
- Confirmar que el listado U2 puede añadirse después sin migración de esquema.

## 9. Tema, tipografía y marca
- Probar tema claro y oscuro en Inicio, lista de unidad, ficha de motor, visor PDF y revisión de extracción.
- Comprobar persistencia del tema y tipografía tras recarga.
- Probar Urbanist y su fallback; comprobar Arial exclusivamente en etiquetas y leyendas de gráficas.
- Verificar contraste y foco por teclado en ambos temas.
- Añadir variantes PNG de logo de prueba y comprobar fondo correcto, margen de seguridad, proporción y ausencia de recoloración/rotación/sombra.
- Comprobar que el visor PDF y los documentos conservan sus colores originales al cambiar tema.
- Confirmar uso de `#002F6D` como azul oscuro y restringir `#C00000` a pérdidas, Tmax y valores críticos.


## Validación adicional de identidad visual GECELCA 1.0
- Verificar menú lateral fijo de 264px desde 901px y menú móvil deslizable hasta 900px.
- Verificar lema exacto “Energía que Sostiene lo que Somos”.
- Verificar fondos claro/oscuro con los HEX exactos especificados.
- Verificar patrón de olas/isotipo únicamente si los recursos originales fueron aportados; no usar placeholders como arte final.
- Verificar no más de un grafismo grande por pantalla y que no se superponga a tablas, gráficas ni texto largo.
- Verificar áreas táctiles mínimas de 44px, texto mínimo de 12px, foco visible y `prefers-reduced-motion`.
- Verificar que no se incorporen las secciones funcionales de la app “Medidas de Generación” del JSON de referencia.
