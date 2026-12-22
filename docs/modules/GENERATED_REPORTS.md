# Informes generados en PowerPoint

**Estado:** implementado el 2026-12-11, sin commit. Pedido por el usuario el 2026-12-11.

## 1. Qué hace

La aplicación genera dos informes por unidad, en **PowerPoint horizontal 16:9 (13,33 × 7,5 in)**, como el resumen de la contratista. Son editables, para corregir errores antes de distribuirlos:

- **Pruebas eléctricas** (OFF-LINE y ON-LINE).
- **Pruebas de vibraciones.**

Cada informe se genera para **toda la unidad** o para **motores seleccionados**, uno o varios, y se filtra por **criticidad**.

- **Eléctricas:** condición global declarada por la contratista (Normal, Observación, Precaución, Severo, No test).
- **Vibraciones:** alarma máxima que pinta el software en la última lectura (rojo, naranja, amarillo, verde, sin alarma).

Referencia de contenido y forma: resumen de GECELCA «Pruebas predictivas motores de 6,9 kV, OFF-LINE y ON-LINE», entregado por el usuario.

**Rediseño del 2026-12-11 (pedido del usuario):** «informes muy cortos, con imágenes, una sola hoja por motor, sin tanto texto: qué falla y por qué, lo más parecido al informe anexo». El usuario eligió el formato horizontal del anexo y, para vibraciones, «una hoja: lo que falla». Reemplaza el diseño carta vertical de la primera versión.

**Rediseño del 2026-12-21 (pedido del usuario):** «olvida lo de qué falla y por qué; que se señale la condición fuera de rango y observaciones y análisis; que las gráficas muestren los datos y sean más suaves». El usuario eligió:

- **Fuera de rango con las dos marcas**, cada una con su nombre y nunca mezcladas: el valor fuera del criterio de aceptación que declara el informe, y la condición de la contratista distinta de Normal.
- **Observaciones y análisis solo de lo señalado**, con el texto de la contratista; sigue una hoja por motor.
- **Curva suave** en todas las gráficas (informes y app): la línea pasa exactamente por cada medición; no se cambia ni se oculta ningún valor.
- **Ambos informes.** En vibraciones, lo fuera de rango son los puntos en alarma amarilla o peor, con su valor escrito en la gráfica.

## 2. Contenido

### Eléctricas (`backend/app/reports/electrical.py`)

Dos bloques, **OFF-LINE** y **ON-LINE**, como el anexo. Cada uno tiene:

1. Portada azul («RESUMEN · PRUEBAS PREDICTIVAS · MOTORES DE MEDIA TENSIÓN · OFF-LINE/ON-LINE») con el alcance, las condiciones incluidas y la fuente.
2. «Pruebas realizadas»: qué evalúa cada ensayo, en pocas líneas.
3. Solo en OFF-LINE, «Condiciones globales»: **todos los motores de la unidad** con su condición global y una columna de contradicción del informe.
4. **Una hoja por motor** del filtro, «Hallazgos y recomendaciones»:
   - **Izquierda.** «Fuera de rango»: por cada grupo de ensayos señalado, dos marcas con su nombre.
     - «Condición de la contratista · grupo: Observación», cuando el informe no lo declara en Normal.
     - «Fuera del criterio del informe · ensayo: valor (criterio: Máx. 1,5 %)», cuando el valor sale del criterio de aceptación que el propio informe declara junto al ensayo. La comparación es determinista y el criterio no se inventa.
     - Un valor fuera del criterio en un grupo que la contratista declara Normal se muestra con las dos marcas, sin resolver la diferencia (AGENTS 46). Si no hay nada señalado, la hoja lo dice.
   - Debajo, «Observaciones y análisis (texto de la contratista)»: solo de los grupos señalados, entre comillas. Toma primero las frases de sus conclusiones que nombran el grupo y después el análisis de su anexo (`anexos.<grupo>.analisis` o `analisis_tendencia`). Quita las remisiones («Ver anexo…», «Ver gráfica…») y corta en frases completas, unas 360 letras por grupo, sin partir siglas como «D.C.». Si dos grupos comparten las mismas frases, se nombran juntos. Si el informe no trae texto del grupo, lo dice.
   - En ON-LINE, también la recomendación. Cierra con la fuente y las páginas del informe.
   - **Derecha.** La tabla de ensayos con cinco columnas: zona, ensayo, **criterio de aceptación (informe)**, resultado y **condición (contratista)** por grupo en celdas combinadas. El resultado fuera del criterio va en rojo `#C00000` con «▲» y una nota debajo aclara que no es una condición. Luego una gráfica de tendencia del grupo señalado (IP o FP en OFF-LINE; Fpp o desbalance de corriente en ON-LINE), o en ON-LINE la imagen del espectro del informe (rotor o excentricidad) cuando el informe la trae.
   - Insignia de la **condición global (contratista)** abajo a la derecha. Cuando el informe se contradice, una línea bajo el título muestra las dos condiciones.

La condición es del **grupo de ensayos** declarado por la contratista: FP, tan δ y Tip-Up comparten una. Por eso «Fuera de rango» nombra el grupo y, aparte, cada valor fuera del criterio, sin culpar a uno solo.

La relación ensayo → valor → criterio → condición es la misma de la vista del motor (`ReportView.tsx`), con los mismos textos de criterio de la columna «Criterio de aceptación». Está copiada en `electrical.py`: si cambia una, hay que cambiar la otra.

Los motores **No test** sin ensayos ejecutados no tienen hoja propia: aparecen en «Condiciones globales». El nivel **No aplica** también se puede filtrar.

### Vibraciones (`backend/app/reports/vibration.py`)

1. Portada, con el aviso de **datos de demostración** cuando los hay.
2. «Cómo leer este informe»:
   - puntos y direcciones;
   - los colores son la alarma del software, y la ISO 20816-3 queda sin criterio aprobado (AGENTS 43);
   - la leyenda de colores.
3. «Condiciones globales»: todos los motores de la unidad con lecturas, con su alarma máxima, el punto más alto y la fecha.
4. **Una hoja por motor** del filtro, «Vibraciones · hallazgos», con la alarma máxima arriba a la derecha:
   - **Izquierda.** «Fuera de rango»: hasta 4 puntos en alarma amarilla o peor, del más grave al menos grave, con punto, ubicación, valor, alarma y variación. Por ejemplo: «3H · horizontal lado acople bomba: 7,88 mm/s · alarma roja · +1 %».
   - Si el informe no trae alarmas, lo dice; no afirma que todo esté en verde.
   - «Observaciones y análisis»: el informe de vibraciones no trae análisis escrito y la hoja lo dice. Si hay hallazgos eléctricos fuera de Normal, se agregan ahí con la condición declarada por la contratista.
   - Debajo, la tabla compacta de lecturas (−2, −1, última y %) con los colores de alarma. La tabla tiene prioridad: se reserva su alto y el texto usa el resto.
   - **Derecha.** Las 4 tendencias de los puntos (2 × 2), con H en azul, V en gris y A en azul oscuro, y el relleno de cada marcador en el color de alarma. Los puntos en alarma amarilla o peor llevan su valor escrito.
   - Debajo, los **espectros de los 2 puntos más críticos**, con 1X, 2X, 3X y 2FL rotulados sobre la línea. El eje se recorta a max(12 × 1X, 1,25 × 2FL).

**Cambio respecto de la primera versión:** antes se mostraban los 12 espectros de cada motor. Ahora la hoja muestra solo los dos más críticos, por el pedido «una hoja: lo que falla». Los demás siguen en la vista del motor de la app.

### Flexibilidad para ADASH DDS

El generador de vibraciones lee el **modelo interno** (`vibration_report_machines.data`: `puntos` y `espectros`), no un formato de archivo. El futuro lector del CSV exportado de ADASH DDS (o del PDF «Informe básico») solo debe llenar ese modelo.

Todo campo se normaliza al leerlo, de modo que el informe no falla con datos incompletos (probado en `test_vibration_builder_tolerates_csv_like_data`):

- `alarmas` ausentes o vacías: el motor queda «sin alarma».
- `valores` ausentes, cortos o con texto: se muestran como «—».
- Espectros ausentes o con `paso_hz` nulo: el informe lo dice.
- Otros puntos (5, 6…): van al grupo «Otros puntos».
- Varios parámetros por punto (VEL RMS, ACC…): todos van a la tabla; las tendencias de la hoja usan el parámetro más frecuente.
- Unidad y parámetro: se toman de los datos.

**Pendiente para el CSV:** el modelo solo admite `source` = `pdf` o `demo`. Un CSV exigirá una migración que agregue `csv`.

## 3. Identidad visual

- **Tipografía:** Urbanist en todo el texto y Arial en las gráficas (AGENTS 24).
- **Colores:** paleta GECELCA. Precaución en amarillo `#FFC20E` y Severo en rojo `#D62828` (AGENTS 45). El naranja de la alarma es la mezcla de ambos, `#EB751B`, igual que en la app. El nombre del estado siempre va escrito.
- **Logo:** solo el isotipo «G» blanco entregado por el usuario, copiado sin cambios en `backend/app/reports/assets/`. Los grafismos de olas no se dibujan porque no hay recursos oficiales (AGENTS 25). Cuando lleguen los logotipos horizontales, se reemplaza el isotipo.
- **Edición:** las gráficas son nativas de PowerPoint, así que sus datos se editan desde el propio PowerPoint.
- **Gráficas:** línea suavizada de PowerPoint, que pasa por cada punto; las líneas de criterio siguen rectas. Las tendencias eléctricas escriben el valor de cada punto (número vivo de la gráfica: cambia si se editan los datos). Las de vibraciones lo escriben solo en los puntos en alarma amarilla o peor, para no tapar la hoja. Los espectros no llevan números: son cientos de puntos.
- **Maquetación:** una hoja por motor y por modo, con posiciones fijas (`backend/app/reports/slides.py`). El texto se ajusta al recuadro: baja la letra hasta un mínimo y, si aun así no cabe, se corta en una frase completa con «…». Las filas de tabla se estiman con su número de líneas; una celda vacía no hereda los 18 pt por defecto de PowerPoint.
- **Tipografía en otros equipos:** Urbanist no va incrustada en el archivo. Para editar o presentar en un equipo sin ella, instálela (es gratuita, Google Fonts) o incrústela desde PowerPoint (Archivo → Opciones → Guardar → Incrustar fuentes); si no, PowerPoint la sustituye y la maquetación cambia.

## 4. Contradicciones del informe de origen

Si el informe de la contratista declara para un motor una condición global en la sección 8 y otra en el listado 7.1 (`data.discrepancias`, campo `condicion_global`), el motor:

- entra en el filtro por **cualquiera de las dos**;
- muestra ambas en la tabla de condiciones y en su página, con su fuente.

No se resuelve automáticamente (AGENTS 46): se corrige con el candado del motor. Ejemplos reales, U1 2026: la bomba de circulación B está en Normal en la sección 8 y en Precaución en el listado 7.1; el pulverizador C, en Observación y en Normal. Desde el 2026-12-11 ya no se marca como contradicción que un ensayo esté peor que la condición global: el informe lo declara así.

Los motores van en el orden del listado 7.1 del informe, también en «Condiciones globales» y en las hojas por motor.

## 5. API

| Método y ruta | Qué hace |
|---|---|
| `GET /units/{codigo}/generated-reports/candidates?kind=electrical\|vibration[&report_id=]` | Motores disponibles con su criticidad y `conflict_level`; campañas eléctricas |
| `POST /units/{codigo}/generated-reports/electrical` | Cuerpo `{asset_ids?, levels?, report_id?}`. Devuelve el `.pptx` |
| `POST /units/{codigo}/generated-reports/vibration` | Cuerpo `{asset_ids?, levels?}`. Devuelve el `.pptx` |

Campos ausentes = sin filtro (toda la unidad, todas las criticidades). Una lista **vacía** es un error, no «todo».

Errores:
- `422 empty_selection`: ningún motor cumple el filtro.
- `422 invalid_levels`: criticidad no válida o lista vacía.
- `422 invalid_assets`: el motor no existe, es de otra unidad o la lista está vacía.
- `404 unit_not_found`: la unidad no existe.
- `404 report_not_found`: la campaña no existe en esa unidad.

Cada generación queda en la auditoría (`generated_report`, con los motores incluidos, las criticidades y la campaña).

El nombre del archivo quita los caracteres que Windows no admite (`< > : " / \ | ? *`) y lleva el nombre del motor solo cuando se pidió un único motor.

## 6. Interfaz

- **Página de la unidad:** botón «Generar informe». Abre un diálogo con tipo, campaña (eléctricas), criticidad con conteos (incluidos los «+ N por contradicción"), alcance y el número de motores que se incluirán.
- **Páginas de pruebas eléctricas y de vibraciones del motor:** botón «Generar informe de este motor», que abre el mismo diálogo con el motor ya elegido.

## 7. Datos DEMO

`python -m app.database.seed --vibration-demo` carga 8 campañas sintéticas con tres motores de U1, para probar el filtro:

| Motor | Alarma máxima |
|---|---|
| Bomba de circulación A | Rojo |
| Ventilador de aire primario A | Naranja |
| Pulverizador de carbón E | Amarillo |

## 8. Revisión independiente (2026-12-11)

Un agente revisor sin el contexto de la construcción revisó la función contra el pedido del usuario y las reglas del proyecto. Generó los informes con los datos locales, los exportó a PDF con PowerPoint y probó datos límite. Se corrigió:

- explicaciones que atribuían la condición del grupo a cada valor;
- fallos con datos tipo CSV (sin alarmas, valores nulos, otros puntos, varios parámetros);
- títulos de motor que se montaban sobre el subtítulo y subtítulos huérfanos;
- condiciones sin el nombre de su criterio;
- casos límite eléctricos (NaN en históricos, textos sueltos, No aplica, No test);
- listas vacías en la API, «1 motores», nombre de archivo y colores fuera de la paleta.

Quedan como riesgos conocidos:
- la relación de ensayos duplicada con `ReportView.tsx`;
- la altura de texto estimada sin medir la fuente (conservadora: puede dejar huecos, no solapes). Desde el 2026-12-21 el margen del cuadro se cuenta una vez y no por párrafo;
- la curva suavizada de PowerPoint (Catmull-Rom) puede pasarse un poco de un punto entre dos mediciones muy distintas; la de la app no (curva monótona);
- Urbanist no incrustada;
- la restricción `source` del modelo de vibraciones;
- la falta de una prueba E2E real (AGENTS 30), pendiente porque este equipo no tiene RAM para correrla.

## 9. Pruebas

- **Backend:** `tests/test_generated_reports.py`, 11 pruebas. Cubre:
  - candidatos y filtro por criticidad con contradicción;
  - «Fuera de rango» con las dos marcas por separado (también un valor fuera del criterio con condición Normal), «Observaciones y análisis» solo de lo señalado y sin remisiones, y recomendación;
  - la columna de criterio y el «▲» del resultado fuera de él;
  - informe de un motor, alcances inválidos y listas vacías;
  - formato 16:9, tipografía y 6 gráficas por hoja de vibraciones (4 tendencias y 2 espectros);
  - auditoría y nombre de archivo;
  - datos límite eléctricos y datos tipo CSV de ADASH (sin alarmas).
- **Revisión visual:** los dos informes de U1 se exportaron a PDF con PowerPoint y se revisaron página por página, sin solapes de texto (eléctricas: 52 diapositivas para 23 motores; vibraciones: 7). El 2026-12-21 se exportaron a imagen las hojas del rediseño (eléctricas de U1 en Observación o peor: 34 diapositivas; vibraciones: 7).
- **Frontend:** `tests/unit/generateReport.test.tsx`, 5 pruebas. Cubre:
  - conteos, incluido «+ N por contradicción», y filtro;
  - botón deshabilitado, cuerpo del pedido y descarga;
  - error del servidor y campaña elegida;
  - cambio a vibraciones y apertura desde un motor.

## 10. Informe del aceite de los transformadores auxiliares (2026-12-22)

Pedido del usuario: «generar informes automáticos de los transformadores auxiliares: un informe completo, o elegir las variables y generar un informe sencillo; mantener la estética y la simplicidad; un resumen de todo». El usuario eligió **PowerPoint** y que el informe **señale el nivel del libro** (ADR-027 §9, cambio de la regla 48).

- **Dónde:** botón «Generar informe» en la cabecera de la página del transformador. La ventana tiene tres pasos numerados: «¿Qué informe quiere?» (completo o elegir variables, por grupos, con «Marcar todo el grupo»), «¿Qué años?» (desde–hasta) y «Descargue el informe».
- **Contenido** (`backend/app/reports/transformer.py`, servicio `backend/app/services/transformer_report.py`), en el mismo formato 16:9 de los otros informes. Orden y forma pedidos por el usuario el 2026-12-22 («parte la tabla en varias hojas, más cómodo de leer, fechas con ene, jul, feb y el año resaltado, espacio para comentarios en cada gráfica; primero las tablas y luego el resumen de lo aceptable y lo que no»):
  1. **Portada:** «Informe del aceite» (o «… (variables elegidas)»), transformador, unidad, periodo, alcance y fuente («hoja de vida» importada y muestras digitadas).
  2. **Placa de datos** (solo en el informe completo).
  3. **Por grupo, en este orden: análisis del aceite, gases disueltos, relaciones de Rogers y relaciones de Dornenburg** (pedido del usuario: «las gráficas y luego la tabla de resumen, para análisis de aceite y luego de gases»). Cada grupo tiene:
     - **gráficas**, dos por hoja, con el eje en «ago 2025», la curva por cada muestra, el último valor, el mínimo y el máximo escritos y el criterio del libro debajo; al lado de cada gráfica, un recuadro **«Comentarios»** en blanco para escribir en PowerPoint;
     - **su tabla de resumen**, con letra grande. Columnas: variable, último valor, fecha, valor anterior, fecha, cambio y **nivel según el libro** (celda en verde, naranja o rojo con el nombre escrito; sin esa columna si el grupo no tiene criterio en el libro). Las fechas van como «11 ago **2025**», con el año en negrita. Forma (pedido del usuario): valores centrados, nombre de la variable en negrita azul oscuro, último valor y su fecha resaltados en azul claro (#91D9EA) con el valor en negrita, una línea horizontal entre filas y sin notas al pie. La placa de datos usa la misma forma.
  4. **Resumen según el criterio del libro**, limpio y sin notas (pedido del usuario): a la izquierda, «Fuera del primer nivel del libro» (con «Veces fuera»: muestras del periodo fuera del primer nivel); a la derecha, «En el primer nivel del libro». Las dos tablas se clasifican en «Análisis del aceite» y «Gases disueltos». Las variables sin criterio o sin rango en el libro no aparecen aquí (sí en su tabla). Solo si un valor cae en un hueco o en dos rangos del libro se escribe una línea con eso, porque no queda en ninguna de las dos tablas (regla 46).
  5. **Cierre.**
- **Sin diagnósticos del libro** (pedido del usuario el 2026-12-22): las hojas «Diagnósticos de las relaciones de gases» se quitaron.
- **Nombres completos de los niveles** (pedido del usuario): el libro abrevia «Alta desc.» y «Desc. excesiva»; el informe y la aplicación escriben «Alta descomposición» y «Descomposición excesiva». Los datos guardan el texto del libro.
- **Sin comentarios copiados** (pedido del usuario el 2026-12-22): el informe ya no trae el extracto de los comentarios de la aplicación ni los del libro; se escriben en los recuadros de cada gráfica.
- **Reglas:** el nivel se calcula con la regla de ADR-027 §9; un valor en un hueco entre rangos dice «No cae en ningún rango del libro» y queda sin color; sin criterio, «Sin criterio en el libro». Ningún número se redondea más allá de la cifra que trae el libro.
- **API:** `POST /api/v1/transformers/{id}/report` con `{parameters?, year_from?, year_to?}`; sin `parameters`, el informe completo. Errores `422 unknown_parameter`, `invalid_period` y `empty_period`; `404` si el transformador no existe. Queda en la auditoría (`transformer`, `report_generated`). Archivo: «Informe aceite {transformador} {fecha}.pptx».
- **Pruebas:** backend `tests/test_transformer_report.py` (9); frontend `tests/unit/transformerReport.test.tsx` (5). Revisión visual del informe completo de U1 (21 diapositivas) y de uno sencillo (9) exportados a imagen con PowerPoint.
