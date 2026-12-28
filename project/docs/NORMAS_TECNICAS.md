# Normas y referencias técnicas para el catálogo del gemelo digital

**Fecha de consulta de catálogos oficiales:** 2026-10-29.  
**Estado:** referencias técnicas propuestas; la aplicabilidad por prueba/motor debe aprobarla Servicios Técnicos Eléctricos y/o el responsable designado por GECELCA.

## Regla fundamental
El sistema no debe presentar todas estas normas como automáticamente aplicables ni copiar un mismo límite para todos los motores. Una norma puede describir un procedimiento, una guía general o el desempeño nominal sin contener un límite de aceptación para toda prueba predictiva. Cada regla configurada necesita alcance, edición, tipo de motor/máquina, método, instrumento, unidad, condiciones, cláusula/tablas, fuente y aprobación documentada.

## A. Pruebas eléctricas

| Norma / edición | Aplicación posible | Condición o cautela | Fuente oficial |
|---|---|---|---|
| **IEC 60034-27-4:2018** — Measurement of insulation resistance and polarization index of winding insulation of rotating electrical machines | Procedimiento y valores recomendados para resistencia de aislamiento (IR) e índice de polarización (PI) en devanados de máquinas rotativas | Verificar tensión nominal, tipo de máquina, conexión de prueba, temperatura/humedad, condiciones de limpieza y procedimiento corporativo. No usar PI de forma acrítica en aplicaciones para las que la norma indique que no aplica. | https://webstore.iec.ch/en/publication/31645 |
| **IEC 60034-27-3:2015** — Dielectric dissipation factor measurement on stator winding insulation | Tan delta/factor de disipación y capacitancia de devanados estatóricos de forma bobinada | Alcance descrito para máquinas de tensión nominal de 6 kV o más con recubrimientos conductores de ranura; confirmar construcción y procedimiento. | https://webstore.iec.ch/en/publication/23948 |
| **IEC 60034-27-1:2017** — Off-line partial discharge measurements on the winding insulation | Procedimientos, configuración, reducción de ruido, documentación e interpretación de descargas parciales offline | Los resultados dependen del montaje, ruido, calibración, temperatura/humedad y método; comparar solo en condiciones compatibles. | https://webstore.iec.ch/en/publication/29254 |
| **IEC 60034-27-2:2023** — On-line partial discharge measurements on the stator winding insulation | Descargas parciales online | El ámbito publicado cubre máquinas rotativas no alimentadas por convertidor, tensión nominal de 3 kV o superior; comprobar que el motor y el sistema cumplen el alcance. | https://webstore.iec.ch/en/publication/64620 |
| **IEEE 522-2023** — Guide for Testing Turn Insulation of Form-Wound Stator Coils for AC Electric Machines | Evaluación de aislamiento entre espiras para bobinas estatóricas de forma bobinada | Aplicar solo si el diseño del devanado y el método de prueba son compatibles; no extrapolar tensiones de prueba sin un procedimiento aprobado. | https://standards.ieee.org/ieee/522/6940/ |
| **IEC 60034-1:2026** — Rotating electrical machines: Rating and performance | Referencia general para características nominales, desempeño y requisitos aplicables a máquinas rotativas | No es un criterio universal de diagnóstico predictivo ni reemplaza la norma específica de cada ensayo. Edición publicada el 13-03-2026. | https://webstore.iec.ch/en/publication/89961 |
| **ANSI/NETA MTS-2023** — Standard for Maintenance Testing Specifications for Electrical Power Equipment and Systems | Referencia general de pruebas e inspecciones de mantenimiento; incluye motores/maquinaria rotativa | Verificar secciones, alcance, condiciones de prueba y aceptación. Su aplicación formal depende de los procedimientos y licencias de la organización. | https://www.netaworld.org/standards/ansi-neta-mts |

### Pruebas sin una norma universal asignada automáticamente
Para resistencia de devanados, impedancia, inductancia, excentricidad/entrehierro, análisis de firma de corriente y otros ensayos específicos, la aplicación debe permitir registrar el procedimiento real del fabricante del instrumento, el fabricante del motor, la norma específica que use la planta o un procedimiento interno aprobado. No se asigna una norma de manera ficticia solo para llenar el campo.

**Nota sobre IEEE 43:** IEEE 43-2013 figura como inactivo/reservado en el catálogo de IEEE y existe una actividad de revisión P43. No etiquetarlo como la edición vigente sin verificar el estado en el momento de aplicar el criterio. IEC 60034-27-4:2018 constituye una referencia específica para IR/PI, sujeta al procedimiento adoptado en planta. Fuente: https://standards.ieee.org/ieee/43/4791/ y https://standards.ieee.org/ieee/43/11466/.

## B. Pruebas de vibración

| Norma / edición | Aplicación posible | Condición o cautela | Fuente oficial |
|---|---|---|---|
| **ISO 20816-1:2026** — Mechanical vibration: Measurement and evaluation of machine vibration, Part 1, General guidelines | Principios generales de medición/evaluación, magnitud de vibración y cambios a lo largo del tiempo | No sustituye los criterios específicos para cada clase de máquina. Publicada en octubre de 2026; verificar la edición vigente cuando se codifique cada criterio. | https://www.iso.org/standard/89921.html |
| **ISO 20816-3:2026** — Industrial machines with operating speeds between 120 r/min and 30 000 r/min | Evaluación in situ de equipos incluidos en su ámbito; incluye motores eléctricos de cualquier tipo cuando el acoplamiento es flexible | Si el motor está acoplado rígidamente a una máquina cubierta por otra parte de la serie, consultar también esa parte. No aplicar límites de una clase a otra sin verificar velocidad, potencia, montaje, acoplamiento y condiciones. | https://www.iso.org/standard/89922.html |
| **ISO 13373-1:2002** — Vibration condition monitoring: General procedures | Guía general para medición y recolección de datos de vibración para monitoreo de condición | La ISO indica que fue revisada y confirmada en 2024 y permanece vigente. No sustituye criterios de severidad específicos. | https://www.iso.org/standard/21831.html |

La aplicación debe guardar RMS global y sus unidades, variable medida (velocidad/aceleración/desplazamiento), sensor, ubicación, dirección, velocidad/carga, tipo de máquina, acoplamiento, soporte y fecha. Las reglas de severidad deben documentar la parte de ISO usada o el criterio del fabricante/planta. La IA no decide por su cuenta la zona de alarma.

## C. Termografía

| Norma / edición | Aplicación posible | Condición o cautela | Fuente oficial |
|---|---|---|---|
| **ISO 18434-1:2008** — Condition monitoring and diagnostics of machines: Thermography, Part 1, General procedures | Procedimientos de termografía, compensación de emisividad/temperatura aparente reflejada, evaluación de anomalías y requisitos de informes | La ISO indica que fue revisada y confirmada en 2023 y sigue vigente. Los límites de gravedad requieren criterio contextual y aprobado. | https://www.iso.org/standard/41648.html |
| **ASTM E1934-99a(2024)** — Standard Guide for Examining Electrical and Mechanical Equipment with Infrared Thermography | Responsabilidades y contenido documentado de inspecciones termográficas cualitativas/cuantitativas en equipos eléctricos y mecánicos | Verificar edición vigente y autorización/licencia al utilizarla. El resultado es una evidencia de la condición durante la inspección; no sustituye otras pruebas ni acciones correctivas. | https://store.astm.org/e1934-99ar24.html |

### Metadatos y valores térmicos
Una termografía radiométrica puede contener temperatura por píxel y parámetros del dispositivo. La aplicación debe registrar fuente, fabricante/modelo de cámara, fecha/hora, emisividad, temperatura aparente reflejada, distancia, condiciones de carga y otras variables disponibles. Las estadísticas de temperatura solo se calculan cuando existe matriz radiométrica válida o cuando se identifican explícitamente como cifras transcritas del informe. Una imagen JPEG no radiométrica se trata únicamente como imagen.

## D. Cómo convertir una norma en una regla del software
Cada `TechnicalRule` debe incluir, como mínimo:
- identificador y nombre de la regla;
- norma, edición y año;
- cláusula/tabla y fuente autorizada disponible;
- ensayo y tipo de máquina/motor al que aplica;
- variable, unidad, método y condiciones de comparabilidad;
- operador/condición de evaluación y valor(es) límite, si existen;
- explicación de cada estado y tratamiento de datos incompletos;
- responsable técnico que la revisó/aprobó, fecha y vigencia;
- historial de versiones; una modificación no recalcula silenciosamente resultados históricos.

## E. Estado normativo en la aplicación
Valores posibles: `referencia_pendiente`, `verificada`, `aprobada_para_uso`, `suspendida` o `obsoleta`. Solo `aprobada_para_uso` puede alimentar alertas normativas automáticas. Las demás pueden aparecer como documentación informativa con su estado claramente mostrado.

## F. Referencias entregadas por el usuario para evaluar la condición (2026-11-09)

El usuario indicó que la condición de las pruebas eléctricas se calcula de acuerdo con estas normas y esta documentación (ADR-022). Se registran **como fueron entregadas**. Faltan la edición de cada una, la confirmación de su vigencia y las cláusulas o tablas que sustentan cada criterio. Estado de todas: `referencia_pendiente`.

| Referencia | Título entregado | Uso previsto | Pendiente |
|---|---|---|---|
| IEEE Std 112 | IEEE Standard Test Procedure for Polyphase Induction Motors and Generators | Procedimientos de ensayo | Edición y cláusulas. El texto recibido decía «EEE Std 112» |
| IEEE Std 1415 | IEEE Guide for Induction Machinery Maintenance Testing and Failure Analysis | Ensayos de mantenimiento y análisis de fallas | Edición y cláusulas |
| IEEE Std 43 | IEEE Recommended practices for testing insulation resistance of rotating machinery | Resistencia de aislamiento, IP y step voltage | Edición. La sección A advierte que IEEE 43-2013 figura como inactiva en el catálogo de IEEE: confirmar cuál se usa |
| IEEE Std 286 | IEEE Recommended practice for measurements of power factor tip-up of electrical machinery stator coil insulation | Factor de potencia y Tip-Up | Edición y cláusulas |
| IEEE Std 519 | IEEE Recommended Practices and Requirements for Harmonic Control in Electrical Power Systems | THD de tensión y de corriente | Edición y cláusulas |
| NEMA MG-1 | — | Desbalance de tensión y características del motor | Edición y secciones |
| EPRI | «Motors» | Documentación de referencia | Identificar el documento y su edición |
| DOBLE | Reference Book on Rotating Machinery | Factor de potencia, capacitancia y Tip-Up | Edición y páginas |
| ABB-MARCOMBO | Técnicas para el mantenimiento y diagnóstico de máquinas eléctricas rotativas | Documentación de referencia | Edición y páginas |
| ABECEDARIO | Motores de inducción, «Técnicas de mantenimiento predictivo» | Documentación de referencia | Identificar el documento y su edición |
| ISO 10816 (1995) | Vibración mecánica. Evaluación de la vibración en una máquina mediante medidas en partes no rotativas | Vibraciones. No interviene en las pruebas eléctricas | Parte de la norma y clase de máquina. La sección B recoge las ediciones posteriores |

La columna «Uso previsto» es la asociación habitual por tema, propuesta para ordenar el trabajo. **No afirma que una cláusula concreta contenga un límite concreto.** El informe del contratista cita además IEEE Std 115 e IEEE Std 62.2 para resistencia de devanados e inductancia; no están en la lista del usuario.

Para que una regla calcule hace falta, por cada parámetro, la tabla de umbrales por nivel con su referencia, edición y cláusula (`docs/modules/ELECTRICAL_REPORT_IMPORT.md` §6.4). Ningún agente debe redactar esos valores de memoria.

## Advertencia académica y de seguridad
Esta matriz es un punto de partida documentado para el diseño, no una declaración de conformidad de Termoguajira ni asesoramiento para intervenir un motor concreto. Las ediciones y la aplicabilidad deben confirmarse con el responsable técnico, los procedimientos de planta, el fabricante y las licencias disponibles antes de usar límites en un entorno operativo.
