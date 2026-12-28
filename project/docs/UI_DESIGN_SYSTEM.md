# Sistema visual y experiencia de usuario — GECELCA Brand Spec 1.0

**Estado:** aprobado como guía visual del proyecto por el usuario el 2026-10-30.  
**Fuente:** especificación JSON de identidad visual derivada de `Presentacion_GECELCA_2026.pptx`, suministrada en la conversación.  
**Ámbito:** interfaz del Gemelo Digital Inteligente de Motores de Media Tensión de Termoguajira.

> Esta especificación reemplaza las indicaciones visuales anteriores de estilo minimalista sin grafismos, la paleta incompleta y la selección Urbanist/Aptos. En caso de contradicción visual, este documento es la fuente de verdad.

## 1. Alcance y separación de contenido

Se adopta la identidad visual GECELCA descrita aquí: paleta, tipografía, logotipos, grafismos, componentes, temas, layout, responsive, accesibilidad y comportamiento.

**No se trasladan al Gemelo Digital los módulos de contenido de la aplicación diferente "Medidas de Generación"** que aparecen en el JSON de referencia (medidas por transformador, comparativas BRUTA/NETA, glosario de 27 términos ni termografías de transformadores). El producto sigue siendo el sistema de gestión de condición de motores de media tensión definido en `spec.md`.

El campo `formato_entrega: un solo archivo .html autocontenido` describe un formato de entrega para una maqueta HTML autónoma y no reemplaza la arquitectura SDD ya aprobada para el producto: React + TypeScript + Vite en frontend y FastAPI en backend. El sistema real seguirá modular. Una maqueta autocontenida puede elaborarse por separado si se solicita expresamente.

## 2. Dirección visual

La aplicación debe reconocerse como una pieza corporativa GECELCA: institucional, energética, técnica y clara. Debe ser moderna y visualmente rica, sin caer en saturación.

- Predominio de azul corporativo y verde.
- Superficies claras u oscuras con jerarquía visible.
- Encabezados azules, menú lateral azul oscuro, tarjetas, tablas con cabeceras jerarquizadas, pestañas tipo píldora, chips y grafismos corporativos discretos.
- Se permite el degradado azul oscuro especificado para el menú lateral. No añadir degradados llamativos, neón ni efectos decorativos ajenos a la guía.
- Sombras suaves y bordes redondeados según los tokens de componentes.
- No colocar grafismos sobre tablas, gráficas ni textos largos.
- Un máximo de un grafismo grande por pantalla.
- La lectura de información eléctrica y de mantenimiento siempre prevalece sobre la decoración.

## 3. Tipografía

### 3.1 Fuente de interfaz

- Fuente principal única: **Urbanist**.
- Carga web de referencia: `https://fonts.googleapis.com/css2?family=Urbanist:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,600&display=swap`.
- Fallback: `system-ui, -apple-system, 'Segoe UI', Arial, sans-serif`.
- No ofrecer selector Aptos: la especificación GECELCA 1.0 indica que no se deben usar fuentes distintas a Urbanist.
- Para despliegue corporativo, preferir servir Urbanist localmente desde un recurso autorizado/licenciado para no depender de Google Fonts ni de Internet.
- Estilos permitidos: regular, cursiva, bold, subrayado y tachado.

### 3.2 Escala web

| Elemento | Regla |
|---|---|
| Título principal | `clamp(24px, 3.4vw, 34px)`, peso 800, mayúsculas cuando sea título de pantalla |
| Título secundario | `clamp(18px, 2.4vw, 24px)`, peso 700, mayúsculas |
| Texto de cuerpo | 15–16px, peso 500 |
| Etiquetas/notas | mínimo 12px, peso 600 |
| Texto largo | legible, no menor de 12px |
| Etiquetas de gráficas | Arial, por legibilidad de ejes, leyendas y valores |

Los tamaños de presentación en puntos del JSON se usan como referencia; la interfaz web aplica la escala responsive de la tabla anterior.

## 4. Paleta corporativa y semántica

### 4.1 Colores corporativos

| Token | HEX | Uso |
|---|---|---|
| Azul principal | `#0050B6` | Marca dominante, encabezados, botones primarios, franjas, separadores y cabeceras de tabla |
| Verde | `#00A54E` | Acento, estados positivos, éxitos y acciones destacadas |
| Azul oscuro | `#002F6D` | Menú lateral, cabeceras de tabla, textos sobre fondos claros y degradado institucional |
| Azul claro | `#91D9EA` | Apoyo en gráficas y resaltes suaves; nunca texto sobre blanco |
| Gris corporativo | `#7F7F7F` | Texto secundario, pies e iconos inactivos |
| Gris claro | `#D9D9D9` | Bordes, divisores, barras vacías y filas alternas |
| Negro | `#000000` | Texto destacado y alto contraste |
| Blanco | `#FFFFFF` | Superficies claras y texto sobre azul |

Se resuelve el valor previamente incompleto `#002F6`: el código confirmado por el JSON es **`#002F6D`**.

### 4.2 Colores semánticos

| Estado | HEX | Uso y restricción |
|---|---|---|
| Éxito | `#00A54E` | Resultados positivos |
| Alerta/pérdida/crítico | `#C00000` | Único color añadido fuera de la paleta; solo pérdidas, Tmax y valores críticos |
| Información | `#0050B6` | Mensajes informativos |
| Neutro | `#7F7F7F` | Estados neutros |

El color no será el único medio para comunicar una condición: acompañarlo con etiqueta, texto o icono.

### 4.3 Estados de condición de las pruebas eléctricas (2026-11-09)

El usuario indicó usar solo colores de la paleta GECELCA. Los niveles del contrato de informes eléctricos se muestran así:

| Nivel | Fondo | Texto |
|---|---|---|
| Normal | `#00A54E` | Blanco |
| Observación | `#0050B6` | Blanco |
| Precaución | `#002F6D` | Blanco |
| Severo | `#C00000` | Blanco |
| No aplica, no test, sin criterio aprobado | `#D9D9D9` | Oscuro |

- La línea de criterio de las gráficas usa `#C00000`.
- No se usan amarillos, naranjas ni otros rojos, aunque aparezcan en la guía `docs/reference/informe_motor_u1.guia-visual.html`.
- El color de «Precaución» fue confirmado por el usuario el 2026-11-09. Como dos niveles son azules, el nombre del nivel va siempre escrito.
- Composición de las vistas: `docs/modules/ELECTRICAL_REPORT_IMPORT.md` §7.

### 4.3 Reglas de contraste

- Cumplir WCAG AA: 4.5:1 para texto normal y 3:1 para texto grande y componentes/indicadores aplicables.
- Nunca utilizar texto azul claro `#91D9EA` sobre blanco.
- Nunca utilizar texto gris claro `#D9D9D9` sobre blanco.
- En fondos verdes, comprobar el contraste del texto; usar la combinación blanca/negra que cumpla AA.
- Mantener el azul corporativo idéntico en tema claro y oscuro.

## 5. Fondos y temas

### Tema claro

- Fondo: `#F4F7FB`.
- Tarjeta: `#FFFFFF`.
- Texto: `#0B1B2B`.
- Texto suave: `#4A5A6A`.
- Línea: `#E1E7EF`.

### Tema oscuro

- Fondo: `#08101F`.
- Tarjeta: `#101E33`.
- Texto: `#EAF1FB`.
- Texto suave: `#9FB2C8`.
- Línea: `#1E3049`.

### Comportamiento

- Preferencia predeterminada automática según `prefers-color-scheme`.
- Mantener controles para cambiar explícitamente entre Automático, Claro y Oscuro; persistir la selección explícita.
- El azul de marca no cambia entre temas.
- No invertir ni modificar logotipos, documentos, fotografías, imágenes térmicas ni el renderizado de PDF.js al cambiar tema.

## 6. Logotipos corporativos

La guía identifica estas variantes, que deben corresponder a PNG originales aportados por el usuario/empresa:

| ID de referencia | Descripción | Uso |
|---|---|---|
| `logo_horizontal_azul` | Logotipo GECELCA azul sobre fondo blanco | Encabezados sobre fondo claro |
| `logo_horizontal_blanco` | Logotipo blanco sobre azul `#0050B6` | Portada, carga y cierre |
| `isotipo_G_color` | Isotipo G azul con detalle verde | Favicon, app y menú lateral sobre claro |
| `isotipo_G_gris` | Isotipo G gris | Marca de agua/monocromático |
| `isotipo_G_sobre_verde` | Isotipo blanco sobre cuadro verde | Avatar y botones destacados |
| `isotipo_G_sobre_azul` | Isotipo blanco sobre cuadro azul | Ícono de app y encabezado móvil |

Reglas:
- No deformar, rotar, recolorear ni añadir sombras al logo.
- Conservar proporción, transparencia y píxeles originales.
- Respetar un margen de seguridad equivalente a la altura de la letra G.
- Usar logos solo sobre fondos de la paleta; no sobre fotografías recargadas sin capa sólida.
- Menú lateral y barra superior móvil: usar isotipo G blanco sobre azul.
- En encabezados claros: usar logo horizontal azul.
- En fondos azules: usar logo horizontal blanco.
- Rutas: `frontend/public/assets/branding/`. Configurar nombres reales cuando lleguen los PNG; no asumirlos.
- Si todavía no existen los archivos, usar un placeholder neutro con el nombre del producto, no redibujar el logo.
- **Logo de la aplicación** (decisión del usuario del 2026-12-26): dibujo propio del Gemelo Digital, distinto del logo de GECELCA, en `frontend/public/assets/app/`. Se usa en la cabecera del inicio, en la pestaña del navegador (favicon) y en el acceso directo de Windows (`gemelo-digital.ico`). El menú lateral y la cabecera móvil siguen con el isotipo «G» blanco de GECELCA (el usuario lo probó con el logo nuevo y pidió dejar el de GECELCA, 2026-12-26).
- El PPTX citado en la referencia no está incluido por ahora; no extraer ni recrear los grafismos hasta disponer del archivo/PNG autorizado.

## 7. Grafismos corporativos

Patrón de arcos escalonados/olas y la G repetida, usando azul, verde y gris.

Usos permitidos:
- Fondo translúcido en esquina inferior derecha de portada o separador, opacidad 12–18%.
- Espacios vacíos de bienvenida y estados vacíos.
- Separadores numerados con fondo azul principal, número blanco bold e isotipo G translúcido.

Restricciones:
- Decorativos únicamente; nunca sobre tablas, gráficas o textos largos.
- Máximo un grafismo grande por pantalla.
- No inventar el arte final: utilizar recortes autorizados del PPTX/PNG una vez proporcionados.

## 8. Estructura visual de pantallas

### Portada/inicio

- Fondo `#0050B6` con olas corporativas translúcidas.
- Logo horizontal blanco arriba a la izquierda.
- Título blanco, bold y en mayúsculas.
- Subtítulo blanco regular.
- En la app, la portada da acceso al contexto funcional del Gemelo Digital; no debe cambiar el nombre de la aplicación a "Medidas de Generación".

### Patrones de navegación (FR-12 y FR-13, 2026-11-09)

- **Selección de unidad:** dos recuadros con el degradado azul del menú lateral; código «U1» o «U2» en Urbanist ExtraBold de 5 a 9 rem, nombre y cantidad real de motores. Una columna en móvil.
- **Cuadrícula de motores:** tres columnas en escritorio, dos hasta 900 px y una hasta 560 px. Recuadro blanco con borde superior azul `#0050B6` y solo el nombre del motor; los retirados en gris neutro.
- **Opciones del motor y categorías de pruebas:** tarjetas grandes con icono en círculo azul claro, título, descripción y conteo.
- **Zona de arrastrar y soltar:** borde discontinuo; al arrastrar, borde azul y fondo informativo. Siempre lleva el botón «Seleccionar desde el equipo» (44 px mínimo, accesible por teclado).
- **Alternancia documento ↔ datos:** pestañas tipo píldora del sistema («Documento original» | «Datos en tabla»). Las tablas usan la cabecera `#002F6D`.

### Encabezado de contenido

- Franja superior azul `#0050B6`.
- Lema en blanco: **“Energía que Sostiene lo que Somos”**.
- Título de página negro, bold, mayúsculas y alineado a la izquierda.

### Separadores

- Fondo azul principal.
- Numeración grande (01, 02, …) blanca y bold.
- Nombre de sección blanco.
- Isotipo G grande translúcido.

### Pie de página

- Izquierda: contexto de unidad/activo en gris corporativo bold.
- Derecha: fecha en gris corporativo.

La estructura concreta del producto tendrá las secciones de motores, DATA_MOTOR, PRUEBA_MOTOR, tendencias, historial, documentos y análisis definidas en `spec.md`; las pantallas de consumo por transformador del JSON de referencia no se importan.

## 9. Gráficas y visualización de datos

- Fuente Arial para ejes, valores y leyendas.
- Sin efectos 3D.
- Título claro por gráfica y leyenda debajo.
- Si la gráfica es sencilla, colocarla centrada en el contenido.
- Orden de series preferido: `#0050B6`, `#00A54E`, `#002F6D`, `#91D9EA`, `#7F7F7F`, `#D9D9D9`.
- Se puede ampliar a la paleta completa si hay más de seis series, manteniendo contraste.
- Tipos contemplados en la guía: barras horizontales agrupadas, cascada/columnas flotantes y circular. Para tendencias de motores se podrán usar series temporales y espectros según los requisitos funcionales, manteniendo la paleta y reglas de legibilidad.

## 10. Sistema de componentes

| Componente | Especificación |
|---|---|
| Tarjeta | Radio 16px |
| Botón | Radio 12px |
| Chip | Radio tipo píldora, 100px |
| Tabla | Radio 14px |
| Sombra | `0 1px 2px rgba(6,30,60,.04), 0 8px 24px -12px rgba(6,30,60,.16)` |
| Espaciado base | 4px |
| Botón primario | Fondo `#0050B6`, texto blanco bold; hover `#002F6D` |
| Botón secundario | Borde/texto `#0050B6`, fondo transparente |
| Botón acento | Fondo `#00A54E`, texto blanco si contraste AA |
| Área mínima táctil | 44px |
| Tabla cabecera grupo | Fondo `#002F6D`, texto blanco bold |
| Tabla subcabecera | Azul principal al 9% de opacidad, texto oscuro bold |
| Columna de fase/clave | Texto `#0050B6` bold, fondo azul al 5% |
| Filas | Líneas finas y hover suave; alternas pueden usar gris claro |
| Totales positivos | Verde bold sobre verde al 8% |
| Pestañas | Selector tipo píldora sobre gris claro; activa blanca con texto azul |
| Resultado bueno | Píldora verde y texto blanco, sujeto a contraste |
| Resultado malo | Píldora `#C00000` y texto blanco |
| Modal/lightbox | Fondo oscuro translúcido con desenfoque moderado, cierre visible y tecla Esc |
| Ayuda | Tooltip de glosario y caja informativa azul suave con icono |

Las tarjetas de fórmulas pueden revelar el cálculo al activarse, con transición suave de 400ms, cuando sea pertinente para un indicador eléctrico; no mostrar fórmulas que no estén documentadas.

## 11. Layout responsive

### Escritorio (ancho desde 901px)

- Menú lateral fijo de 264px; se puede reducir a iconos (76px) con «Ocultar el menú» (pedido del usuario del 2026-12-11). La preferencia se recuerda en el navegador.
- Fondo/degradado institucional azul oscuro del menú.
- Área de contenido a la derecha.
- Rejillas de 2 a 4 columnas según el contenido.

### Móvil y tablet (hasta 900px)

- Barra superior azul con botón de menú e isotipo G.
- Menú lateral deslizable, con fondo oscuro translúcido.
- Respetar `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)` en barras fijas.
- Rejillas de una columna.
- Imágenes con `max-width: 100%`.
- Tablas: reducir relleno y priorizar columnas; si no caben sin perder legibilidad, permitir desplazamiento horizontal dentro del contenedor de tabla, nunca en la página completa.

Incluir `width=device-width, initial-scale=1, viewport-fit=cover`.

## 12. Interacción y accesibilidad

- Todo debe entenderse sin manual.
- Buscar que cualquier dato principal se alcance en máximo dos interacciones desde el contexto adecuado.
- Respuesta visual inmediata y estados de carga/éxito/error claros.
- Animaciones de 150–450ms con `ease` o `cubic-bezier(.4,0,.2,1)`.
- Sin parpadeos, rebotes exagerados o animaciones que distraigan.
- Soportar navegación por teclado y foco visible.
- Respetar `prefers-reduced-motion`.
- Texto mínimo 12px.
- Texto alternativo en imágenes funcionales.
- Tooltips de glosario y ayudas junto a cálculos.
- Buscador global visible.
- No depender exclusivamente de hover para descubrir acciones.

## 13. Restricciones de contenido para este proyecto

El diseño GECELCA se aplica al Gemelo Digital de motores. No copiar secciones, datos, tablas o nomenclatura específica de la aplicación "Medidas de Generación". No generar valores de pruebas, temperaturas, etiquetas de puntos de medición, resultados NETA/BRUTA ni datos de transformadores sin fuentes propias del proyecto de motores.

## 14. Criterios de aceptación UI

- UI-01: interfaz con Urbanist como única fuente de interfaz; Arial solo para gráficas; fallback legible.
- UI-02: tema Automático por sistema y modos Claro/Oscuro seleccionables; preferencias persistentes.
- UI-03: uso correcto de toda la paleta, incluidos `#002F6D` y `#91D9EA`, sin problemas de contraste.
- UI-04: logotipos originales y variantes correctas por fondo, sin deformación ni recoloración.
- UI-05: grafismos corporativos únicamente cuando se hayan aportado recursos autorizados; no recrearlos de forma aproximada.
- UI-06: menú lateral de 264px en escritorio y menú móvil deslizable hasta 900px.
- UI-07: tablas, gráficas y formularios legibles en PC, tablet y celular; sin desplazamiento horizontal de la página.
- UI-08: componentes siguen radios, sombras, botones y área táctil especificados.
- UI-09: no se importan módulos de contenido ajenos del JSON; se mantiene el alcance del Gemelo Digital.
