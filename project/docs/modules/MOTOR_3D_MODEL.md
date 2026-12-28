# Modelo 3D del motor con parámetros simulados

**Estado:** implementado el 2026-12-20, sin commit.
**Decisión:** ADR-026.
**Pedido del usuario (2026-12-20):** ver el modelado 3D de los motores a partir de sus planos, empezando por el plano de los pulverizadores de carbón de la Unidad 1. El usuario quiere:
- ver el motor en funcionamiento;
- moverlo en todas las direcciones;
- ver las RPM;
- un panel con parámetros simulados (potencia, tensión, corriente) y sus gráficas en el tiempo.

## Recorrido

Menú del motor → **«Ver modelo 3D»** (`/motores/{id}/modelo-3d`).

- La tarjeta aparece solo si el motor tiene un plano registrado.
- Para un motor sin plano, la ruta muestra «Este motor todavía no tiene modelo 3D».

## Fuente: plano de dimensiones

`PULVERIZADOR DE CARBON - UNIDAD 1.pdf` fue entregado por el usuario. Es un escaneo de una página. El PDF no entra al repositorio: sus datos están transcritos en `frontend/src/features/motorModel/models.ts`, con su cita.

- **Placa:**
  - 190 kW, 6600 V, 24 A, 60 Hz;
  - 8 polos, 900 rpm síncronas;
  - carcasa 400LL, servicio continuo.
- **Cajetín:**
  - tipo SF-FH, motor de inducción trifásico;
  - totalmente cerrado con ventilador exterior (TEFC), rotor de jaula y rodamientos;
  - IP55, aislamiento clase B (DF), unos 3000 kg;
  - pedido de 5 motores para el cliente «Colombia, CORELCA», destino «CERREJON #1».
- **Cotas en mm:**
  - largo total 1736 (811 + 925 desde la línea de referencia);
  - escudo del lado del acople a 670;
  - salida del eje 210, eje Ø100, chaveta 28 × 18 (largo 170);
  - altura del eje 400, alto total 1150;
  - agujeros de las patas 800 × 686 (4 × Ø35), patas de 920 × 830 en conjunto;
  - graseras a 350 (NDE) y 395 (DE);
  - placa base de 1220 con pernos de Ø30.

**Asignación (decisión del usuario del 2026-12-20):** el plano aplica a los **cinco pulverizadores de la Unidad 1 (A a E)**, porque el pedido fue de 5 motores. Los de la Unidad 2 no tienen plano todavía. `drawingForAsset` asigna el modelo por unidad (U1) y por tipo de equipo (pulverizador, según la familia o el nombre).

## Modelo 3D

`buildMotor.ts` arma el modelo con `three` 0.187.0. Se carga en diferido: solo se descarga al abrir el visor.

- **Piezas acotadas por el plano:**
  - largo y posición del cuerpo;
  - escudo del lado del acople;
  - eje con hombro, salida y chaveta;
  - altura del eje;
  - patas con sus agujeros y pernos;
  - placa base con pernos de anclaje;
  - graseras;
  - cáncamo en la línea de referencia;
  - caja de bornes, cuya tapa marca el alto total.
- **Piezas de forma aproximada:**
  - carcasa con aletas (en el plano, la envolvente ronda 790 mm de diámetro);
  - tapa del ventilador con rejilla;
  - caja de bornes del calefactor;
  - placa de características;
  - perno de puesta a tierra.
- **Piezas ilustrativas:** el plano no acota el interior. El estator con sus cabezas de bobina, el rotor de jaula con barras y anillos, el ventilador y los rodamientos llevan «(ilustrativo)» en el nombre que aparece al pasar el puntero.
- **Interacción:**
  - arrastrar para girar, rueda para acercar, clic derecho para desplazar;
  - vistas isométrica, lado del acople, lado del ventilador, lateral y superior;
  - giro automático de la cámara;
  - **vista en corte**: un plano de recorte abre la mitad +z y deja ver rotor, estator y ventilador;
  - nombre de la pieza bajo el puntero.
- **Giro:** el rotor, el eje con la chaveta, la cinta reflectiva del tacómetro y el ventilador giran según las RPM simuladas. A 900 rpm el ojo no distingue el giro, así que en pantalla se muestra a una fracción elegible: tiempo real, 1/5, 1/20 (por defecto) o 1/50. Las RPM del panel siempre son las simuladas.
- **Sin WebGL:** el visor muestra un aviso y el panel sigue funcionando.

## Parámetros SIMULADOS

`simulation.ts` contiene funciones puras, probadas en `tests/unit/motorModel.test.tsx`. `useMotorSimulation.ts` las corre en el navegador a 10 Hz.

Todo el panel y las gráficas llevan el rótulo **SIMULADO**:
- **no son mediciones:** no hay conexión con la planta (regla 15);
- **no se guardan** ni alimentan tendencias, condiciones ni informes.

**Datos de placa:** P, V, I, f, polos y velocidad síncrona.

**Supuestos de simulación.** El plano no trae estos valores. Se muestran aparte, son editables y nunca se presentan como placa:

| Supuesto | Valor por defecto | Rango editable |
|---|---|---|
| Rendimiento a plena carga | 93 % | 70–99 % |
| Deslizamiento a plena carga | 1,2 % (889 rpm) | 0,2–6 % |
| Corriente de arranque | 6 × In | 2–9 × In |
| Tiempo de arranque | 8 s | 1–60 s |
| Tiempo de parada por inercia | 25 s | 2–180 s |

### Modelo de cálculo (régimen)

1. El factor de potencia nominal sale de la placa y del rendimiento supuesto: FP = (P / η) / (√3 · V · I) = 0,74.
2. Pérdidas a plena carga: P/η − P. El 35 % son fijas; el 65 % crece con la carga².
3. La reactiva es 82 % magnetización y 18 % dispersión (∝ carga²).
4. Con todo eso, a plena carga se reproducen exactamente los 24 A y la potencia de entrada (204,3 kW).
5. Velocidad: n = nₛ · (1 − s_n · carga). Par = par nominal · carga.

### Transitorios

- **Arranque:**
  - corriente = corriente de arranque supuesta hasta cerca del 80 % de la velocidad;
  - factor de potencia de 0,25 a 0,45;
  - caída de tensión del 2 %;
  - rampa de velocidad del tiempo de arranque.
- **Parada:** la corriente se corta y la velocidad cae por inercia en el tiempo de parada supuesto.
- **Red:** fluctuación determinista de ±0,4 % en la tensión y de ±0,6 % en la corriente (sin azar, para que las pruebas sean repetibles).

### Panel y gráficas

- **Panel:**
  - Arrancar y Detener;
  - carga del pulverizador de 0 a 110 % (sigue a la pedida con 1,5 s de retardo);
  - RPM grandes sobre el visor, con la fase (detenido, arrancando, en marcha, deteniéndose);
  - lecturas de velocidad, potencia eléctrica, tensión, corriente, factor de potencia, deslizamiento, par y carga, cada una con su referencia de placa o de supuesto.
- **Gráficas:**
  - velocidad, potencia, corriente, tensión, factor de potencia y par;
  - ventana de 1, 2 o 5 minutos, con un punto cada 0,25 s;
  - línea gris punteada con el valor de placa, que no es un límite de alarma;
  - Arial y paleta GECELCA.

## Pruebas

`tests/unit/motorModel.test.tsx` tiene 12 pruebas:
- factor de potencia nominal;
- motor detenido;
- plena carga igual a la placa;
- arranque y parada;
- límites de la carga;
- asignación a los cinco pulverizadores U1 y a ningún otro;
- placa transcrita (120 · f / polos = 900);
- tarjeta del menú solo con plano;
- página con rótulos SIMULADO, datos del plano y supuestos separados;
- arranque;
- recálculo al editar un supuesto.

El visor se reemplaza en jsdom porque no hay WebGL. El 3D se verificó en Chromium con capturas: exterior, corte, vistas y tema oscuro.

## Pendiente

- **Planos de los demás motores:** cada plano nuevo es un `MotorDrawing` más en `models.ts`. Si el motor tiene otra forma, por ejemplo vertical o con brida, requiere su propia geometría.
- **Parámetros reales:** que el panel muestre parámetros reales exigiría una fuente autorizada (historiador o exportación de la planta) y una decisión del usuario. La regla 15 prohíbe conectarse a PLC, DCS o SCADA.
