# ADR-027: Hoja de vida de los transformadores auxiliares

**Estado:** aceptada (2026-12-20)

**Contexto de decisión:** el usuario pidió integrar a la aplicación las hojas de vida del aceite de los transformadores auxiliares de U1 y U2. Son libros de Excel con una hoja por parámetro, gráficas, comentarios, criterios y datos de placa desde 1996. La interacción pedida es «como en los motores»:

- historial por año, seleccionable;
- una pestaña por hoja del libro, con tendencias, gráficas, tablas y comentarios desplegables y manipulables;
- una opción para **añadir a mano** los datos de pruebas nuevas: primero la fecha, y después la aplicación pregunta dato por dato.

**Relacionada con:** `docs/modules/TRANSFORMER_HISTORY.md`; reglas 6, 8, 11, 12, 35, 43 y 45 de AGENTS.

## Decisión

1. **Entidad propia, separada de los motores.** Tablas nuevas (migración `0013_transformers`):
   - `transformers`: uno por unidad, `TX-AUX-U1` y `TX-AUX-U2`. Guarda la placa y los criterios transcritos.
   - `transformer_imports`: libro original con SHA-256.
   - `transformer_samples`: una muestra de aceite por fecha.
   - `transformer_values`: un valor por parámetro.

   El inventario de motores no cambia.
2. **Lista cerrada de parámetros** (`transformer_catalog.py`):
   - las hojas existentes en los dos libros: fisicoquímico (9), gases (6), y las relaciones de Rogers (3 + diagnóstico) y Dornenburg (4 + diagnóstico);
   - una hoja que no esté en el catálogo se informa como aviso y no se lee.
3. **Importación del libro `.xlsx`, transcrita:**
   - El original se guarda íntegro (regla 6); un `.xls` antiguo se rechaza con la indicación de guardarlo como `.xlsx`.
   - Cada valor cita su hoja y celda (`Hoja!B47`). Se conserva el texto informado («<0,02», «>1960»).
   - Los comentarios de celda pasan a nota, y los bloques «COMENTARIOS» quedan por pestaña.
   - Volver a importar reemplaza las muestras del libro anterior y conserva las digitadas.
   - El mismo archivo no se repite (409).
4. **Captura manual permitida para transformadores (decisión del usuario del 2026-12-20).** La regla 35 sigue vigente para las pruebas eléctricas y la documentación de los motores; esta es una excepción solo para la hoja de vida del aceite.
   - El asistente pide la fecha (no futura) y el informe, y luego cada parámetro de entrada. Cada dato se puede omitir.
   - Valores negativos rechazados; se puede dejar el resultado como texto y una nota.
   - La muestra queda marcada «Digitada» y en la auditoría.
   - Solo una muestra digitada se puede eliminar; las del libro, no (409).
5. **Relaciones calculadas sin diagnóstico.**
   - Las relaciones de Rogers y Dornenburg de una muestra digitada se calculan con sus gases, citando «calculado: CH₄/H₂».
   - Si el denominador es 0, el resultado queda como «No calculable».
   - **No se emite diagnóstico** de Rogers ni de Dornenburg, ni condición alguna: no hay regla aprobada (regla 43). El diagnóstico que trae el libro se muestra transcrito.
6. **Criterios de aceptabilidad:** se transcriben de la hoja «Inicio» y se muestran con su fuente. No se dibujan como umbrales en las gráficas (regla 11). Desde el 2026-12-22 sí se usan para **señalar el nivel** de cada dato (§9); siguen sin producir diagnóstico ni condición.

7. **Un color propio por variable (decisión del usuario del 2026-12-20; excepción a la regla 45).**
   - El usuario pidió que cada gráfica se distinga con un color representativo de su variable. La paleta GECELCA solo deja cuatro colores de línea legibles, y hay 22 variables; el usuario eligió la paleta ampliada en lugar de repetir colores.
   - Los colores salen de la paleta categórica validada de la skill dataviz (azul, naranja, aqua, magenta, verde, violeta), más azul marino GECELCA (#002F6D), gris GECELCA (#7F7F7F) y café. Cada uno tiene un tono para el tema claro y otro para el oscuro.
   - Asignación (`PARAM_COLORS` en `frontend/src/features/transformers/format.ts`):
     - **Aceite:** rigidez azul, agua aqua, neutralización naranja, gravedad gris, tensión interfacial violeta, agua en papel magenta, índice de calidad café, fp 100 °C azul marino, fp 25 °C verde.
     - **Gases:** H₂ azul, CO naranja, CH₄ aqua, C₂H₄ violeta, C₂H₆ magenta, C₂H₂ verde.
     - **Rogers:** CH₄/H₂ aqua, C₂H₄/C₂H₆ violeta, C₂H₂/C₂H₄ verde.
     - **Dornenburg:** CH₄/H₂ aqua, C₂H₂/C₂H₄ azul, C₂H₆/C₂H₂ verde, C₂H₂/CH₄ violeta.
   - El orden de cada grupo se buscó con el validador de la skill para que dos tarjetas o gráficas vecinas se distingan con visión normal y con daltonismo, en ambos temas (separación mínima ΔE 10,1).
   - **Rojo y amarillo no se usan:** siguen reservados para los estados (regla 45).
   - El color nunca es la única identificación: cada gráfica lleva el nombre de su variable.
   - La excepción vale solo para las gráficas de los transformadores. El resto de la aplicación sigue con la paleta GECELCA.

8. **Comentarios por tema (pedido del usuario del 2026-12-20).**
   - Bajo cada gráfica hay un hilo de comentarios, como en YouTube: el usuario digita la fecha, escribe y pulsa «Comentar». Reemplaza el desplegable «Ver los comentarios».
   - Los comentarios escritos en la aplicación se guardan en `transformer_comments` (tema = hoja del libro, fecha digitada, texto, autor) y **se pueden eliminar**. Crear y eliminar quedan en la auditoría.
   - **Los comentarios del Excel se copian como comentarios normales** (decisión del usuario del 2026-12-20, que reemplaza mostrarlos aparte con la marca «Del Excel»): al importar el libro, cada nota de celda pasa al tema de su hoja con la fecha de su muestra (en las hojas con varias relaciones, con el nombre de la relación delante), y cada texto del área de comentarios de una hoja, con la fecha de la importación. Quedan a nombre de quien importa y se pueden eliminar. Un comentario igual (tema, fecha y texto) no se repite al volver a importar; uno eliminado sí vuelve si se importa otra vez el libro. El libro original y las notas de cada valor (`transformer_values.note`, visibles en la gráfica y la tabla) no cambian.
   - Los 23 comentarios de los libros ya cargados (U1: 11, U2: 12) se copiaron una vez en la base local (auditoría `workbook_comments_copied`; respaldo `gemelo.backup-pre-comentarios-excel.db`).
   - Las notas digitadas con una prueba manual también se muestran; se eliminan con su prueba.

9. **Nivel del criterio del libro (decisión del usuario del 2026-12-22, que reemplaza «no se usan para calificar» de §6).**
   - El usuario pidió que la franja «Últimos 5 datos» señale el nivel de cada valor según la tabla de criterios, con colores por gravedad, y que el informe en PowerPoint lo señale también.
   - Regla (`frontend/src/features/transformers/bookLevel.ts` y `backend/app/reports/transformer.py`, idénticas): el valor se ubica en el rango que escribe el libro, sin cambiar sus cifras. **Verde** el primer nivel («Aceptable», «Satisfactorio»), **rojo** el último («Inaceptable», «Desc. excesiva») y **naranja** los intermedios («Cuestionable», «Sobre lo normal», «Alta desc.»). Son los colores de estado de la aplicación: letra negra sobre naranja (regla 45).
   - El nombre del nivel va siempre escrito, con «según el libro»: **no es una condición del transformador ni un diagnóstico**.
   - El libro deja huecos entre niveles («<100» y «101 - 700»; «<27,9» y «[ 28 , 32 )»): un valor en un hueco queda «No cae en ningún rango del libro», sin color. Si cayera en dos rangos, se dice así. Nadie elige el nivel en esos casos (regla 46).
   - Un resultado informado como cota («<11,3») solo recibe nivel si toda la cota cae en el mismo nivel.
   - Las relaciones de Rogers y Dornenburg no tienen criterio en el libro: no llevan nivel.
   - El libro abrevia dos niveles de los gases («Alta desc.», «Desc. excesiva»); a pedido del usuario se muestran completos («Alta descomposición», «Descomposición excesiva»). Los datos guardan el texto del libro.

10. **Informe del aceite en PowerPoint (pedido del usuario del 2026-12-22).** Botón «Generar informe» en la página del transformador: informe completo (todas las variables) o solo las variables elegidas, en los años elegidos. Es un resumen de todo: placa; por grupo, las gráficas con un recuadro para comentarios y su tabla de último valor con su nivel (§9); y un resumen final de lo que está dentro y fuera del primer nivel del libro. Detalle en `docs/modules/GENERATED_REPORTS.md`.

11. **Análisis de furanos (decisión del usuario del 2026-12-27; excepción a «solo lo que tiene la hoja de vida»).** **Oculto desde el 2026-12-28 (decisión del usuario):** el análisis de furanos no se muestra en la hoja de vida, en «Añadir prueba», en «Automático con IA» ni en el informe del aceite. Se oculta con `SHOW_FURANS = false` en `frontend/src/features/transformers/visibility.ts`; el servidor, el cálculo de Chendong y los datos se conservan, y basta poner `true` para volver a mostrarlo. El libro no trae furanos; la sección «Análisis de furanos» los recibe digitados desde el informe del laboratorio (regla 48 permite la captura manual aquí).
   - **Compuestos:** los cinco que miden IEC 61198:1993 (*Mineral insulating oils – Methods for the determination of 2-furfural and related compounds*) y ASTM D5837-15 (reaprobada en 2023), por HPLC: 2-FAL, 5-HMF, 2-FOL, 2-ACF y 5-MEF. Todos son opcionales, porque el usuario aún no sabe cuáles reporta el laboratorio. **Unidad: ppb (µg/kg)**, elegida por el usuario.
   - **Calculados al guardar la muestra** (como las relaciones de gases, con `source_ref` «calculado: …»): «Furanos totales», la suma de los compuestos con número (solo si hay dos o más), y el **DP estimado del papel** con la ecuación de Chendong, DP = (1,51 − log₁₀ 2-FAL [mg/kg]) / 0,0035, con el 2-FAL convertido de ppb a mg/kg (÷ 1000). La forma y las unidades se tomaron de *Energies* 2025, 18(22), 5990 (doi:10.3390/en18225990), y se comprobaron con su dato de validación: 5,315 mg/kg → DP 224. No se leyó el artículo original de Chendong (1991). Si el 2-FAL es 0 o viene como cota («< 10»), el DP queda «No calculable».
   - **Es una estimación, no una condición ni un diagnóstico (reglas 18 y 43):** no se colorea, no lleva umbrales (no hay criterio aprobado) y no participa en ninguna condición. La pantalla explica su validez: vale para papel kraft común, no para papel mejorado térmicamente, y deja de valer tras un cambio o una regeneración del aceite.
   - Los furanos entran al informe en PowerPoint como un grupo más («Análisis de furanos»), con sus gráficas y su tabla, sin nivel.
   - Sin migración: los valores usan la tabla genérica `transformer_values`.
12. **Extracción con IA externa (EXPERIMENTAL, pedido del usuario del 2026-12-27; solo transformadores).** Se elige en «Añadir prueba», que pregunta «Manual» o «Automático con IA» (el usuario pidió no llamarlo «experimental» en pantalla). «Importar hoja de vida (Excel)» pasó a Configuración. La aplicación **no llama a ninguna IA**: genera un `.txt` de instrucciones para ese transformador (catálogo cerrado de datos digitables con unidad, sinónimos seguros, conversiones exactas permitidas, reglas de transcripción, formato «EXTRACCION-TRAFOS v1» y plan B si la IA no puede crear el `.md`: texto para pegar, recomendar ChatGPT, Claude o Gemini, o tabla para digitar a mano con «Añadir prueba»). El usuario lleva el `.txt` y los informes a la IA que elija y sube (o pega) el `.md` devuelto.
   - **Lo leído es un borrador (regla 8):** la aplicación muestra cada muestra con sus datos, unidad, página y dato original, y marca lo que no se guarda (clave desconocida, dato calculado por la app, número inválido, unidad distinta, sin valor). Solo se guardan las muestras que el usuario marca; las de fecha ya registrada salen sin marcar.
   - No convierte unidades: un valor con unidad distinta de la del catálogo no se guarda. «< X» y «ND» se guardan como texto.
   - Cada muestra guardada lo dice en su comentario («Datos extraídos con IA externa … revisados en la aplicación») y cada valor lleva su página y el dato original en la nota.
   - Los informes salen a un servicio externo: el diálogo advierte que solo se haga si la política de GECELCA lo permite (regla 17). La regla 41 no cambia: el backend no usa esta vía.

## Consecuencias

- La U1 venía en `.xls`. La copia «actualizado 2025» se guardó también como `.xlsx` para importarla; el original no se modificó.
- Si la empresa decide reglas de diagnóstico o de condición para el aceite, necesitan su propio ADR con norma, edición, cláusula y aprobador.
- Las gráficas usan la paleta GECELCA y Arial, y ofrecen escala logarítmica para las relaciones. En esa escala los valores iguales a 0 no se dibujan, y la gráfica lo avisa.
