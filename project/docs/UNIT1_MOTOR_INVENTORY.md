# Inventario preliminar de motores — Unidad 1

**Versión:** v0.4  
**Fuente:** listado entregado por el usuario para el proyecto.  
**Cantidad informada:** 23 posiciones de motor.  
**Estado:** inventario semilla; requiere validación física/documental por Servicios Técnicos Eléctricos.

## Reglas de interpretación

1. Los 23 nombres se incorporan tal como fueron suministrados, normalizando únicamente espacios y guiones para presentación.
2. `U1-SEED-###` es una clave temporal para importar y revisar este listado. **No es el tag oficial de planta ni debe mostrarse como identificación técnica definitiva.**
3. La inclusión en la lista no demuestra por sí sola tensión nominal de media tensión, fabricante, modelo, número de serie, ubicación exacta, condición operativa ni criticidad. Estos campos quedan pendientes hasta contrastarlos con placa, planos, inventario autorizado o inspección.
4. No se deben cargar pruebas históricas a un motor solo por similitud de nombre. Se requiere confirmar el identificador/alias del informe.
5. El listado de Unidad 2 se recibió el 2026-11-09 (19 motores, con las bombas de circulación A y B): ver `docs/UNIT2_MOTOR_INVENTORY.md`. Texto original de esta regla: «El listado de Unidad 2 queda pendiente.» El modelo y las pantallas deben aceptar incorporación posterior sin cambios de código ni límites fijos.
6. Total inicial al 2026-11-09: **42 motores** (23 en U1 y 19 en U2). Antes se consideraba **más de 30 entre las dos unidades**, según información del usuario; el número exacto debe conciliarse después de incorporar Unidad 2 y depurar duplicados.

## Listado entregado

| # | Clave temporal | Motor | Familia funcional |
|---:|---|---|---|
| 1 | `U1-SEED-001` | Motor ventilador de aire primario A – U1 | Ventilador de aire primario |
| 2 | `U1-SEED-002` | Motor ventilador de aire primario B – U1 | Ventilador de aire primario |
| 3 | `U1-SEED-003` | Motor ventilador de aire primario C – U1 | Ventilador de aire primario |
| 4 | `U1-SEED-004` | Motor ventilador de aire primario D – U1 | Ventilador de aire primario |
| 5 | `U1-SEED-005` | Motor ventilador de aire primario E – U1 | Ventilador de aire primario |
| 6 | `U1-SEED-006` | Motor ventilador de aire de sello A – U1 | Ventilador de aire de sello |
| 7 | `U1-SEED-007` | Motor ventilador de aire de sello B – U1 | Ventilador de aire de sello |
| 8 | `U1-SEED-008` | Motor ventilador de tiro forzado A – U1 | Ventilador de tiro forzado |
| 9 | `U1-SEED-009` | Motor ventilador de tiro forzado B – U1 | Ventilador de tiro forzado |
| 10 | `U1-SEED-010` | Motor ventilador de tiro inducido A – U1 | Ventilador de tiro inducido |
| 11 | `U1-SEED-011` | Motor ventilador de tiro inducido B – U1 | Ventilador de tiro inducido |
| 12 | `U1-SEED-012` | Motor pulverizador de carbón A – U1 | Pulverizador de carbón |
| 13 | `U1-SEED-013` | Motor pulverizador de carbón B – U1 | Pulverizador de carbón |
| 14 | `U1-SEED-014` | Motor pulverizador de carbón C – U1 | Pulverizador de carbón |
| 15 | `U1-SEED-015` | Motor pulverizador de carbón D – U1 | Pulverizador de carbón |
| 16 | `U1-SEED-016` | Motor pulverizador de carbón E – U1 | Pulverizador de carbón |
| 17 | `U1-SEED-017` | Motor bomba de agua de alimentación A – U1 | Bomba de agua de alimentación |
| 18 | `U1-SEED-018` | Motor bomba de agua de alimentación B – U1 | Bomba de agua de alimentación |
| 19 | `U1-SEED-019` | Motor bomba de agua de alimentación C – U1 | Bomba de agua de alimentación |
| 20 | `U1-SEED-020` | Motor bomba de agua de condensado A – U1 | Bomba de agua de condensado |
| 21 | `U1-SEED-021` | Motor bomba de agua de condensado B – U1 | Bomba de agua de condensado |
| 22 | `U1-SEED-022` | Motor bomba de agua de circulación A – U1 | Bomba de agua de circulación |
| 23 | `U1-SEED-023` | Motor bomba de agua de circulación B – U1 | Bomba de agua de circulación |

## Datos pendientes de verificación

Para cada posición se debe completar, cuando exista evidencia: tag/código de planta, fabricante, modelo, serial, tensión nominal, potencia, corriente, velocidad, frecuencia, factor de potencia, eficiencia, clase de aislamiento, grado IP, tipo de montaje, ubicación, carga accionada, estado (activo/reserva/retirado/en reparación) y criticidad. Conservar documento fuente y fecha de verificación de cada dato.

## Importación

El archivo `data/seeds/unidad_1_motores.csv` contiene la plantilla semilla. Al importarlo, la aplicación debe presentar previsualización, detectar filas repetidas y evitar duplicar motores si la importación se ejecuta más de una vez. La clave temporal debe mantenerse como referencia de importación y no sustituye el UUID/ID interno persistente generado por el sistema.
