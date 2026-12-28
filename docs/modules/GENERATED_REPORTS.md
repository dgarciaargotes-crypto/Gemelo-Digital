# Informes generados en PowerPoint

**Estado:** implementado el 2026-12-11, sin commit. Pedido por el usuario el 2026-12-11.

## 1. Qué hace

La aplicación genera dos informes por unidad, en **PowerPoint horizontal 16:9 (13,33 × 7,5 in)**, como el resumen de la contratista. Son editables, para corregir errores antes de distribuirlos:

- **Pruebas eléctricas** (OFF-LINE y ON-LINE).
- **Pruebas de vibraciones.**

Cada informe se genera para **toda la unidad** o para **motores seleccionados**, uno o varios, y se filtra por **criticidad**.

- **Eléctricas:** condición global declarada por la contratista (Normal, Observación, Precaución o Severo). Desde el 2026-12-27 el filtro ya no ofrece «No test» ni «No aplica» (pedido del usuario).
- **Vibraciones:** alarma máxima que pinta el software en la última lectura (rojo, naranja, amarillo, verde, sin alarma).

Referencia de contenido y forma: resumen de GECELCA «Pruebas predictivas motores de 6,9 kV, OFF-LINE y ON-LINE», entregado por el usuario.

**Rediseño del 2026-12-11 (pedido del usuario):** «informes muy cortos, con imágenes, una sola hoja por motor, sin tanto texto: qué falla y por qué, lo más parecido al informe anexo». El usuario eligió el formato horizontal del anexo y, para vibraciones, «una hoja: lo que falla». Reemplaza el diseño carta vertical de la primera versión.

**Rediseño del 2026-12-21 (pedido del usuario):** «olvida lo de qué falla y por qué; que se señale la condición fuera de rango y observaciones y análisis; que las gráficas muestren los datos y sean más suaves». El usuario eligió:

- **Fuera de rango con las dos marcas**, cada una con su nombre y nunca mezcladas: el valor fuera del criterio de aceptación que declara el informe, y la condición de la contratista distinta de Normal.
- **Observaciones y análisis solo de lo señalado**, con el texto de la contratista; sigue una hoja por motor.
- **Curva suave** en todas las gráficas (informes y app): la línea pasa exactamente por cada medición; no se cambia ni se oculta ningún valor.
- **Ambos informes.** En vibraciones, lo fuera de rango son los puntos en alarma amarilla o peor, con su valor escrito en la gráfica.

**Rediseño del 2026-12-27 (pedido del usuario):** «que los informes de los motores se generen de la misma manera, en cuanto a organización», que el informe del aceite de los transformadores (§10). Se mantiene el contenido del 2026-12-21 (las dos marcas de «Fuera de rango», «Observaciones y análisis» de la contratista y las curvas suaves), ordenado así:

- **Por motor**, como el informe del transformador lo hace para un equipo: primero las **gráficas**, dos por hoja y cada una con un recuadro **«Comentarios»** en blanco para escribir en PowerPoint; luego la **tabla de resumen** con letra grande; al final, el **resumen del motor**.
- **Al final del informe**, el **resumen de la unidad** en dos tablas, como «Fuera del primer nivel» y «En el primer nivel» del transformador: a la izquierda los motores fuera de Normal (eléctricas) o en alarma amarilla o peor (vibraciones), y a la derecha los demás.
- Una sola portada con «Informe de pruebas eléctricas» o «Informe de vibraciones», «Motores de media tensión» y la unidad.

**Simplificación del mismo día (pedido del usuario):** «en la tabla, solo las filas con precaución, observación o fuera del criterio del informe; en observaciones y análisis, una casilla de comentarios, con la opción de generar el informe con comentarios propios o con los de la contratista; quitar la recomendación; la fuente, muy abajo; y las gráficas de tendencia mucho más grandes». Quedó así:

- **Tablas de resumen solo con lo señalado.** Conservan todas sus columnas, pero solo traen los ensayos cuyo grupo la contratista no declara en Normal o cuyo valor sale del criterio de aceptación del informe (`flagged_rows`). En vibraciones, solo los puntos en alarma amarilla o peor; si el informe no trae alarmas, todos, y el título lo dice. Sin nada señalado, una fila lo dice.
- **Tendencias grandes, una por hoja**, con letra de 11 pt en ejes y valores (antes 7) y el recuadro «Comentarios» a la derecha. Las imágenes y los espectros siguen dos por hoja.
- **«Observaciones y análisis»**: por omisión es un recuadro en blanco para escribir; al generar se puede elegir «Con los comentarios de la contratista» (en vibraciones, «Con lo que dice el informe») para transcribir el texto como antes (`comments`: `own` o `contractor`).
- **Sin la recomendación** en el resumen del motor.
- **La fuente** va al pie de la hoja del resumen, en letra pequeña.

**Una hoja por motor en las eléctricas (pedido del usuario el mismo día):** «primero la parte OFF-LINE y luego la ON-LINE; por cada hoja, un solo motor, porque la idea es un informe resumido; en esa misma hoja, las gráficas, la tabla solo con lo señalado y el cuadro de comentarios». Las eléctricas de U1 en Observación o peor (14 motores) quedan en 30 diapositivas. El filtro por criticidad y por motor sigue igual.

**Una hoja por motor también en vibraciones (pedido del usuario el mismo día):** «pasa vibraciones a una hoja por motor». Cada motor queda en una hoja con la tabla de lecturas en alarma, las tendencias y el recuadro de comentarios; los espectros salen del informe y siguen en la vista del motor de la app. Con los datos DEMO quedan 7 diapositivas.

**Otros cambios del mismo día (pedido del usuario):**

- «Quita lo de NO APLICA y NO TEST en los informes de motor»: no se pueden elegir en el filtro (la API responde `422 invalid_levels`) y no aparecen en el resumen final.
- «Cambia “Observaciones y análisis” por “Comentarios”»: el recuadro se llama «Comentarios» y, con el texto de la contratista, «Comentarios de la contratista».
- «Cambia en toda la app “informe” por “generar informe resumen”»: los botones dicen «Generar informe resumen» (unidad, motor y transformador).

## 2. Contenido

### Eléctricas (`backend/app/reports/electrical.py`)

1. **Portada** azul: «Informe de pruebas eléctricas», «Motores de media tensión · OFF-LINE y ON-LINE», la unidad, el alcance, las condiciones incluidas y la fuente.
2. **«Pruebas realizadas»:** qué evalúa cada ensayo, en dos columnas (OFF-LINE y ON-LINE).
3. **Primera parte, OFF-LINE, y segunda parte, ON-LINE** (pedido del usuario el 2026-12-27). Cada parte abre con su portada («Pruebas OFF-LINE · Primera parte · motor detenido») y tiene **una sola hoja por motor** del filtro que ejecutó ese modo. El título de la hoja es el motor y el subtítulo, «PRUEBAS OFF-LINE · 06/10/2026». En la misma hoja:
   - **Arriba a la izquierda, la tabla de ensayos** con sus cinco columnas: zona, ensayo, **criterio de aceptación (informe)**, resultado y **condición (contratista)** por grupo en celdas combinadas. Solo trae los ensayos señalados: los de un grupo que la contratista no declara en Normal (Observación, Precaución o Severo) y los que tienen un valor fuera del criterio de aceptación que el propio informe declara (comparación determinista; el criterio no se inventa). Así quedan las dos marcas, nunca mezcladas: el resultado fuera del criterio va en rojo `#C00000` con «▲», con una nota que aclara que no es una condición, y la condición va con su color. Un valor fuera del criterio en un grupo que la contratista declara Normal se muestra con las dos, sin resolver la diferencia (AGENTS 46). Sin nada señalado, una fila lo dice.
   - **Debajo, las gráficas** de los históricos que trae el anexo del informe, lado a lado: factor de potencia @ 2 kV e índice de polarización en OFF-LINE; Fpp – Δ(dB) del rotor y desbalance de corriente en ON-LINE. Cada una lleva la línea del criterio del informe y, al pie, el último valor y ese criterio. Un histórico con menos de dos valores no se grafica. La tabla tiene prioridad, pero deja a las gráficas al menos 2,2 pulgadas de alto.
   - **A la derecha, «Comentarios»:** por omisión, un recuadro en blanco para escribir. Con la opción «Con los comentarios de la contratista», el recuadro se titula «Comentarios de la contratista» y trae el texto de la contratista de los grupos señalados del modo, entre comillas. Toma primero las frases de sus conclusiones que nombran el grupo y después el análisis de su anexo (`anexos.<grupo>.analisis` o `analisis_tendencia`). Quita las remisiones («Ver anexo…», «Ver gráfica…») y corta en frases completas, unas 360 letras por grupo, sin partir siglas como «D.C.». Si dos grupos comparten las mismas frases, se nombran juntos. Si el informe no trae texto del grupo, lo dice. No incluye la recomendación.
   - **Abajo a la derecha**, la insignia de la **condición global (contratista)**; **al pie**, en letra pequeña, la fuente con las páginas del informe. Cuando el informe se contradice, una línea bajo el subtítulo muestra las dos condiciones.
   - Las imágenes del espectro del informe original (rotor y excentricidad) ya no se incluyen: no caben en la hoja única. Siguen en la vista del motor de la app.
4. **«Resumen · condiciones globales»:** **todos los motores de la unidad**, en dos tablas: «Fuera de Normal según la contratista» (con la columna de contradicción del informe cuando la hay; un motor entra si cualquiera de sus dos condiciones está fuera de Normal) y «Normal según la contratista». Los motores «No test» o «No aplica» no aparecen.

La condición es del **grupo de ensayos** declarado por la contratista: FP, tan δ y Tip-Up comparten una. Por eso «Fuera de rango» nombra el grupo y, aparte, cada valor fuera del criterio, sin culpar a uno solo.

La relación ensayo → valor → criterio → condición es la misma de la vista del motor (`ReportView.tsx`), con los mismos textos de criterio de la columna «Criterio de aceptación». Está copiada en `electrical.py`: si cambia una, hay que cambiar la otra.

Los motores sin ensayos ejecutados en un modo no tienen hoja en esa parte. «No test» y «No aplica» no se filtran ni se listan en el resumen.

### Vibraciones (`backend/app/reports/vibration.py`)

1. **Portada** («Informe de vibraciones»), con el aviso de **datos de demostración** cuando los hay.
2. «Cómo leer este informe»:
   - puntos y direcciones;
   - los colores son la alarma del software, y la ISO 20816-3 queda sin criterio aprobado (AGENTS 43);
   - qué trae cada motor y la leyenda de colores.
3. **Una sola hoja por motor del filtro** (pedido del usuario el 2026-12-27). El título es el motor y el subtítulo, «INFORME DEL 06/10/2026». En la misma hoja:
   - **Arriba a la izquierda, la tabla de lecturas** (−2, −1, última, % y la alarma escrita) con los colores de alarma, solo de los puntos en alarma amarilla o peor. Si el informe no trae alarmas, trae todas las lecturas y el título lo dice. Sin nada señalado, una fila lo dice.
   - **Debajo, las tendencias** de hasta cuatro puntos, en cuadrícula de 2 × 2. H en azul, V en gris y A en azul oscuro; el relleno de cada marcador es el color de alarma, y la última lectura en alarma amarilla o peor lleva su valor. Una sola leyenda para las cuatro.
   - **A la derecha, «Comentarios»:** por omisión, un recuadro en blanco. Con «Con lo que dice el informe», dice que el informe de vibraciones no trae análisis escrito y agrega los hallazgos eléctricos fuera de Normal con la condición declarada por la contratista.
   - Abajo a la derecha, la insignia de la **alarma máxima (software)**; al pie, la fuente en letra pequeña.
   - Los espectros ya no van en el informe: no caben en la hoja única. Siguen en la vista del motor de la app.
4. **«Resumen · condiciones globales»:** todos los motores de la unidad con lecturas, en dos tablas («En alarma amarilla o peor» y «En alarma verde o sin alarma»), con su alarma máxima, el punto más alto y la fecha.

**Cambios respecto de la primera versión:** antes se mostraban los 12 espectros de cada motor; desde el 2026-12-11, solo los dos más críticos, y desde el 2026-12-27, ninguno (una hoja por motor). Todos siguen en la vista del motor de la app.

### Flexibilidad para ADASH DDS

El generador de vibraciones lee el **modelo interno** (`vibration_report_machines.data`: `puntos` y `espectros`), no un formato de archivo. El futuro lector del CSV exportado de ADASH DDS (o del PDF «Informe básico») solo debe llenar ese modelo.

Todo campo se normaliza al leerlo, de modo que el informe no falla con datos incompletos (probado en `test_vibration_builder_tolerates_csv_like_data`):

- `alarmas` ausentes o vacías: el motor queda «sin alarma».
- `valores` ausentes, cortos o con texto: se muestran como «—».
- Otros puntos (5, 6…): van al grupo «Otros puntos».
- Varios parámetros por punto (VEL RMS, ACC…): todos van a la tabla; las tendencias de la hoja usan el parámetro más frecuente.
- Unidad y parámetro: se toman de los datos.

**Pendiente para el CSV:** el modelo solo admite `source` = `pdf` o `demo`. Un CSV exigirá una migración que agregue `csv`.

## 3. Identidad visual

- **Tipografía:** Urbanist en todo el texto y Arial en las gráficas (AGENTS 24).
- **Colores:** paleta GECELCA. Precaución en amarillo `#FFC20E` y Severo en rojo `#D62828` (AGENTS 45). El naranja de la alarma es la mezcla de ambos, `#EB751B`, igual que en la app. El nombre del estado siempre va escrito.
- **Logo:** solo el isotipo «G» blanco entregado por el usuario, copiado sin cambios en `backend/app/reports/assets/`. Los grafismos de olas no se dibujan porque no hay recursos oficiales (AGENTS 25). Cuando lleguen los logotipos horizontales, se reemplaza el isotipo.
- **Edición:** las gráficas son nativas de PowerPoint, así que sus datos se editan desde el propio PowerPoint.
- **Gráficas:** línea suavizada de PowerPoint, que pasa por cada punto; las líneas de criterio siguen rectas. Las tendencias eléctricas escriben el valor de cada punto (número vivo de la gráfica: cambia si se editan los datos). Las de vibraciones lo escriben solo en la última lectura si está en alarma amarilla o peor, para no tapar la hoja.
- **Maquetación:** hojas con posiciones fijas (`backend/app/reports/slides.py`). El texto se ajusta al recuadro: baja la letra hasta un mínimo y, si aun así no cabe, se corta en una frase completa con «…». Las filas de tabla se estiman con su número de líneas; una celda vacía no hereda los 18 pt por defecto de PowerPoint.
- **Tipografía en otros equipos:** Urbanist no va incrustada en el archivo. Para editar o presentar en un equipo sin ella, instálela (es gratuita, Google Fonts) o incrústela desde PowerPoint (Archivo → Opciones → Guardar → Incrustar fuentes); si no, PowerPoint la sustituye y la maquetación cambia.

## 4. Contradicciones del informe de origen

Si el informe de la contratista declara para un motor una condición global en la sección 8 y otra en el listado 7.1 (`data.discrepancias`, campo `condicion_global`), el motor:

- entra en el filtro por **cualquiera de las dos**;
- muestra ambas en la tabla de condiciones y en su página, con su fuente.

No se resuelve automáticamente (AGENTS 46): se corrige con el candado del motor. Ejemplos reales, U1 2026: la bomba de circulación B está en Normal en la sección 8 y en Precaución en el listado 7.1; el pulverizador C, en Observación y en Normal. Desde el 2026-12-11 ya no se marca como contradicción que un ensayo esté peor que la condición global: el informe lo declara así.

Los motores van en el orden del listado 7.1 del informe, también en el resumen de condiciones globales y en las hojas por motor.

## 5. API

| Método y ruta | Qué hace |
|---|---|
| `GET /units/{codigo}/generated-reports/candidates?kind=electrical\|vibration[&report_id=]` | Motores disponibles con su criticidad y `conflict_level`; campañas eléctricas |
| `POST /units/{codigo}/generated-reports/electrical` | Cuerpo `{asset_ids?, levels?, report_id?, comments?}`. Devuelve el `.pptx` |
| `POST /units/{codigo}/generated-reports/vibration` | Cuerpo `{asset_ids?, levels?, comments?}`. Devuelve el `.pptx` |

Campos ausentes = sin filtro (toda la unidad, todas las criticidades). `comments`: `own` (por omisión, recuadro «Comentarios» en blanco) o `contractor` (texto de la contratista); queda en la auditoría. Una lista **vacía** es un error, no «todo». Criticidades eléctricas válidas: `NORMAL`, `OBSERVACION`, `PRECAUCION`, `SEVERO`; desde el 2026-12-27 `NO TEST` y `NO APLICA` dan `422 invalid_levels`.

Errores:
- `422 empty_selection`: ningún motor cumple el filtro.
- `422 invalid_levels`: criticidad no válida o lista vacía.
- `422 invalid_assets`: el motor no existe, es de otra unidad o la lista está vacía.
- `404 unit_not_found`: la unidad no existe.
- `404 report_not_found`: la campaña no existe en esa unidad.

Cada generación queda en la auditoría (`generated_report`, con los motores incluidos, las criticidades y la campaña).

El nombre del archivo quita los caracteres que Windows no admite (`< > : " / \ | ? *`) y lleva el nombre del motor solo cuando se pidió un único motor.

## 6. Interfaz

- **Página de la unidad:** botón «Generar informe resumen». Abre un diálogo con tipo, campaña (eléctricas), criticidad con conteos (incluidos los «+ N por contradicción"), «Comentarios» («Con comentarios propios (recuadro en blanco)», marcada por omisión, o «Con los comentarios de la contratista»), alcance y el número de motores que se incluirán.
- **Páginas de pruebas eléctricas y de vibraciones del motor:** botón «Generar informe resumen de este motor», que abre el mismo diálogo con el motor ya elegido.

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

- **Backend:** `tests/test_generated_reports.py`, 13 pruebas. Cubre:
  - la tabla solo con lo señalado, con las dos marcas (▲ y condición), y el recuadro «Comentarios» en blanco por omisión («Comentarios de la contratista» solo con `comments: contractor`, sin la recomendación);
  - candidatos y filtro por criticidad con contradicción;
  - el orden de las hojas: en eléctricas, primera parte OFF-LINE y segunda ON-LINE con una hoja por motor; en vibraciones, una hoja por motor y el resumen final;
  - las dos marcas por separado (también un valor fuera del criterio con condición Normal) y los comentarios de la contratista solo de lo señalado y sin remisiones;
  - «No test» rechazado como criticidad (`422`) y ausente del informe;
  - la columna de criterio y el «▲» del resultado fuera de él;
  - informe de un motor, alcances inválidos y listas vacías;
  - formato 16:9, tipografía y 4 tendencias por motor en vibraciones, sin lecturas en verde en la tabla;
  - auditoría y nombre de archivo;
  - datos límite eléctricos y datos tipo CSV de ADASH (sin alarmas).
- **Revisión visual:** los dos informes de U1 se exportaron a PDF con PowerPoint y se revisaron página por página, sin solapes de texto (eléctricas: 52 diapositivas para 23 motores; vibraciones: 7). El 2026-12-21 se exportaron a imagen las hojas del rediseño (eléctricas de U1 en Observación o peor: 34 diapositivas; vibraciones: 7). El 2026-12-27 se exportaron a imagen las hojas de la nueva organización (eléctricas de U1 en Observación o peor: 71 diapositivas; vibraciones DEMO: 19), sin solapes; y, tras la simplificación, las de 95 y 25 diapositivas; por último, las eléctricas con una hoja por motor (30 diapositivas), con comentarios propios y con los de la contratista, y las vibraciones DEMO con una hoja por motor (7 diapositivas).
- **Frontend:** `tests/unit/generateReport.test.tsx`, 5 pruebas. Cubre:
  - conteos, incluido «+ N por contradicción», y filtro;
  - botón deshabilitado, cuerpo del pedido y descarga;
  - error del servidor y campaña elegida;
  - cambio a vibraciones y apertura desde un motor.

## 10. Informe del aceite de los transformadores auxiliares (2026-12-22)

Pedido del usuario: «generar informes automáticos de los transformadores auxiliares: un informe completo, o elegir las variables y generar un informe sencillo; mantener la estética y la simplicidad; un resumen de todo». El usuario eligió **PowerPoint** y que el informe **señale el nivel del libro** (ADR-027 §9, cambio de la regla 48).

- **Dónde:** botón «Generar informe resumen» en la cabecera de la página del transformador. La ventana tiene tres pasos numerados: «¿Qué informe quiere?» (completo o elegir variables, por grupos, con «Marcar todo el grupo»), «¿Qué años?» (desde–hasta) y «Descargue el informe».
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
