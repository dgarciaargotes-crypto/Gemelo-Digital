# Inventario inicial de motores — Unidad 2

**Fuente:** listado entregado por el usuario el 2026-11-09 (17 motores) y ampliado ese mismo día con las bombas de circulación A y B.
**Cantidad:** 19 motores.
**Estado:** inventario semilla; requiere validación física y documental por Servicios Técnicos Eléctricos.
**Semilla:** `data/seeds/unidad_2_motores.csv`. **No está cargada en la base de datos:** la carga se hará en el hito que la incluya, con respaldo previo.

## Reglas de interpretación

Rigen las mismas reglas que en `docs/UNIT1_MOTOR_INVENTORY.md`:

1. Los nombres se incorporan como fueron suministrados, normalizando solo espacios y guiones.
2. `U2-SEED-###` es una clave temporal de importación. No es el tag oficial de planta.
3. Estar en la lista no demuestra tensión nominal, fabricante, modelo, serie, ubicación ni estado operativo.
4. No se cargan pruebas a un motor solo por similitud de nombre.

## Listado

| # | Clave temporal | Motor | Familia funcional |
|---:|---|---|---|
| 1 | `U2-SEED-001` | Motor Pulverizador de Carbón A – U2 | Pulverizador de carbón |
| 2 | `U2-SEED-002` | Motor Pulverizador de Carbón B – U2 | Pulverizador de carbón |
| 3 | `U2-SEED-003` | Motor Pulverizador de Carbón C – U2 | Pulverizador de carbón |
| 4 | `U2-SEED-004` | Motor Pulverizador de Carbón D – U2 | Pulverizador de carbón |
| 5 | `U2-SEED-005` | Motor Ventilador de Aire Primario A – U2 | Ventilador de aire primario |
| 6 | `U2-SEED-006` | Motor Ventilador de Aire Primario B – U2 | Ventilador de aire primario |
| 7 | `U2-SEED-007` | Motor Ventilador de Aire Primario C – U2 | Ventilador de aire primario |
| 8 | `U2-SEED-008` | Motor Ventilador de Tiro Forzado A – U2 | Ventilador de tiro forzado |
| 9 | `U2-SEED-009` | Motor Ventilador de Tiro Forzado B – U2 | Ventilador de tiro forzado |
| 10 | `U2-SEED-010` | Motor Ventilador de Tiro Inducido A – U2 | Ventilador de tiro inducido |
| 11 | `U2-SEED-011` | Motor Ventilador de Tiro Inducido B – U2 | Ventilador de tiro inducido |
| 12 | `U2-SEED-012` | Motor Bomba de Agua de Alimentación A – U2 | Bomba de agua de alimentación |
| 13 | `U2-SEED-013` | Motor Bomba de Agua de Alimentación B – U2 | Bomba de agua de alimentación |
| 14 | `U2-SEED-014` | Motor Bomba de Agua de Alimentación C – U2 | Bomba de agua de alimentación |
| 15 | `U2-SEED-015` | Motor Bomba de Agua de Condensado A – U2 | Bomba de agua de condensado |
| 16 | `U2-SEED-016` | Motor Bomba de Agua de Condensado B – U2 | Bomba de agua de condensado |
| 17 | `U2-SEED-017` | Motor Bomba de Agua de Circulación A – U2 | Bomba de agua de circulación |
| 18 | `U2-SEED-018` | Motor Bomba de Agua de Circulación B – U2 | Bomba de agua de circulación |
| 19 | `U2-SEED-019` | Motor Bomba de Agua de Circulación C – U2 | Bomba de agua de circulación |

## Historial del listado

- **2026-11-09, primera entrega:** 17 motores. El último nombre llegó truncado y se interpretó como «Circulación C – U2».
- **2026-11-09, ampliación:** el usuario pidió agregar las bombas de circulación A y B. Se añadieron y se conservó la C. Las claves temporales 017 a 019 se reasignaron; como la semilla no se había cargado, ningún registro quedó afectado.

- **2026-11-09, confirmación:** el usuario confirmó que la bomba de circulación C existe. La Unidad 2 tiene tres bombas de circulación: A, B y C.

## Pendientes de confirmar

1. **Diferencias con la Unidad 1:** la Unidad 2 tiene cuatro pulverizadores (A a D) y tres ventiladores de aire primario (A a C); la Unidad 1 tiene cinco de cada uno y dos ventiladores de aire de sello, que no aparecen en la Unidad 2. Confirmar que no faltan motores.
2. **Escritura:** los nombres de la Unidad 1 están en minúsculas («Motor pulverizador de carbón A – U1») y los de la Unidad 2 con mayúsculas iniciales. Definir un criterio único antes de cargar.

## Total

Unidad 1: 23 motores. Unidad 2: 19 motores. **Total inicial: 42.** El modelo no fija un límite de cantidad.
