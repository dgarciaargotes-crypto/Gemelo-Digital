import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { cx } from '../../utils/cx'
import styles from './Documents.module.css'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const ASSETS = `${import.meta.env.BASE_URL}pdfjs`
const MIN_SCALE = 0.25
const MAX_SCALE = 4
const SCALE_STEP = 0.25
const STAGE_PADDING = 32

type Fit = 'width' | 'page' | null

interface SearchHit {
  page: number
  count: number
}

function normalizeText(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

/** Dibuja el original en pantalla. El archivo descargado no cambia en ningún caso. */
export function PdfViewer({ url, title }: { url: string; title: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [pageDraft, setPageDraft] = useState('1')
  const [scale, setScale] = useState(1)
  const [fit, setFit] = useState<Fit>('width')
  const [rotation, setRotation] = useState(0)
  const [query, setQuery] = useState('')
  const [activeQuery, setActiveQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [hitIndex, setHitIndex] = useState(0)
  const [searching, setSearching] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const task = pdfjs.getDocument({
      url,
      // El backend entrega el original completo tras comprobar su hash.
      disableRange: true,
      disableStream: true,
      // Fuentes incluidas: el mismo PDF se dibuja igual en todos los equipos.
      useSystemFonts: false,
      standardFontDataUrl: `${ASSETS}/standard_fonts/`,
      cMapUrl: `${ASSETS}/cmaps/`,
      cMapPacked: true,
      wasmUrl: `${ASSETS}/wasm/`,
    })
    let cancelled = false
    task.promise
      .then((loaded) => {
        if (cancelled) return
        setPdf(loaded)
        setPageNumber(1)
        setPageDraft('1')
      })
      .catch(() => {
        if (!cancelled) setError('No fue posible abrir este PDF en el visor. Puede descargarlo.')
      })
    return () => {
      cancelled = true
      void task.destroy()
    }
  }, [url])

  useEffect(() => {
    if (!pdf) return
    let cancelled = false
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null =
      null
    let textLayer: pdfjs.TextLayer | null = null

    async function draw(document: PDFDocumentProxy) {
      const page = await document.getPage(pageNumber)
      if (cancelled) return
      const angle = (page.rotate + rotation) % 360
      const base = page.getViewport({ scale: 1, rotation: angle })
      const stage = stageRef.current
      const canvas = canvasRef.current
      const frame = frameRef.current
      const text = textRef.current
      if (!stage || !canvas || !frame || !text) return

      let effective = scale
      if (fit) {
        const width = (stage.clientWidth - STAGE_PADDING) / base.width
        const height = (stage.clientHeight - STAGE_PADDING) / base.height
        effective = Math.max(MIN_SCALE, fit === 'width' ? width : Math.min(width, height))
      }
      const viewport = page.getViewport({ scale: effective, rotation: angle })
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.floor(viewport.width * ratio)
      canvas.height = Math.floor(viewport.height * ratio)
      canvas.style.width = `${Math.floor(viewport.width)}px`
      canvas.style.height = `${Math.floor(viewport.height)}px`
      frame.style.width = canvas.style.width
      frame.style.height = canvas.style.height

      renderTask = page.render({
        canvas,
        viewport: page.getViewport({ scale: effective * ratio, rotation: angle }),
      })
      await renderTask.promise
      if (cancelled) return

      text.replaceChildren()
      text.style.setProperty('--total-scale-factor', String(effective))
      text.style.setProperty('--scale-round-x', '1px')
      text.style.setProperty('--scale-round-y', '1px')
      textLayer = new pdfjs.TextLayer({
        textContentSource: page.streamTextContent(),
        container: text,
        viewport,
      })
      await textLayer.render()
      if (cancelled || !activeQuery) return
      const term = normalizeText(activeQuery)
      for (const span of text.querySelectorAll('span')) {
        if (normalizeText(span.textContent ?? '').includes(term)) span.classList.add(styles.hit)
      }
    }

    draw(pdf).catch((caught: unknown) => {
      const name = (caught as { name?: string } | null)?.name
      if (!cancelled && name !== 'RenderingCancelledException') {
        setError('No fue posible dibujar esta página.')
      }
    })
    return () => {
      cancelled = true
      renderTask?.cancel()
      textLayer?.cancel()
    }
  }, [pdf, pageNumber, scale, fit, rotation, activeQuery])

  function goTo(target: number) {
    if (!pdf) return
    const next = Math.min(Math.max(1, target), pdf.numPages)
    setPageNumber(next)
    setPageDraft(String(next))
  }

  function zoom(delta: number) {
    setFit(null)
    setScale((value) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value + delta)))
  }

  function submitPage(event: FormEvent) {
    event.preventDefault()
    const target = Number.parseInt(pageDraft, 10)
    if (Number.isNaN(target)) setPageDraft(String(pageNumber))
    else goTo(target)
  }

  async function search(event: FormEvent) {
    event.preventDefault()
    const term = normalizeText(query.trim())
    if (!pdf || !term) {
      setHits(null)
      setActiveQuery('')
      return
    }
    setSearching(true)
    const found: SearchHit[] = []
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      const text = normalizeText(
        content.items.map((item) => ('str' in item ? item.str : '')).join(' '),
      )
      const count = text.split(term).length - 1
      if (count) found.push({ page: number, count })
    }
    setSearching(false)
    setHits(found)
    setHitIndex(0)
    setActiveQuery(query.trim())
    if (found.length) goTo(found[0].page)
  }

  function stepHit(delta: number) {
    if (!hits?.length) return
    const next = (hitIndex + delta + hits.length) % hits.length
    setHitIndex(next)
    goTo(hits[next].page)
  }

  if (error) {
    return (
      <Alert tone="error" title="Vista previa no disponible">
        {error}
      </Alert>
    )
  }

  const total = hits?.reduce((sum, hit) => sum + hit.count, 0) ?? 0

  return (
    <div className={styles.viewer}>
      <div className={styles.toolbar} role="toolbar" aria-label="Controles del visor PDF">
        <div className={styles.toolGroup}>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Página anterior"
            disabled={!pdf || pageNumber <= 1}
            onClick={() => goTo(pageNumber - 1)}
          >
            ‹
          </button>
          <form onSubmit={submitPage}>
            <input
              className={styles.pageInput}
              aria-label="Número de página"
              inputMode="numeric"
              value={pageDraft}
              onChange={(event) => setPageDraft(event.target.value)}
              onBlur={() => setPageDraft(String(pageNumber))}
            />
          </form>
          <span className={styles.toolLabel}>de {pdf?.numPages ?? '…'}</span>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Página siguiente"
            disabled={!pdf || pageNumber >= pdf.numPages}
            onClick={() => goTo(pageNumber + 1)}
          >
            ›
          </button>
        </div>
        <div className={styles.toolGroup}>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Reducir zoom"
            disabled={!pdf || (!fit && scale <= MIN_SCALE)}
            onClick={() => zoom(-SCALE_STEP)}
          >
            −
          </button>
          <span className={styles.toolLabel} aria-live="polite">
            {fit === 'width' ? 'Ancho' : fit === 'page' ? 'Página' : `${Math.round(scale * 100)} %`}
          </span>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Aumentar zoom"
            disabled={!pdf || (!fit && scale >= MAX_SCALE)}
            onClick={() => zoom(SCALE_STEP)}
          >
            +
          </button>
          <button
            type="button"
            className={cx(styles.toolButton, fit === 'width' ? styles.toolPressed : undefined)}
            aria-pressed={fit === 'width'}
            onClick={() => setFit('width')}
          >
            Ajustar a ancho
          </button>
          <button
            type="button"
            className={cx(styles.toolButton, fit === 'page' ? styles.toolPressed : undefined)}
            aria-pressed={fit === 'page'}
            onClick={() => setFit('page')}
          >
            Ajustar a página
          </button>
          <button
            type="button"
            className={styles.toolButton}
            onClick={() => setRotation((value) => (value + 90) % 360)}
          >
            Rotar 90°
          </button>
        </div>
        <form className={styles.searchForm} role="search" onSubmit={search}>
          <input
            className={styles.searchInput}
            type="search"
            aria-label="Buscar texto en el PDF"
            placeholder="Buscar en el documento"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="submit" className={styles.toolButton} disabled={!pdf || searching}>
            Buscar
          </button>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Resultado anterior"
            disabled={!hits?.length}
            onClick={() => stepHit(-1)}
          >
            ↑
          </button>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Resultado siguiente"
            disabled={!hits?.length}
            onClick={() => stepHit(1)}
          >
            ↓
          </button>
        </form>
      </div>
      {hits ? (
        <p className={styles.searchStatus} role="status">
          {hits.length
            ? `${total} ${total === 1 ? 'coincidencia' : 'coincidencias'} en ${hits.length} ${hits.length === 1 ? 'página' : 'páginas'}. Resultado ${hitIndex + 1} de ${hits.length}.`
            : 'Sin coincidencias. Si el PDF está escaneado no tiene texto extraíble.'}
        </p>
      ) : null}
      <div ref={stageRef} className={styles.stage} tabIndex={0} aria-label={`Vista de ${title}`}>
        {!pdf ? <p className={styles.stageMessage}>Abriendo documento…</p> : null}
        <div ref={frameRef} className={styles.pageFrame} hidden={!pdf}>
          <canvas ref={canvasRef} role="img" aria-label={`Página ${pageNumber} de ${title}`} />
          <div ref={textRef} className="textLayer" />
        </div>
      </div>
    </div>
  )
}
