# ADR-026: Modelo 3D del motor y parámetros simulados

**Estado:** aceptada (2026-12-20)

**Contexto de decisión:** el usuario pidió ver los motores en 3D a partir de sus planos. Quiere verlos en funcionamiento, moverlos en todas las direcciones y ver sus RPM, con un panel de parámetros simulados (potencia, tensión, corriente) y sus gráficas en el tiempo. Para probar entregó el plano de los pulverizadores de carbón de la Unidad 1. Aprobó el plan, incluida la librería three.js, y decidió que el plano aplica a los cinco pulverizadores de la U1.

**Relacionada con:** `docs/modules/MOTOR_3D_MODEL.md`; reglas 11, 12, 15, 24, 32, 34 y 45 de AGENTS.

## Decisión

1. **three.js (`three` 0.187.0), sin envoltorios.** No se usan `@react-three/fiber` ni `drei`.
   - Es una sola dependencia, con versión fija.
   - Se carga en diferido: el fragmento del visor (unos 575 kB, 144 kB comprimido) solo se descarga al abrir el modelo 3D. El resto de la aplicación no crece.
   - Se cuidó el rendimiento para el PC de desarrollo (3,8 GB de RAM, sin GPU): sin sombras, densidad de píxeles limitada a 1,5 y geometría modesta.
2. **Modelo armado con código desde las cotas del plano.** No hay archivos CAD.
   - Las cotas transcritas viven en `models.ts`, citando el plano.
   - Lo que el plano no acota (el interior) se rotula «ilustrativo».
   - El PDF no entra al repositorio.
3. **Parámetros SIMULADOS, separados de los datos de placa.** La simulación corre en el navegador.
   - Parte de la placa y de supuestos que el plano no trae: rendimiento, deslizamiento, corriente y tiempo de arranque, y tiempo de parada.
   - Los supuestos se muestran en un apartado propio y son editables; nunca se presentan como dato de placa (regla 12).
   - Todo lleva el rótulo SIMULADO. Nada se guarda ni alimenta tendencias, condiciones ni informes.
   - No hay umbrales de alarma: la línea de placa es una referencia, no un límite (regla 11).
4. **Navegación:** se agrega una tercera opción, «Ver modelo 3D», al menú del motor, solo para motores con plano. Amplía la regla 32 sin cambiar el recorrido principal.

## Consecuencias

- Cada motor nuevo necesita su plano transcrito como un `MotorDrawing`. Los motores de la misma forma (horizontales con patas) reutilizan la geometría; otras formas requieren la suya.
- Mostrar parámetros reales exigiría una fuente autorizada y una decisión del usuario; la conexión a sistemas de control sigue prohibida (regla 15).
- jsdom no tiene WebGL, así que las pruebas automáticas cubren la simulación y la página con el visor simulado. El 3D se verifica en un navegador real.
