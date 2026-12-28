import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'

import { Alert } from '../../components/ui/Alert'
import styles from './Documents.module.css'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  ExitFullscreenIcon,
  FitPageIcon,
  FitWidthIcon,
  FullscreenIcon,
  RotateIcon,
  SearchIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from './ViewerIcons'
import { useFullscreen } from './useFullscreen'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const ASSETS = `${import.meta.env.BASE_URL}pdfjs`
const MIN_SCALE = 0.25
const MAX_SCALE = 5
const ZOOM_FACTOR = 1.2
const SIDE_PADDING = 48
const PAGE_GAP = 16

type Fit = 'width' | 'page' | null

interface PageSize {
  width: number
  height: number
}

interface SearchHit {
  page: number
  count: number
}

function normalizeText(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value))
}

/** Una página: se dibuja solo cuando está cerca de la vista y se libera al alejarse. */
function PdfPage({
  pdf,
  number,
  size,
  scale,
  rotation,
  query,
  title,
  rootRef,
  register,
}: {
  pdf: PDFDocumentProxy
  number: number
  size: PageSize
  scale: number
  rotation: number
  query: string
  title: string
  rootRef: RefObject<HTMLDivElement | null>
  register: (number: number, node: HTMLDivElement | null) => void
}) {
  const frameRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(number <= 2)
  const [failed, setFailed] = useState(false)
  const turned = rotation % 180 !== 0
  const width = Math.floor((turned ? size.height : size.width) * scale)
  const height = Math.floor((turned ? size.width : size.height) * scale)

  useEffect(() => {
    const node = frameRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: rootRef.current,
      rootMargin: '1200px 0px',
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [rootRef])

  useEffect(() => {
    const canvas = canvasRef.current
    const text = textRef.current
    if (!canvas || !text) return
    if (!near) {
      // Fuera de la vista: se libera la memoria del lienzo.
      canvas.width = 0
      canvas.height = 0
      text.replaceChildren()
      return
    }
    let cancelled = false
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null =
      null
    let textLayer: pdfjs.TextLayer | null = null

    async function draw() {
      const page = await pdf.getPage(number)
      if (cancelled || !canvas || !text) return
      const angle = (page.rotate + rotation) % 360
      const viewport = page.getViewport({ scale, rotation: angle })
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.floor(viewport.width * ratio)
      canvas.height = Math.floor(viewport.height * ratio)
      canvas.style.width = `${Math.floor(viewport.width)}px`
      canvas.style.height = `${Math.floor(viewport.height)}px`
      renderTask = page.render({
        canvas,
        viewport: page.getViewport({ scale: scale * ratio, rotation: angle }),
      })
      await renderTask.promise
      if (cancelled) return
      text.replaceChildren()
      text.style.setProperty('--total-scale-factor', String(scale))
      text.style.setProperty('--scale-round-x', '1px')
      text.style.setProperty('--scale-round-y', '1px')
      textLayer = new pdfjs.TextLayer({
        textContentSource: page.streamTextContent(),
        container: text,
        viewport,
      })
      await textLayer.render()
      if (cancelled || !query) return
      const term = normalizeText(query)
      for (const span of text.querySelectorAll('span')) {
        if (normalizeText(span.textContent ?? '').includes(term)) span.classList.add(styles.hit)
      }
    }

    draw().catch((caught: unknown) => {
      const name = (caught as { name?: string } | null)?.name
      if (!cancelled && name !== 'RenderingCancelledException') setFailed(true)
    })
    return () => {
      cancelled = true
      renderTask?.cancel()
      textLayer?.cancel()
    }
  }, [pdf, number, scale, rotation, query, near])

  return (
    <div
      ref={(node) => {
        frameRef.current = node
        register(number, node)
      }}
      className={styles.pageFrame}
      style={{ width, height }}
      data-page={number}
    >
      <canvas ref={canvasRef} role="img" aria-label={`Página ${number} de ${title}`} />
      <div ref={textRef} className="textLayer" />
      {failed ? <p className={styles.pageError}>No fue posible dibujar esta página.</p> : null}
    </div>
  )
}

/**
 * Visor PDF continuo, como OneDrive: las páginas se recorren con la rueda del
 * ratón y los controles van en una barra flotante solo con iconos. Ctrl + rueda
 * acerca o aleja. El archivo descargado no cambia en ningún caso.
 */
export function PdfViewer({ url, title }: { url: string; title: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [sizes, setSizes] = useState<PageSize[]>([])
  const [error, setError] = useState<string | null>(null)
  const [current, setCurrent] = useState(1)
  const [pageDraft, setPageDraft] = useState('1')
  const [fit, setFit] = useState<Fit>('width')
  const [manualScale, setManualScale] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeQuery, setActiveQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [hitIndex, setHitIndex] = useState(0)
  const [searching, setSearching] = useState(false)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const pageNodes = useRef(new Map<number, HTMLDivElement>())
  const keepPosition = useRef<number | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const shellRef = useRef<HTMLDivElement | null>(null)
  const fullscreen = useFullscreen(shellRef)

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
      .then(async (loaded) => {
        const measured: PageSize[] = []
        for (let number = 1; number <= loaded.numPages; number += 1) {
          const page = await loaded.getPage(number)
          const viewport = page.getViewport({ scale: 1 })
          measured.push({ width: viewport.width, height: viewport.height })
        }
        if (cancelled) return
        setSizes(measured)
        setPdf(loaded)
        setCurrent(1)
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

  // Tamaño del área visible: de él dependen «ajustar al ancho» y «ajustar a página».
  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const measure = () => setStage({ width: node.clientWidth, height: node.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const turned = rotation % 180 !== 0
  const reference = sizes[current - 1] ?? sizes[0]
  const widest = sizes.reduce((max, size) => Math.max(max, turned ? size.height : size.width), 0)
  let scale = manualScale
  if (fit && reference && stage.width) {
    const fitWidth = (stage.width - SIDE_PADDING) / widest
    const refWidth = turned ? reference.height : reference.width
    const refHeight = turned ? reference.width : reference.height
    const fitPage = Math.min(
      (stage.width - SIDE_PADDING) / refWidth,
      (stage.height - SIDE_PADDING) / refHeight,
    )
    scale = clampScale(fit === 'width' ? fitWidth : fitPage)
  }

  // Al acercar, alejar o rotar se conserva el punto del documento que se estaba leyendo.
  const rememberPosition = useCallback(() => {
    const node = stageRef.current
    if (node && node.scrollHeight > 0) keepPosition.current = node.scrollTop / node.scrollHeight
  }, [])

  useLayoutEffect(() => {
    const node = stageRef.current
    if (!node || keepPosition.current === null) return
    node.scrollTop = keepPosition.current * node.scrollHeight
    keepPosition.current = null
  }, [scale, rotation])

  const zoomBy = useCallback(
    (factor: number) => {
      rememberPosition()
      setManualScale(clampScale(scale * factor))
      setFit(null)
    },
    [rememberPosition, scale],
  )

  // Ctrl + rueda: zoom (como en OneDrive). La rueda sola desplaza las páginas.
  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      zoomBy(event.deltaY < 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [zoomBy])

  const register = useCallback((number: number, node: HTMLDivElement | null) => {
    if (node) pageNodes.current.set(number, node)
    else pageNodes.current.delete(number)
  }, [])

  function onScroll() {
    const node = stageRef.current
    if (!node || !pdf) return
    const line = node.scrollTop + node.clientHeight * 0.35
    let visible = 1
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = pageNodes.current.get(number)
      if (!page) continue
      if (page.offsetTop <= line) visible = number
      else break
    }
    if (visible !== current) {
      setCurrent(visible)
      setPageDraft(String(visible))
    }
  }

  function goTo(target: number) {
    if (!pdf) return
    const next = Math.min(Math.max(1, target), pdf.numPages)
    setCurrent(next)
    setPageDraft(String(next))
    const node = stageRef.current
    const page = pageNodes.current.get(next)
    if (node && page) node.scrollTo({ top: page.offsetTop - PAGE_GAP })
  }

  function submitPage(event: FormEvent) {
    event.preventDefault()
    const target = Number.parseInt(pageDraft, 10)
    if (Number.isNaN(target)) setPageDraft(String(current))
    else goTo(target)
  }

  function toggleFit() {
    rememberPosition()
    setFit((value) => (value === 'page' ? 'width' : 'page'))
  }

  function rotate() {
    rememberPosition()
    setRotation((value) => (value + 90) % 360)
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

  function closeSearch() {
    setSearchOpen(false)
    setHits(null)
    setActiveQuery('')
  }

  if (error) {
    return (
      <Alert tone="error" title="Vista previa no disponible">
        {error}
      </Alert>
    )
  }

  const total = hits?.reduce((sum, hit) => sum + hit.count, 0) ?? 0
  const pages = pdf?.numPages ?? 0

  return (
    <div
      ref={shellRef}
      className={`${styles.docShell} ${fullscreen.fallback ? styles.docShellFill : ''}`}
      data-fullscreen={fullscreen.active || undefined}
    >
      <div
        ref={stageRef}
        className={styles.docStage}
        tabIndex={0}
        aria-label={`Vista de ${title}`}
        onScroll={onScroll}
      >
        {!pdf ? <p className={styles.stageMessage}>Abriendo documento…</p> : null}
        {pdf
          ? sizes.map((size, index) => (
              <PdfPage
                key={index + 1}
                pdf={pdf}
                number={index + 1}
                size={size}
                scale={scale}
                rotation={rotation}
                query={activeQuery}
                title={title}
                rootRef={stageRef}
                register={register}
              />
            ))
          : null}
      </div>

      {searchOpen ? (
        <form className={styles.searchPop} role="search" onSubmit={search}>
          <input
            ref={searchInput}
            className={styles.searchPopInput}
            type="search"
            aria-label="Buscar texto en el PDF"
            placeholder="Buscar en el documento"
            value={query}
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeSearch()
            }}
          />
          <button
            type="submit"
            className={styles.popButton}
            aria-label="Buscar"
            title="Buscar"
            disabled={!pdf || searching}
          >
            <SearchIcon />
          </button>
          <button
            type="button"
            className={styles.popButton}
            aria-label="Resultado anterior"
            title="Resultado anterior"
            disabled={!hits?.length}
            onClick={() => stepHit(-1)}
          >
            <ChevronUpIcon />
          </button>
          <button
            type="button"
            className={styles.popButton}
            aria-label="Resultado siguiente"
            title="Resultado siguiente"
            disabled={!hits?.length}
            onClick={() => stepHit(1)}
          >
            <ChevronDownIcon />
          </button>
          <button
            type="button"
            className={styles.popButton}
            aria-label="Cerrar búsqueda"
            title="Cerrar búsqueda"
            onClick={closeSearch}
          >
            <CloseIcon />
          </button>
          {hits ? (
            <p className={styles.searchPopStatus} role="status">
              {hits.length
                ? `${total} ${total === 1 ? 'coincidencia' : 'coincidencias'} en ${hits.length} ${hits.length === 1 ? 'página' : 'páginas'} · ${hitIndex + 1} de ${hits.length}`
                : 'Sin coincidencias. Si el PDF está escaneado no tiene texto extraíble.'}
            </p>
          ) : null}
        </form>
      ) : null}

      <div className={styles.pill} role="toolbar" aria-label="Controles del visor PDF">
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Página anterior"
          title="Página anterior"
          disabled={!pdf || current <= 1}
          onClick={() => goTo(current - 1)}
        >
          <ChevronUpIcon />
        </button>
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Página siguiente"
          title="Página siguiente"
          disabled={!pdf || current >= pages}
          onClick={() => goTo(current + 1)}
        >
          <ChevronDownIcon />
        </button>
        <form className={styles.pillPage} onSubmit={submitPage}>
          <input
            className={styles.pillInput}
            aria-label="Número de página"
            inputMode="numeric"
            value={pageDraft}
            onChange={(event) => setPageDraft(event.target.value)}
            onBlur={() => setPageDraft(String(current))}
          />
          <span className={styles.pillTotal}>/ {pages || '…'}</span>
        </form>
        <span className={styles.pillSep} aria-hidden="true" />
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Reducir zoom"
          title="Reducir zoom (Ctrl + rueda)"
          disabled={!pdf || scale <= MIN_SCALE}
          onClick={() => zoomBy(1 / ZOOM_FACTOR)}
        >
          <ZoomOutIcon />
        </button>
        <span className={styles.pillZoom} aria-live="polite">
          {Math.round(scale * 100)} %
        </span>
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Aumentar zoom"
          title="Aumentar zoom (Ctrl + rueda)"
          disabled={!pdf || scale >= MAX_SCALE}
          onClick={() => zoomBy(ZOOM_FACTOR)}
        >
          <ZoomInIcon />
        </button>
        <button
          type="button"
          className={styles.pillButton}
          aria-label={fit === 'page' ? 'Ajustar al ancho' : 'Ajustar a página'}
          title={fit === 'page' ? 'Ajustar al ancho' : 'Ajustar a página'}
          disabled={!pdf}
          onClick={toggleFit}
        >
          {fit === 'page' ? <FitWidthIcon /> : <FitPageIcon />}
        </button>
        <span className={styles.pillSep} aria-hidden="true" />
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Rotar 90°"
          title="Rotar 90°"
          disabled={!pdf}
          onClick={rotate}
        >
          <RotateIcon />
        </button>
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Buscar en el documento"
          title="Buscar en el documento"
          aria-pressed={searchOpen}
          disabled={!pdf}
          onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
        >
          <SearchIcon />
        </button>
        <span className={styles.pillSep} aria-hidden="true" />
        <button
          type="button"
          className={styles.pillButton}
          aria-label={fullscreen.active ? 'Salir de pantalla completa' : 'Pantalla completa'}
          title={fullscreen.active ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'}
          aria-pressed={fullscreen.active}
          onClick={fullscreen.toggle}
        >
          {fullscreen.active ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        </button>
      </div>
    </div>
  )
}
