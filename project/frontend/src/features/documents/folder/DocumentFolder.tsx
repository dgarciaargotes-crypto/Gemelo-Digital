import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../../components/ui/Alert'
import { getErrorMessage } from '../../../services/api'
import { cx } from '../../../utils/cx'
import type { AssetDetail } from '../../assets/types'
import { assetOwner, type DocumentOwner } from './owner'
import { useResource } from '../../assets/useResource'
import { documentsApi } from '../api'
import { MAX_UPLOAD_BYTES, formatBytes, suggestCategory } from '../labels'
import type { DocumentItem } from '../types'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CollapseIcon,
  DownloadIcon,
  ExpandIcon,
  InfoIcon,
} from '../ViewerIcons'
import { FileViewer } from './FileViewer'
import {
  KIND_COLORS,
  KIND_LABELS,
  SORT_LABELS,
  extensionOf,
  fileName,
  filesFromDrop,
  kindOf,
  sha256Hex,
  INVALID_NAME,
  sortDocuments,
  splitName,
  type SortKey,
} from './fileKinds'
import styles from './Folder.module.css'

type ViewMode = 'icons' | 'details'

interface UploadItem {
  key: string
  name: string
  progress: number
  status: 'queued' | 'uploading' | 'done' | 'skipped' | 'error'
  message?: string
}

interface MenuState {
  x: number
  y: number
}

const ALLOWED = new Set(['pdf', 'docx', 'xlsx', 'csv', 'jpg', 'jpeg', 'png'])
const VIEW_KEY = 'gemelo.carpeta.vista'

const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' })

function readView(): ViewMode {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'details' ? 'details' : 'icons'
  } catch {
    return 'icons'
  }
}

function saveView(mode: ViewMode) {
  try {
    window.localStorage.setItem(VIEW_KEY, mode)
  } catch {
    // Sin almacenamiento local: la vista vuelve a «Iconos» al recargar.
  }
}

function extensionOfName(name: string): string {
  return name.toLowerCase().split('.').pop() ?? ''
}

function download(document: DocumentItem) {
  const link = window.document.createElement('a')
  link.href = documentsApi.contentUrl(document.id, document.current_version.version_number)
  link.download = fileName(document)
  window.document.body.appendChild(link)
  link.click()
  link.remove()
}

/** Icono de archivo con la insignia de su tipo (o miniatura si es una imagen). */
function FileIcon({ document, large }: { document: DocumentItem; large?: boolean }) {
  const kind = kindOf(document)
  if (large && kind === 'image') {
    return (
      <span className={styles.thumb}>
        <img
          src={documentsApi.contentUrl(
            document.id,
            document.current_version.version_number,
            'inline',
          )}
          alt=""
          loading="lazy"
          draggable={false}
        />
      </span>
    )
  }
  const color = KIND_COLORS[kind]
  return (
    <svg
      viewBox="0 0 48 56"
      className={large ? styles.iconLarge : styles.iconSmall}
      aria-hidden="true"
    >
      <path
        d="M6 2h26l12 12v38a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
        className={styles.iconPaper}
      />
      <path d="M32 2v10a2 2 0 0 0 2 2h10" className={styles.iconFold} />
      {large ? (
        <>
          <line x1="12" y1="22" x2="36" y2="22" className={styles.iconLine} />
          <line x1="12" y1="28" x2="36" y2="28" className={styles.iconLine} />
        </>
      ) : null}
      <rect x="0" y="33" width="40" height="16" rx="3" fill={color} />
      <text x="20" y="44.5" textAnchor="middle" className={styles.iconText}>
        {extensionOf(document).slice(0, 4)}
      </text>
    </svg>
  )
}

/**
 * Carpeta de documentación del motor (FR-03 / FR-13, rediseño 2026-11-16).
 * Funciona como una carpeta de Windows: se arrastran o eligen archivos (o
 * carpetas completas) y quedan guardados tal cual; no se digita nada. Doble clic
 * abre el archivo en el visor, que admite varias pestañas a la vez.
 */
export function DocumentFolder({
  asset,
  owner: ownerProp,
  onChanged,
}: {
  onChanged?: () => void
} & ({ asset: AssetDetail; owner?: undefined } | { asset?: undefined; owner: DocumentOwner })) {
  const owner = ownerProp ?? assetOwner(asset)
  const [view, setView] = useState<ViewMode>(readView)
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [ascending, setAscending] = useState(true)
  const [query, setQuery] = useState('')
  const [trash, setTrash] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [focusId, setFocusId] = useState<string | null>(null)
  const [openIds, setOpenIds] = useState<string[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [maximized, setMaximized] = useState(false)
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<DocumentItem[] | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; draft: string; extension: string } | null>(
    null,
  )
  const renameDone = useRef(false)
  const [reload, setReload] = useState(0)
  const dragDepth = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const itemRefs = useRef(new Map<string, HTMLElement>())
  const canUpload = owner.canUpload

  const resource = useResource(
    (signal) => documentsApi.listAt(owner.apiBase, { include_archived: true }, signal),
    `${owner.apiBase}|${reload}`,
  )
  const all = useMemo(() => resource.data?.items ?? [], [resource.data])
  const byId = useMemo(() => new Map(all.map((item) => [item.id, item])), [all])
  const active = useMemo(() => all.filter((item) => item.status === 'active'), [all])
  const archivedCount = all.length - active.length

  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('es')
    const pool = all.filter((item) =>
      trash ? item.status === 'archived' : item.status === 'active',
    )
    const filtered = term
      ? pool.filter((item) =>
          `${fileName(item)} ${item.title}`.toLocaleLowerCase('es').includes(term),
        )
      : pool
    return sortDocuments(filtered, sortKey, ascending)
  }, [all, trash, query, sortKey, ascending])

  const selection = selected
    .map((id) => byId.get(id))
    .filter((item): item is DocumentItem => Boolean(item))
  const totalBytes = visible.reduce((sum, item) => sum + item.current_version.size_bytes, 0)
  const openDocs = openIds
    .map((id) => byId.get(id))
    .filter((item): item is DocumentItem => Boolean(item))
  const activeDoc = activeId ? (byId.get(activeId) ?? null) : null

  const refresh = useCallback(() => {
    setReload((value) => value + 1)
    onChanged?.()
  }, [onChanged])

  // Pestañas de archivos que ya no existen en la carpeta (archivados) se cierran.
  useEffect(() => {
    if (!resource.data) return
    const alive = (id: string) => byId.get(id)?.status === 'active'
    setOpenIds((ids) => (ids.every(alive) ? ids : ids.filter(alive)))
  }, [resource.data, byId])

  useEffect(() => {
    if (activeId && !openIds.includes(activeId)) setActiveId(openIds[openIds.length - 1] ?? null)
  }, [openIds, activeId])

  useEffect(() => {
    if (!openIds.length) setMaximized(false)
  }, [openIds.length])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    window.addEventListener('click', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [menu])

  useEffect(() => {
    if (!maximized) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMaximized(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [maximized])

  function changeView(mode: ViewMode) {
    setView(mode)
    saveView(mode)
  }

  function openDocument(document: DocumentItem) {
    if (document.status !== 'active') return
    setOpenIds((ids) => (ids.includes(document.id) ? ids : [...ids, document.id]))
    setActiveId(document.id)
  }

  function closeTab(id: string) {
    setOpenIds((ids) => ids.filter((item) => item !== id))
  }

  /** Anterior / siguiente según el orden de la carpeta; reemplaza la pestaña activa. */
  function step(delta: number) {
    if (!activeDoc) return
    const pool = trash ? sortDocuments(active, sortKey, ascending) : visible
    const index = pool.findIndex((item) => item.id === activeDoc.id)
    if (index < 0 || !pool.length) return
    const next = pool[(index + delta + pool.length) % pool.length]
    setOpenIds((ids) => {
      if (ids.includes(next.id)) return ids
      return ids.map((id) => (id === activeDoc.id ? next.id : id))
    })
    setActiveId(next.id)
    setSelected([next.id])
    setFocusId(next.id)
  }

  function selectItem(document: DocumentItem, event: ReactMouseEvent) {
    setFocusId(document.id)
    if (event.ctrlKey || event.metaKey) {
      setSelected((ids) =>
        ids.includes(document.id) ? ids.filter((id) => id !== document.id) : [...ids, document.id],
      )
      return
    }
    if (event.shiftKey && focusId) {
      const from = visible.findIndex((item) => item.id === focusId)
      const to = visible.findIndex((item) => item.id === document.id)
      if (from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from]
        setSelected(visible.slice(a, b + 1).map((item) => item.id))
        return
      }
    }
    setSelected([document.id])
    // En pantallas táctiles no hay doble clic: un toque abre el archivo.
    if ((event.nativeEvent as PointerEvent).pointerType === 'touch') openDocument(document)
  }

  function focusItem(id: string) {
    setFocusId(id)
    setSelected([id])
    itemRefs.current.get(id)?.focus()
  }

  function startRename(document: DocumentItem) {
    if (!canUpload || document.status !== 'active') return
    const { stem, extension } = splitName(document)
    renameDone.current = false
    setMenu(null)
    setSelected([document.id])
    setFocusId(document.id)
    setRenaming({ id: document.id, draft: stem, extension })
  }

  async function commitRename() {
    if (!renaming || renameDone.current) return
    renameDone.current = true
    const document = byId.get(renaming.id)
    const draft = renaming.draft.trim()
    setRenaming(null)
    itemRefs.current.get(renaming.id)?.focus()
    if (!document || !draft || draft === splitName(document).stem) return
    if (INVALID_NAME.test(draft)) {
      setError('El nombre no puede contener \\ / : * ? " < > |.')
      return
    }
    setError(null)
    try {
      await documentsApi.rename(document.id, `${draft}${renaming.extension}`)
      refresh()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  function cancelRename() {
    renameDone.current = true
    const id = renaming?.id
    setRenaming(null)
    if (id) itemRefs.current.get(id)?.focus()
  }

  /** Campo para escribir el nombre nuevo, en el lugar del nombre (como en Windows). */
  function renameField(document: DocumentItem) {
    if (renaming?.id !== document.id) return null
    return (
      <input
        className={styles.renameInput}
        aria-label={`Nombre nuevo para ${fileName(document)}`}
        value={renaming.draft}
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setRenaming({ ...renaming, draft: event.target.value })}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') void commitRename()
          if (event.key === 'Escape') cancelRename()
        }}
        onBlur={() => void commitRename()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      />
    )
  }

  function onListKey(event: ReactKeyboardEvent) {
    if (!visible.length || renaming) return
    const index = Math.max(
      0,
      visible.findIndex((item) => item.id === focusId),
    )
    const columns = view === 'icons' ? iconColumns() : 1
    let next: number
    switch (event.key) {
      case 'ArrowRight':
        next = index + (view === 'icons' ? 1 : 0)
        break
      case 'ArrowLeft':
        next = index - (view === 'icons' ? 1 : 0)
        break
      case 'ArrowDown':
        next = index + columns
        break
      case 'ArrowUp':
        next = index - columns
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = visible.length - 1
        break
      case 'Enter':
        event.preventDefault()
        selection.forEach(openDocument)
        return
      case 'F2':
        event.preventDefault()
        if (!trash && selection.length === 1) startRename(selection[0])
        return
      case 'Delete':
        event.preventDefault()
        if (!trash && selection.length) setConfirmDelete(selection)
        return
      case 'a':
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault()
          setSelected(visible.map((item) => item.id))
        }
        return
      default:
        return
    }
    event.preventDefault()
    next = Math.min(visible.length - 1, Math.max(0, next))
    focusItem(visible[next].id)
  }

  function iconColumns(): number {
    const first = visible[0] && itemRefs.current.get(visible[0].id)
    if (!first) return 1
    const top = first.getBoundingClientRect().top
    let count = 0
    for (const item of visible) {
      const node = itemRefs.current.get(item.id)
      if (!node || node.getBoundingClientRect().top !== top) break
      count += 1
    }
    return Math.max(1, count)
  }

  function onContextMenu(document: DocumentItem, event: ReactMouseEvent) {
    event.preventDefault()
    if (!selected.includes(document.id)) setSelected([document.id])
    setFocusId(document.id)
    setMenu({ x: event.clientX, y: event.clientY })
  }

  async function archive(documents: DocumentItem[]) {
    setConfirmDelete(null)
    setError(null)
    try {
      for (const document of documents) await documentsApi.archive(document.id)
      setSelected([])
      refresh()
    } catch (caught) {
      setError(getErrorMessage(caught))
      refresh()
    }
  }

  async function restore(documents: DocumentItem[]) {
    setError(null)
    try {
      for (const document of documents) await documentsApi.restore(document.id)
      setSelected([])
      refresh()
    } catch (caught) {
      setError(getErrorMessage(caught))
      refresh()
    }
  }

  async function uploadFiles(files: File[]) {
    if (!files.length || !canUpload) return
    setError(null)
    setTrash(false)
    const stamp = Date.now()
    const queue: UploadItem[] = files.map((file, index) => ({
      key: `${stamp}-${index}`,
      name: file.webkitRelativePath || file.name,
      progress: 0,
      status: 'queued',
    }))
    setUploads((items) => [
      ...items.filter((item) => item.status === 'uploading' || item.status === 'queued'),
      ...queue,
    ])
    const patch = (key: string, change: Partial<UploadItem>) =>
      setUploads((items) => items.map((item) => (item.key === key ? { ...item, ...change } : item)))
    // Archivos de la carpeta por nombre, para reemplazar en lugar de duplicar.
    const byName = new Map(active.map((item) => [fileName(item).toLocaleLowerCase('es'), item]))

    for (const [index, file] of files.entries()) {
      const { key } = queue[index]
      const extension = extensionOfName(file.name)
      if (!ALLOWED.has(extension)) {
        patch(key, {
          status: 'error',
          message: 'Formato no admitido (PDF, Word, Excel, CSV, JPG o PNG).',
        })
        continue
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        patch(key, { status: 'error', message: 'Supera el máximo de 1 GB.' })
        continue
      }
      patch(key, { status: 'uploading' })
      const onProgress = (progress: number) => patch(key, { progress })
      try {
        const existing = byName.get(file.name.toLocaleLowerCase('es'))
        if (existing) {
          const hash = await sha256Hex(file)
          if (hash && hash === existing.current_version.sha256) {
            patch(key, {
              status: 'skipped',
              progress: 100,
              message: 'Ya está en la carpeta (archivo idéntico).',
            })
            continue
          }
          const result = await documentsApi.addVersion(
            existing.id,
            file,
            `Reemplazado desde la carpeta del ${owner.noun}`,
            onProgress,
          )
          byName.set(file.name.toLocaleLowerCase('es'), result.document)
          patch(key, {
            status: 'done',
            progress: 100,
            message: `Reemplazó al archivo con el mismo nombre (versión ${result.document.current_version.version_number}; la anterior se conserva).`,
          })
        } else {
          const result = await documentsApi.createAt(
            owner.apiBase,
            { file, category: suggestCategory(file.name), title: '', documentDate: '', notes: '' },
            onProgress,
          )
          byName.set(file.name.toLocaleLowerCase('es'), result.document)
          patch(key, {
            status: 'done',
            progress: 100,
            message: result.warnings.length ? result.warnings.join(' ') : undefined,
          })
        }
      } catch (caught) {
        patch(key, { status: 'error', message: getErrorMessage(caught) })
      }
    }
    refresh()
  }

  function onDragEnter(event: ReactDragEvent) {
    if (!canUpload || !event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }

  function onDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (!dragDepth.current) setDragging(false)
  }

  async function onDrop(event: ReactDragEvent) {
    if (!canUpload) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const files = await filesFromDrop(event.dataTransfer)
    void uploadFiles(files)
  }

  const busy = uploads.some((item) => item.status === 'uploading' || item.status === 'queued')
  const finished = uploads.filter((item) => item.status !== 'uploading' && item.status !== 'queued')
  const clean =
    uploads.length > 0 && !busy && uploads.every((item) => !item.message && item.status === 'done')

  // Si todo subió sin avisos, la lista de cargas se oculta sola.
  useEffect(() => {
    if (!clean) return
    const timer = window.setTimeout(() => setUploads([]), 4000)
    return () => window.clearTimeout(timer)
  }, [clean])

  function sortBy(key: SortKey) {
    if (key === sortKey) setAscending((value) => !value)
    else {
      setSortKey(key)
      setAscending(key === 'name' || key === 'type')
    }
  }

  const sortMark = (key: SortKey) => (key === sortKey ? (ascending ? ' ▲' : ' ▼') : '')

  const itemProps = (document: DocumentItem) => ({
    ref: (node: HTMLElement | null) => {
      if (node) itemRefs.current.set(document.id, node)
      else itemRefs.current.delete(document.id)
    },
    role: 'option' as const,
    'aria-selected': selected.includes(document.id),
    tabIndex: (focusId ?? visible[0]?.id) === document.id ? 0 : -1,
    title: `${fileName(document)}\n${KIND_LABELS[kindOf(document)]} · ${formatBytes(document.current_version.size_bytes)}`,
    onClick: (event: ReactMouseEvent) => selectItem(document, event),
    onDoubleClick: () => openDocument(document),
    onContextMenu: (event: ReactMouseEvent) => onContextMenu(document, event),
    onFocus: () => setFocusId(document.id),
  })

  const folder = (
    <section
      className={cx(styles.folder, dragging && styles.folderDragging)}
      aria-label={`Carpeta de documentación de ${owner.name}`}
      data-testid="document-folder"
      onDragEnter={onDragEnter}
      onDragOver={(event) => {
        if (canUpload && event.dataTransfer.types.includes('Files')) event.preventDefault()
      }}
      onDragLeave={onDragLeave}
      onDrop={(event) => void onDrop(event)}
    >
      <div className={styles.address}>
        <FolderGlyph />
        <span className={styles.addressPath}>
          {owner.place} <span aria-hidden="true">›</span> {owner.name}{' '}
          <span aria-hidden="true">›</span> <strong>{trash ? 'Papelera' : 'Documentación'}</strong>
        </span>
        <label className={styles.search}>
          <span className={styles.srOnly}>Buscar en la carpeta</span>
          <input
            type="search"
            placeholder="Buscar en la carpeta"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      <div className={styles.toolbar} role="toolbar" aria-label="Acciones de la carpeta">
        {canUpload ? (
          <button
            type="button"
            className={styles.primaryTool}
            onClick={() => fileInput.current?.click()}
          >
            <span aria-hidden="true">＋</span> Subir archivos
          </button>
        ) : null}
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            void uploadFiles(files)
          }}
        />
        <span className={styles.toolSep} aria-hidden="true" />
        {trash ? (
          <button
            type="button"
            className={styles.tool}
            disabled={!selection.length}
            title="Restaurar"
            onClick={() => void restore(selection)}
          >
            <Glyph d={RESTORE} /> <span className={styles.toolText}>Restaurar</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              className={styles.tool}
              disabled={!selection.length}
              title="Abrir"
              onClick={() => selection.forEach(openDocument)}
            >
              <Glyph d={OPEN} /> <span className={styles.toolText}>Abrir</span>
            </button>
            <button
              type="button"
              className={styles.tool}
              disabled={!selection.length}
              title="Descargar"
              onClick={() => selection.forEach(download)}
            >
              <Glyph d={DOWNLOAD} /> <span className={styles.toolText}>Descargar</span>
            </button>
            <button
              type="button"
              className={styles.tool}
              disabled={selection.length !== 1 || !canUpload}
              title="Cambiar nombre (F2)"
              onClick={() => startRename(selection[0])}
            >
              <Glyph d={RENAME} /> <span className={styles.toolText}>Cambiar nombre</span>
            </button>
            <button
              type="button"
              className={styles.tool}
              disabled={!selection.length || !canUpload}
              title="Eliminar"
              onClick={() => setConfirmDelete(selection)}
            >
              <Glyph d={TRASH} /> <span className={styles.toolText}>Eliminar</span>
            </button>
          </>
        )}
        <span className={styles.toolSpacer} />
        <label className={styles.sortField}>
          <span>Ordenar</span>
          <select
            aria-label="Ordenar por"
            value={sortKey}
            onChange={(event) => sortBy(event.target.value as SortKey)}
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={styles.tool}
          aria-label={ascending ? 'Orden ascendente' : 'Orden descendente'}
          onClick={() => setAscending((value) => !value)}
        >
          {ascending ? '▲' : '▼'}
        </button>
        <div className={styles.segmented} role="group" aria-label="Vista">
          <button
            type="button"
            aria-pressed={view === 'icons'}
            onClick={() => changeView('icons')}
            title="Iconos grandes"
          >
            <GridGlyph /> <span>Iconos</span>
          </button>
          <button
            type="button"
            aria-pressed={view === 'details'}
            onClick={() => changeView('details')}
            title="Detalles"
          >
            <ListGlyph /> <span>Detalles</span>
          </button>
        </div>
        <button
          type="button"
          className={cx(styles.tool, trash && styles.toolOn)}
          aria-pressed={trash}
          aria-label={`Papelera${archivedCount ? ` (${archivedCount})` : ''}`}
          title="Papelera: archivos eliminados, se pueden restaurar"
          onClick={() => {
            setTrash((value) => !value)
            setSelected([])
          }}
        >
          <Glyph d={BIN} /> <span className={styles.toolText}>Papelera</span>
          {archivedCount ? <span className={styles.badge}>{archivedCount}</span> : null}
        </button>
      </div>

      {error ? (
        <Alert tone="error" title="Operación no realizada">
          {error}
        </Alert>
      ) : null}
      {resource.error ? (
        <Alert tone="error" title="No fue posible abrir la carpeta">
          {resource.error}
        </Alert>
      ) : null}

      {view === 'details' && visible.length ? (
        <div className={styles.detailsHead}>
          <button type="button" onClick={() => sortBy('name')}>
            Nombre{sortMark('name')}
          </button>
          <button type="button" className={styles.colDate} onClick={() => sortBy('date')}>
            Fecha de carga{sortMark('date')}
          </button>
          <button type="button" className={styles.colType} onClick={() => sortBy('type')}>
            Tipo{sortMark('type')}
          </button>
          <button type="button" className={styles.colSize} onClick={() => sortBy('size')}>
            Tamaño{sortMark('size')}
          </button>
        </div>
      ) : null}
      <div
        className={cx(styles.items, view === 'icons' ? styles.itemsIcons : styles.itemsDetails)}
        role="listbox"
        aria-multiselectable="true"
        aria-label={trash ? 'Archivos en la papelera' : `Archivos del ${owner.noun}`}
        onKeyDown={onListKey}
        onClick={(event) => {
          if (event.target === event.currentTarget) setSelected([])
        }}
      >
        {visible.map((document) =>
          view === 'icons' ? (
            <div
              key={document.id}
              {...itemProps(document)}
              className={cx(styles.tile, openIds.includes(document.id) && styles.isOpen)}
            >
              <FileIcon document={document} large />
              {renameField(document) ?? (
                <span className={styles.tileName}>{fileName(document)}</span>
              )}
            </div>
          ) : (
            <div
              key={document.id}
              {...itemProps(document)}
              className={cx(styles.row, openIds.includes(document.id) && styles.isOpen)}
            >
              <span className={styles.rowName}>
                <FileIcon document={document} />
                {renameField(document) ?? <span>{fileName(document)}</span>}
              </span>
              <span className={styles.colDate}>
                {dateFormat.format(new Date(document.current_version.uploaded_at))}
              </span>
              <span className={styles.colType}>{KIND_LABELS[kindOf(document)]}</span>
              <span className={styles.colSize}>
                {formatBytes(document.current_version.size_bytes)}
              </span>
            </div>
          ),
        )}
        {!visible.length && !resource.loading ? (
          <div className={styles.empty} role="presentation">
            <FolderGlyph large />
            {query.trim() ? (
              <p>Ningún archivo coincide con «{query.trim()}».</p>
            ) : trash ? (
              <p>La papelera está vacía.</p>
            ) : canUpload ? (
              <>
                <p className={styles.emptyTitle}>Esta carpeta está vacía</p>
                <p>
                  Arrastre aquí archivos o carpetas completas, o use <strong>Subir archivos</strong>
                  . PDF, Word, Excel, CSV, JPG o PNG, hasta 1 GB cada uno.
                </p>
              </>
            ) : (
              <p>Este {owner.noun} está retirado y su carpeta no tiene archivos.</p>
            )}
          </div>
        ) : null}
        {!visible.length && resource.loading ? (
          <p className={styles.loading}>Abriendo carpeta…</p>
        ) : null}
      </div>

      {uploads.length ? (
        <div className={styles.uploads} aria-live="polite">
          <div className={styles.uploadsHead}>
            <strong>
              {busy
                ? `Subiendo ${uploads.length - finished.length} de ${uploads.length} archivos…`
                : `${uploads.filter((item) => item.status === 'done').length} de ${uploads.length} archivos subidos`}
            </strong>
            {!busy ? (
              <button type="button" className={styles.linkButton} onClick={() => setUploads([])}>
                Ocultar
              </button>
            ) : null}
          </div>
          <ul>
            {uploads.map((item) => (
              <li key={item.key} className={styles[`up_${item.status}`]}>
                <span className={styles.uploadName}>{item.name}</span>
                {item.status === 'uploading' || item.status === 'queued' ? (
                  <progress
                    max={100}
                    value={item.progress}
                    aria-label={`Progreso de ${item.name}`}
                  />
                ) : (
                  <span className={styles.uploadState}>
                    {item.status === 'done'
                      ? 'Subido'
                      : item.status === 'skipped'
                        ? 'Omitido'
                        : 'No subido'}
                  </span>
                )}
                {item.message ? <span className={styles.uploadMessage}>{item.message}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <footer className={styles.status}>
        <span>
          {visible.length} {visible.length === 1 ? 'elemento' : 'elementos'} ·{' '}
          {formatBytes(totalBytes)}
        </span>
        {selection.length ? (
          <span>
            {selection.length} {selection.length === 1 ? 'seleccionado' : 'seleccionados'}
          </span>
        ) : null}
        <span className={styles.statusHint}>
          Doble clic para abrir · clic derecho para más opciones
        </span>
      </footer>

      {dragging ? (
        <div className={styles.dropOverlay} aria-hidden="true">
          <FolderGlyph large />
          <p>Suelte para guardar en la carpeta de {owner.name}</p>
        </div>
      ) : null}
    </section>
  )

  return (
    <div className={cx(styles.shell, openDocs.length > 0 && styles.shellSplit)}>
      {folder}

      {activeDoc && openDocs.length ? (
        <section
          className={cx(styles.viewerPane, maximized && styles.viewerMax)}
          aria-label="Visor de archivos"
        >
          <nav className={styles.tabs} aria-label="Archivos abiertos">
            {openDocs.map((document) => (
              <div
                key={document.id}
                className={cx(styles.tab, document.id === activeDoc.id && styles.tabActive)}
              >
                <button
                  type="button"
                  aria-current={document.id === activeDoc.id ? 'true' : undefined}
                  className={styles.tabLabel}
                  onClick={() => setActiveId(document.id)}
                  title={fileName(document)}
                >
                  <FileIcon document={document} />
                  <span>{fileName(document)}</span>
                </button>
                <button
                  type="button"
                  className={styles.tabClose}
                  aria-label={`Cerrar ${fileName(document)}`}
                  onClick={() => closeTab(document.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </nav>
          <div className={styles.viewerBar}>
            <button
              type="button"
              className={styles.iconTool}
              onClick={() => step(-1)}
              aria-label="Archivo anterior"
              title="Archivo anterior"
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className={styles.iconTool}
              onClick={() => step(1)}
              aria-label="Archivo siguiente"
              title="Archivo siguiente"
            >
              <ChevronRightIcon />
            </button>
            <strong
              className={styles.viewerName}
              title={`${KIND_LABELS[kindOf(activeDoc)]} · ${formatBytes(activeDoc.current_version.size_bytes)} · cargado el ${dateFormat.format(new Date(activeDoc.current_version.uploaded_at))}${activeDoc.current_version.version_number > 1 ? ` · versión ${activeDoc.current_version.version_number}` : ''}`}
            >
              {fileName(activeDoc)}
            </strong>
            <Link
              className={styles.iconTool}
              to={`${owner.pagePath}/${activeDoc.id}`}
              aria-label="Detalles y versiones"
              title="Detalles y versiones"
            >
              <InfoIcon />
            </Link>
            <button
              type="button"
              className={styles.iconTool}
              onClick={() => download(activeDoc)}
              aria-label="Descargar"
              title="Descargar"
            >
              <DownloadIcon />
            </button>
            <button
              type="button"
              className={styles.iconTool}
              aria-label={maximized ? 'Salir de pantalla completa' : 'Pantalla completa'}
              title={maximized ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'}
              onClick={() => setMaximized((value) => !value)}
            >
              {maximized ? <CollapseIcon /> : <ExpandIcon />}
            </button>
            <button
              type="button"
              className={styles.iconTool}
              onClick={() => setOpenIds([])}
              aria-label="Cerrar todo"
              title="Cerrar todos los archivos"
            >
              <CloseIcon />
            </button>
          </div>
          <div className={styles.viewerBody}>
            <FileViewer key={activeDoc.id} document={activeDoc} />
          </div>
        </section>
      ) : null}

      {menu ? (
        <div
          className={styles.menu}
          role="menu"
          style={{
            left: Math.min(menu.x, window.innerWidth - 220),
            top: Math.min(menu.y, window.innerHeight - 200),
          }}
          onClick={(event) => event.stopPropagation()}
        >
          {trash ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                void restore(selection)
              }}
            >
              Restaurar
            </button>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null)
                  selection.forEach(openDocument)
                }}
              >
                <strong>Abrir</strong>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null)
                  selection.forEach(download)
                }}
              >
                Descargar
              </button>
              {selection.length === 1 ? (
                <Link
                  role="menuitem"
                  to={`${owner.pagePath}/${selection[0].id}`}
                  onClick={() => setMenu(null)}
                >
                  Detalles y versiones
                </Link>
              ) : null}
              {selection.length === 1 && canUpload ? (
                <button type="button" role="menuitem" onClick={() => startRename(selection[0])}>
                  Cambiar nombre
                </button>
              ) : null}
              {canUpload ? (
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuDanger}
                  onClick={() => {
                    setMenu(null)
                    setConfirmDelete(selection)
                  }}
                >
                  Eliminar
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {confirmDelete ? (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Eliminar archivos"
          onClick={() => setConfirmDelete(null)}
        >
          <div className={styles.dialog} onClick={(event) => event.stopPropagation()}>
            <h3>
              ¿Mover{' '}
              {confirmDelete.length === 1
                ? `«${fileName(confirmDelete[0])}»`
                : `${confirmDelete.length} archivos`}{' '}
              a la papelera?
            </h3>
            <p>No se borra nada: el original se conserva y se puede restaurar desde la Papelera.</p>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.tool} onClick={() => setConfirmDelete(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className={styles.dangerTool}
                autoFocus
                onClick={() => void archive(confirmDelete)}
              >
                Mover a la papelera
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function FolderGlyph({ large }: { large?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={large ? styles.folderGlyphLarge : styles.folderGlyph}
      aria-hidden="true"
    >
      <path
        d="M2.5 6.5a2 2 0 0 1 2-2h4.6l2 2.2h8.4a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z"
        fill="#ffc20e"
      />
      <path d="M2.5 9h19v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill="#ffd75e" />
    </svg>
  )
}

function GridGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <rect x="1" y="1" width="6" height="6" rx="1" fill="currentColor" />
      <rect x="9" y="1" width="6" height="6" rx="1" fill="currentColor" />
      <rect x="1" y="9" width="6" height="6" rx="1" fill="currentColor" />
      <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" />
    </svg>
  )
}

function ListGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <rect x="1" y="2" width="14" height="2.4" rx="1" fill="currentColor" />
      <rect x="1" y="6.8" width="14" height="2.4" rx="1" fill="currentColor" />
      <rect x="1" y="11.6" width="14" height="2.4" rx="1" fill="currentColor" />
    </svg>
  )
}

const OPEN =
  'M4 6.5A1.5 1.5 0 0 1 5.5 5h3.6l1.6 1.8h7.8A1.5 1.5 0 0 1 20 8.3V17a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17zM9 12.5h6m-2.5-2.5 2.5 2.5-2.5 2.5'
const DOWNLOAD = 'M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14'
const RENAME = 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14.5 7.5l3 3'
const TRASH = 'M5 7h14M10 7V5h4v2m-7 0 1 12.5h8L17 7M10.5 10.5v6M13.5 10.5v6'
const BIN =
  'M4.5 8h15l-1.3 11a1.5 1.5 0 0 1-1.5 1.3H7.3A1.5 1.5 0 0 1 5.8 19zM3.5 5h17M9 12l3 3 3-3'
const RESTORE = 'M5 12a7 7 0 1 0 2.1-5M5 4v4h4'

function Glyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}
