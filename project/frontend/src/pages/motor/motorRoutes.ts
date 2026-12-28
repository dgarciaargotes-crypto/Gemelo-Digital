import type { AssetDetail } from '../../features/assets/types'
import type { TestCategory } from '../../features/tests/types'

export interface Crumb {
  label: string
  to?: string
}

/** Página «Motores de media tensión» (elección de la unidad), en las migas de pan. */
export const MOTORS_CRUMB: Crumb = { label: 'Motores de media tensión', to: '/motores' }

export function motorCrumbs(asset: AssetDetail | null, extra: Crumb[] = []): Crumb[] {
  if (!asset) return [{ label: 'Inicio', to: '/' }, MOTORS_CRUMB, ...extra]
  return [
    { label: 'Inicio', to: '/' },
    MOTORS_CRUMB,
    { label: asset.unit.name, to: `/unidades/${asset.unit.code.toLowerCase()}` },
    extra.length ? { label: asset.name, to: `/motores/${asset.id}` } : { label: asset.name },
    ...extra,
  ]
}

export const TEST_CATEGORY_ROUTES: {
  slug: string
  category: TestCategory
  title: string
  description: string
}[] = [
  {
    slug: 'electricas',
    category: 'electrical',
    title: 'Pruebas eléctricas',
    description:
      'Resistencia de aislamiento, PI, DAR, tan δ, descargas parciales, MCSA y demás ensayos ONLINE y OFFLINE.',
  },
  {
    slug: 'vibraciones',
    category: 'vibration',
    title: 'Pruebas de vibraciones',
    description:
      'Mediciones por punto y dirección, espectros y resultados de la evaluación mecánica.',
  },
  {
    slug: 'termograficas',
    category: 'thermography',
    title: 'Pruebas termográficas',
    description: 'Imágenes térmicas, metadatos de la cámara, temperaturas registradas e informes.',
  },
]
