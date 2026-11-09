import { useResource } from '../assets/useResource'
import { documentsApi } from '../documents/api'

/** Lee filas pegadas desde Excel o escritas a mano: «x; y» o «x; y; t». */
export function parsePoints(
  text: string,
): { x: string; y: string; elapsed_seconds?: string | null }[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cells = line.split(/\t|;|\s{2,}/).map((cell) => cell.trim())
      return { x: cells[0] ?? '', y: cells[1] ?? '', elapsed_seconds: cells[2] || null }
    })
}

export function useAssetDocuments(assetId: string, version: number) {
  return useResource((signal) => documentsApi.list(assetId, {}, signal), `${assetId}|${version}`)
}
