import type { Asset } from '../assets/types'
import { motorKind } from '../assets/motorKind'

/**
 * Datos transcritos de un plano de dimensiones. Todo lo que está aquí sale del plano, tal cual;
 * lo que el plano no trae no se completa (AGENTS, reglas 11 y 34).
 */
export interface MotorDrawing {
  /** Identificador estable del modelo 3D. */
  id: string
  /** Cita del documento de donde salen los datos. */
  fuente: string
  /** Texto del cajetín, tal como aparece en el plano. */
  cajetin: { etiqueta: string; valor: string }[]
  placa: {
    potenciaKw: number
    tensionV: number
    corrienteA: number
    frecuenciaHz: number
    polos: number
    rpmSincronas: number
  }
  /** Cotas en milímetros. `x` a lo largo del eje (hacia el lado del acople); `y` vertical. */
  cotas: {
    largoTotal: number
    ejeANde: number
    ejeADe: number
    ejeAEscudoDe: number
    salidaEje: number
    largoChaveta: number
    diametroEje: number
    anchoChaveta: number
    altoChaveta: number
    alturaEje: number
    altoTotal: number
    anchoTotal: number
    ejeACajaBornes: number
    agujerosPatasX: number
    agujerosPatasZ: number
    largoPatas: number
    anchoPatas: number
    largoPata: number
    anchoPata: number
    espesorPata: number
    diametroAgujeroPata: number
    graseraNde: number
    graseraDe: number
    largoPlacaBase: number
    espesorPlacaBase: number
    agujerosPlacaBaseX: number
    diametroPerno: number
    largoPerno: number
  }
}

/**
 * Plano de dimensiones del motor de los pulverizadores de carbón de la Unidad 1
 * («PULVERIZADOR DE CARBON - UNIDAD 1.pdf», entregado por el usuario; el PDF no entra al
 * repositorio). Motor de inducción trifásico tipo SF-FH, carcasa 400LL.
 */
export const PULVERIZADOR_U1: MotorDrawing = {
  id: 'pulverizador-u1-sf-fh-400ll',
  fuente:
    'Plano de dimensiones «PULVERIZADOR DE CARBON - UNIDAD 1» (motor de inducción trifásico tipo SF-FH, carcasa 400LL), entregado por el usuario.',
  cajetin: [
    { etiqueta: 'Tipo', valor: 'SF-FH, motor de inducción trifásico' },
    { etiqueta: 'Carcasa', valor: '400LL' },
    {
      etiqueta: 'Construcción',
      valor: 'Totalmente cerrado con ventilador exterior (TEFC), rotor de jaula, rodamientos',
    },
    { etiqueta: 'Protección', valor: 'IP55' },
    { etiqueta: 'Servicio', valor: 'Continuo' },
    { etiqueta: 'Clase de aislamiento', valor: 'B (DF)' },
    { etiqueta: 'Peso aproximado', valor: '3000 kg' },
    { etiqueta: 'Cantidad del pedido', valor: '5' },
    { etiqueta: 'Cliente', valor: 'Colombia, CORELCA' },
    { etiqueta: 'Destino', valor: 'CERREJON #1' },
  ],
  placa: {
    potenciaKw: 190,
    tensionV: 6600,
    corrienteA: 24,
    frecuenciaHz: 60,
    polos: 8,
    rpmSincronas: 900,
  },
  cotas: {
    largoTotal: 1736,
    ejeANde: 811,
    ejeADe: 925,
    ejeAEscudoDe: 670,
    salidaEje: 210,
    largoChaveta: 170,
    diametroEje: 100,
    anchoChaveta: 28,
    altoChaveta: 18,
    alturaEje: 400,
    altoTotal: 1150,
    anchoTotal: 820,
    ejeACajaBornes: 485,
    agujerosPatasX: 800,
    agujerosPatasZ: 686,
    largoPatas: 920,
    anchoPatas: 830,
    largoPata: 150,
    anchoPata: 145,
    espesorPata: 40,
    diametroAgujeroPata: 35,
    graseraNde: 350,
    graseraDe: 395,
    largoPlacaBase: 1220,
    espesorPlacaBase: 40,
    agujerosPlacaBaseX: 1020,
    diametroPerno: 30,
    largoPerno: 425,
  },
}

/** Cotas principales para la ficha, con la unidad. */
export function mainDimensions(drawing: MotorDrawing): { etiqueta: string; valor: string }[] {
  const c = drawing.cotas
  return [
    { etiqueta: 'Largo total', valor: `${c.largoTotal} mm` },
    { etiqueta: 'Alto total', valor: `${c.altoTotal} mm` },
    { etiqueta: 'Altura del eje', valor: `${c.alturaEje} mm` },
    { etiqueta: 'Diámetro del eje', valor: `${c.diametroEje} mm` },
    { etiqueta: 'Salida del eje', valor: `${c.salidaEje} mm` },
    { etiqueta: 'Chaveta', valor: `${c.anchoChaveta} × ${c.altoChaveta} mm` },
    { etiqueta: 'Agujeros de las patas', valor: `${c.agujerosPatasX} × ${c.agujerosPatasZ} mm` },
    { etiqueta: 'Agujeros de anclaje', valor: `4 × Ø${c.diametroAgujeroPata} mm` },
    { etiqueta: 'Placa base', valor: `${c.largoPlacaBase} mm, pernos Ø${c.diametroPerno} mm` },
  ]
}

/**
 * Modelo 3D que corresponde a un motor. Decisión del usuario del 2026-12-20: el plano de los
 * pulverizadores de la Unidad 1 aplica a los cinco (A a E), porque el pedido fue de 5 motores.
 */
export function drawingForAsset(
  asset: Pick<Asset, 'name' | 'equipment_family' | 'unit'>,
): MotorDrawing | null {
  if (asset.unit.code !== 'U1') return null
  return motorKind(asset.name, asset.equipment_family) === 'pulverizador' ? PULVERIZADOR_U1 : null
}
