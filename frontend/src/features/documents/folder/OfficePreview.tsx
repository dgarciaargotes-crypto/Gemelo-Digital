import DOMPurify from 'dompurify'
import mammoth from 'mammoth'
import readXlsxFile from 'read-excel-file/browser'
import { useEffect, useState } from 'react'

import styles from './Folder.module.css'

/*
 * Vistas previas de Word, Excel y CSV. Solo se leen datos: no se ejecutan macros
 * ni fórmulas, y el HTML que se obtiene del Word se depura antes de mostrarlo
 * (DOCUMENT_MANAGEMENT §4.5). El archivo original no cambia.
 */

type Sheet = { name: string; rows: string[][] }

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'word'; html: string }
  | { status: 'sheets'; sheets: Sheet[] }

const BOM = new RegExp('^\uFEFF')
const MAX_ROWS = 2000
const MAX_COLUMNS = 60

function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) {
    return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short' }).format(value)
  }
  if (typeof value === 'number') {
    return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 }).format(value)
  }
  return String(value)
}

/** CSV con separador detectado (coma o punto y coma) y comillas dobles. */
function parseCsv(text: string): string[][] {
  const firstLine = text.slice(0, text.indexOf('\n') >>> 0)
  const separator =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"'
        i += 1
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === separator) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      if (rows.length >= MAX_ROWS) break
    } else {
      cell += char
    }
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(BOM, '')
  } catch {
    // Excel en Windows suele guardar CSV en Windows-1252.
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

export function OfficePreview({ url, kind }: { url: string; kind: 'word' | 'excel' | 'csv' }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [sheetIndex, setSheetIndex] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })
    setSheetIndex(0)
    ;(async () => {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const buffer = await response.arrayBuffer()
      if (kind === 'word') {
        const result = await mammoth.convertToHtml(
          { arrayBuffer: buffer },
          // Las imágenes incrustadas se muestran desde el propio archivo.
          { convertImage: mammoth.images.dataUri },
        )
        const html = DOMPurify.sanitize(result.value, {
          USE_PROFILES: { html: true },
          FORBID_TAGS: ['style', 'form', 'input', 'button'],
          ALLOWED_URI_REGEXP: /^(?:data:image\/(?:png|jpe?g|gif);base64,|https?:|mailto:|#)/i,
        })
        return { status: 'word', html } as State
      }
      if (kind === 'excel') {
        const sheets = await readXlsxFile(buffer)
        return {
          status: 'sheets',
          sheets: sheets.map((sheet) => ({
            name: sheet.sheet,
            rows: sheet.data
              .slice(0, MAX_ROWS)
              .map((row) => row.slice(0, MAX_COLUMNS).map((value) => cellText(value))),
          })),
        } as State
      }
      return {
        status: 'sheets',
        sheets: [{ name: 'CSV', rows: parseCsv(decodeText(buffer)) }],
      } as State
    })()
      .then((next) => {
        if (!controller.signal.aborted) setState(next)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({
            status: 'error',
            message:
              'No fue posible mostrar este archivo en la aplicación. Puede descargarlo y abrirlo en su equipo.',
          })
        }
      })
    return () => controller.abort()
  }, [url, kind])

  if (state.status === 'loading') return <p className={styles.previewMessage}>Abriendo archivo…</p>
  if (state.status === 'error') return <p className={styles.previewMessage}>{state.message}</p>
  if (state.status === 'word') {
    return (
      <div className={styles.wordStage}>
        {/* HTML depurado con DOMPurify: sin scripts, estilos ni formularios. */}
        <article className={styles.wordPage} dangerouslySetInnerHTML={{ __html: state.html }} />
      </div>
    )
  }

  const sheet = state.sheets[Math.min(sheetIndex, state.sheets.length - 1)]
  const columns = sheet ? Math.max(0, ...sheet.rows.map((row) => row.length)) : 0
  return (
    <div className={styles.sheetStage}>
      {sheet && sheet.rows.length ? (
        <div
          className={styles.sheetScroll}
          tabIndex={0}
          role="region"
          aria-label={`Hoja ${sheet.name}`}
        >
          <table className={styles.sheetTable}>
            <thead>
              <tr>
                <th aria-label="Fila" />
                {Array.from({ length: columns }, (_, index) => (
                  <th key={index} scope="col">
                    {columnName(index)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  <th scope="row">{rowIndex + 1}</th>
                  {Array.from({ length: columns }, (_, index) => (
                    <td key={index}>{row[index] ?? ''}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.previewMessage}>La hoja está vacía.</p>
      )}
      {state.sheets.length > 1 ? (
        <div className={styles.sheetTabs} role="tablist" aria-label="Hojas del libro">
          {state.sheets.map((item, index) => (
            <button
              key={item.name}
              type="button"
              role="tab"
              aria-selected={index === sheetIndex}
              className={index === sheetIndex ? styles.sheetTabActive : styles.sheetTab}
              onClick={() => setSheetIndex(index)}
            >
              {item.name}
            </button>
          ))}
        </div>
      ) : null}
      {sheet && sheet.rows.length >= MAX_ROWS ? (
        <p className={styles.previewNote}>
          Se muestran las primeras {MAX_ROWS} filas. Descargue el archivo para verlo completo.
        </p>
      ) : null}
    </div>
  )
}

function columnName(index: number): string {
  let name = ''
  let value = index + 1
  while (value > 0) {
    const rest = (value - 1) % 26
    name = String.fromCharCode(65 + rest) + name
    value = Math.floor((value - 1) / 26)
  }
  return name
}
