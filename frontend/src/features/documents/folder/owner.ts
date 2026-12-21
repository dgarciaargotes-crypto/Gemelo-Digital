import type { AssetDetail } from '../../assets/types'
import { assetDocumentsBase } from '../api'

/** Dueño de una carpeta: un motor o, desde el 2026-12-21, un transformador auxiliar. */
export interface DocumentOwner {
  /** Ruta de la API del dueño (`assetDocumentsBase`, `transformerDocumentsBase`). */
  apiBase: string
  /** Página de la carpeta; los detalles de un archivo cuelgan de ella. */
  pagePath: string
  /** Nombre del equipo («Transformador auxiliar U1», el nombre del motor). */
  name: string
  /** Donde está («Unidad 1»), para la barra de dirección. */
  place: string
  /** «motor» o «transformador», para los textos. */
  noun: string
  canUpload: boolean
}

export function assetOwner(asset: AssetDetail): DocumentOwner {
  return {
    apiBase: assetDocumentsBase(asset.id),
    pagePath: `/motores/${asset.id}/documentacion`,
    name: asset.name,
    place: asset.unit.name,
    noun: 'motor',
    canUpload: asset.status !== 'retired',
  }
}
