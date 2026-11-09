// Copia a public/pdfjs los recursos que PDF.js carga bajo demanda: fuentes estándar,
// CMaps y decodificadores wasm de imágenes. Así el visor nunca depende de una CDN.
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'node_modules', 'pdfjs-dist')
const target = join(root, 'public', 'pdfjs')

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
for (const folder of ['standard_fonts', 'cmaps', 'wasm']) {
  cpSync(join(source, folder), join(target, folder), { recursive: true })
}
