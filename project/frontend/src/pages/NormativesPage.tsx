import { Suspense, lazy, useMemo, useRef, useState } from 'react'

import { ExternalLinkIcon } from '../components/icons/Icons'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusPill, type StatusTone } from '../components/ui/StatusPill'
import { useResource } from '../features/assets/useResource'
import { formatBytes } from '../features/documents/labels'
import { CloseIcon, DownloadIcon } from '../features/documents/ViewerIcons'
import { evaluationsApi } from '../features/evaluations/api'
import type {
  EditionStatus,
  NormativeFile,
  NormativeFileKind,
  NormativeReference,
} from '../features/evaluations/types'
import { normativesApi } from '../features/normatives/api'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { getErrorMessage } from '../services/api'
import styles from './NormativesPage.module.css'
import { LoadingState } from '../components/ui/LoadingState'

const PdfViewer = lazy(() =>
  import('../features/documents/PdfViewer').then((module) => ({ default: module.PdfViewer })),
)

type Group = 'electrical' | 'thermography' | 'vibration' | 'general'

const GROUPS: { id: Group; label: string; description: string }[] = [
  {
    id: 'electrical',
    label: 'Pruebas eléctricas',
    description: 'Normas que citan los informes de pruebas eléctricas y referencias del catálogo.',
  },
  {
    id: 'thermography',
    label: 'Pruebas termográficas',
    description: 'Inspección termográfica de equipos eléctricos y mecánicos.',
  },
  {
    id: 'vibration',
    label: 'Pruebas de vibraciones',
    description: 'Medición y evaluación de la vibración de máquinas.',
  },
  { id: 'general', label: 'Generales', description: 'Referencias sin un tipo de prueba único.' },
]

const EDITION_STATUS: Record<EditionStatus, { label: string; tone: StatusTone }> = {
  vigente: { label: 'Vigente', tone: 'success' },
  reemplazada: { label: 'Edición reemplazada', tone: 'neutral' },
  retirada: { label: 'Retirada', tone: 'danger' },
  por_verificar: { label: 'Edición por verificar', tone: 'info' },
}

const KIND_LABELS: Record<NormativeFileKind, string> = {
  vista_previa: 'Vista previa oficial',
  norma_completa: 'Norma completa',
  otro: 'Documento',
}

function groupOf(reference: NormativeReference): Group {
  const category = reference.test_category
  return category === 'electrical' || category === 'thermography' || category === 'vibration'
    ? category
    : 'general'
}

function isUrl(value: string | null): value is string {
  return !!value && /^https?:\/\//i.test(value)
}

function matches(reference: NormativeReference, query: string): boolean {
  if (!query) return true
  const haystack = [
    reference.organization,
    reference.code,
    reference.title,
    reference.edition,
    reference.usage_note,
    ...(reference.files ?? []).map((file) => file.title),
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('es')
  return query
    .toLocaleLowerCase('es')
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}

interface Selected {
  file: NormativeFile
  reference: NormativeReference
}

function PdfGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <path d="M6 2h8l5 5v15H6z" fill="#ffffff" stroke="currentColor" strokeWidth="1.4" />
      <path d="M14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="3" y="12" width="13" height="7" rx="1.5" fill="#c00000" />
      <text
        x="9.5"
        y="17.6"
        fill="#ffffff"
        fontFamily="Arial"
        fontSize="5"
        fontWeight="700"
        textAnchor="middle"
      >
        PDF
      </text>
    </svg>
  )
}

function AttachForm({
  reference,
  file,
  onDone,
  onCancel,
}: {
  reference: NormativeReference
  file: File
  onDone: (created: NormativeFile) => void
  onCancel: () => void
}) {
  const [kind, setKind] = useState<NormativeFileKind>('norma_completa')
  const [title, setTitle] = useState(file.name.replace(/\.pdf$/i, ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onDone(await normativesApi.attach(reference.id, file, kind, title))
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.attachForm}>
      <p className={styles.attachFile}>
        <PdfGlyph /> <span>{file.name}</span>
        <span className={styles.muted}>{formatBytes(file.size)}</span>
      </p>
      <label className={styles.field}>
        <span>Qué es</span>
        <select value={kind} onChange={(event) => setKind(event.target.value as NormativeFileKind)}>
          <option value="norma_completa">Norma completa (copia con licencia)</option>
          <option value="vista_previa">Vista previa oficial</option>
          <option value="otro">Otro documento</option>
        </select>
      </label>
      <label className={styles.field}>
        <span>Nombre</span>
        <input value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
      </label>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.attachActions}>
        <Button onClick={() => void save()} disabled={busy}>
          {busy ? 'Adjuntando…' : 'Adjuntar'}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

function NormativeCard({
  reference,
  selectedId,
  onOpen,
  onRemove,
  onChanged,
}: {
  reference: NormativeReference
  selectedId: string | null
  onOpen: (file: NormativeFile) => void
  onRemove: (file: NormativeFile) => void
  onChanged: (created: NormativeFile) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const files = reference.files ?? []
  const status = reference.edition_status ? EDITION_STATUS[reference.edition_status] : null

  return (
    <article className={styles.card} aria-labelledby={`ref-${reference.id}`}>
      <header className={styles.cardHead}>
        <div>
          <h3 id={`ref-${reference.id}`} className={styles.code}>
            {reference.code}
            {reference.edition ? (
              <span className={styles.edition}>:{reference.edition}</span>
            ) : null}
          </h3>
          <p className={styles.title}>{reference.title}</p>
        </div>
        {status ? <StatusPill tone={status.tone}>{status.label}</StatusPill> : null}
      </header>
      {reference.usage_note ? <p className={styles.usage}>{reference.usage_note}</p> : null}

      {files.length ? (
        <ul className={styles.files} aria-label={`PDF de ${reference.code}`}>
          {files.map((file) => (
            <li key={file.id} className={styles.fileRow}>
              <button
                type="button"
                className={styles.fileButton}
                aria-pressed={selectedId === file.id}
                onClick={() => onOpen(file)}
              >
                <PdfGlyph />
                <span className={styles.fileText}>
                  <strong>{file.title}</strong>
                  <span className={styles.muted}>
                    {KIND_LABELS[file.kind]}
                    {file.page_count ? ` · ${file.page_count} págs.` : ''} ·{' '}
                    {formatBytes(file.size_bytes)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => onRemove(file)}
                aria-label={`Quitar ${file.title}`}
                title="Quitar PDF"
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>Sin PDF adjunto.</p>
      )}

      {pending ? (
        <AttachForm
          reference={reference}
          file={pending}
          onCancel={() => setPending(null)}
          onDone={(created) => {
            setPending(null)
            onChanged(created)
          }}
        />
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}

      <footer className={styles.cardActions}>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(event) => {
            const chosen = event.target.files?.[0]
            event.target.value = ''
            if (!chosen) return
            if (!/\.pdf$/i.test(chosen.name) && chosen.type !== 'application/pdf') {
              setError('Solo se adjuntan archivos PDF.')
              return
            }
            setError(null)
            setPending(chosen)
          }}
        />
        <Button variant="secondary" onClick={() => input.current?.click()} disabled={!!pending}>
          Adjuntar PDF
          <span className="visually-hidden"> a {reference.code}</span>
        </Button>
        {isUrl(reference.source_document) ? (
          <a
            className={styles.officialLink}
            href={reference.source_document}
            target="_blank"
            rel="noreferrer"
          >
            Ficha oficial <ExternalLinkIcon />
            <span className="visually-hidden"> de {reference.code} (se abre en otra pestaña)</span>
          </a>
        ) : null}
      </footer>
    </article>
  )
}

/**
 * Sección «Normativas»: las normas de cada tipo de prueba con sus PDF.
 *
 * Las normas completas tienen derechos de autor y se compran al organismo. Aquí
 * se guardan las vistas previas oficiales gratuitas y las copias con licencia
 * que la organización adjunte; ninguna se modifica.
 */
export function NormativesPage() {
  useDocumentTitle('Normativas')
  const [version, setVersion] = useState(0)
  const [group, setGroup] = useState<Group | 'all'>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Selected | null>(null)
  const [confirm, setConfirm] = useState<NormativeFile | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const references = useResource(
    (signal) => evaluationsApi.references(signal),
    `normativas|${version}`,
  )
  const reload = () => setVersion((value) => value + 1)

  const active = useMemo(
    () => (references.data ?? []).filter((item) => item.status === 'active'),
    [references.data],
  )
  const shown = active.filter(
    (item) => (group === 'all' || groupOf(item) === group) && matches(item, query.trim()),
  )
  const totalFiles = active.reduce((sum, item) => sum + (item.files?.length ?? 0), 0)
  const counts = Object.fromEntries(
    GROUPS.map((entry) => [entry.id, active.filter((item) => groupOf(item) === entry.id).length]),
  ) as Record<Group, number>

  const remove = async (file: NormativeFile) => {
    setBusy(true)
    try {
      await normativesApi.remove(file.id)
      if (selected?.file.id === file.id) setSelected(null)
      setConfirm(null)
      setMessage({ tone: 'success', text: `Se quitó «${file.title}».` })
      reload()
    } catch (caught) {
      setMessage({ tone: 'error', text: getErrorMessage(caught) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Recursos"
        title="Normativas"
        description="Normas de las pruebas eléctricas, termográficas y de vibraciones, con sus PDF."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Normativas' }]}
      />

      <Alert tone="info" title="Normas completas: se adjuntan las copias con licencia">
        Las normas IEEE, ISO, IEC, NETA y NEMA tienen derechos de autor y su texto completo se
        compra al organismo. Aquí están las <strong>vistas previas oficiales gratuitas</strong>{' '}
        (portada, índice, alcance y definiciones) y la ficha oficial de cada norma. Use «Adjuntar
        PDF» para guardar la copia completa que GECELCA adquiera.
      </Alert>
      {message ? (
        <Alert tone={message.tone} title={message.tone === 'success' ? 'Listo' : 'No se completó'}>
          {message.text}
        </Alert>
      ) : null}

      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="Tipo de prueba">
          <button type="button" aria-pressed={group === 'all'} onClick={() => setGroup('all')}>
            Todas <span>{active.length}</span>
          </button>
          {GROUPS.filter((entry) => counts[entry.id]).map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={group === entry.id}
              onClick={() => setGroup(entry.id)}
            >
              {entry.label} <span>{counts[entry.id]}</span>
            </button>
          ))}
        </div>
        <input
          className={styles.search}
          type="search"
          placeholder="Buscar norma…"
          aria-label="Buscar norma"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <p className={styles.muted}>
        {active.length} normas · {totalFiles} PDF adjuntos
      </p>

      {references.error ? (
        <Alert tone="error" title="No fue posible cargar las normas">
          {references.error}
        </Alert>
      ) : null}
      {references.loading && !references.data ? <LoadingState label="Cargando normas…" /> : null}

      <div className={selected ? `${styles.layout} ${styles.layoutOpen}` : styles.layout}>
        <div className={styles.list}>
          {GROUPS.map((entry) => {
            const items = shown.filter((item) => groupOf(item) === entry.id)
            if (!items.length) return null
            return (
              <section
                key={entry.id}
                className={`${styles.group} section-divider`}
                aria-labelledby={`grp-${entry.id}`}
              >
                <header className={styles.groupHead}>
                  <h2 id={`grp-${entry.id}`}>{entry.label}</h2>
                  <p className={styles.muted}>{entry.description}</p>
                </header>
                <div className={styles.cards}>
                  {items.map((reference) => (
                    <NormativeCard
                      key={reference.id}
                      reference={reference}
                      selectedId={selected?.file.id ?? null}
                      onOpen={(file) => setSelected({ file, reference })}
                      onRemove={setConfirm}
                      onChanged={(created) => {
                        setMessage({ tone: 'success', text: `Se adjuntó «${created.title}».` })
                        setSelected({ file: created, reference })
                        reload()
                      }}
                    />
                  ))}
                </div>
              </section>
            )
          })}
          {references.data && !shown.length ? (
            <p className={styles.muted}>Ninguna norma coincide con la búsqueda.</p>
          ) : null}
        </div>

        {selected ? (
          <aside className={styles.viewer} aria-label={`Visor: ${selected.file.title}`}>
            <header className={styles.viewerBar}>
              <div className={styles.viewerName}>
                <strong>{selected.file.title}</strong>
                <span className={styles.muted}>
                  {selected.reference.code} · {KIND_LABELS[selected.file.kind]}
                </span>
              </div>
              <a
                className={styles.iconButton}
                href={normativesApi.contentUrl(selected.file.id, true)}
                aria-label="Descargar PDF"
                title="Descargar"
              >
                <DownloadIcon />
              </a>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setSelected(null)}
                aria-label="Cerrar visor"
                title="Cerrar"
              >
                <CloseIcon />
              </button>
            </header>
            {selected.file.source_url ? (
              <p className={styles.viewerSource}>
                Descargado de{' '}
                <a href={selected.file.source_url} target="_blank" rel="noreferrer">
                  {new URL(selected.file.source_url).hostname}
                </a>
                {selected.file.kind === 'vista_previa'
                  ? ' · Extracto gratuito; el texto completo se compra al organismo.'
                  : ''}
              </p>
            ) : null}
            <div className={styles.viewerBody}>
              <Suspense fallback={<p className={styles.muted}>Abriendo PDF…</p>}>
                <PdfViewer
                  key={selected.file.id}
                  url={normativesApi.contentUrl(selected.file.id)}
                  title={selected.file.title}
                />
              </Suspense>
            </div>
          </aside>
        ) : null}
      </div>

      {confirm ? (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Quitar PDF"
          onClick={() => (busy ? null : setConfirm(null))}
        >
          <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
            <h3>¿Quitar «{confirm.title}»?</h3>
            <p>
              El PDF deja de aparecer en la sección. El archivo original se conserva en el
              almacenamiento y la acción queda registrada en la auditoría.
            </p>
            <div className={styles.modalActions}>
              <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>
                Cancelar
              </Button>
              <Button onClick={() => void remove(confirm)} disabled={busy}>
                {busy ? 'Quitando…' : 'Quitar PDF'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
