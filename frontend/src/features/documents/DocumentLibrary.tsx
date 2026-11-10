import { useState } from 'react'
import { Link } from 'react-router-dom'

import { DocumentIcon } from '../../components/icons/Icons'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { DropZone } from '../../components/ui/DropZone'
import { EmptyState } from '../../components/ui/EmptyState'
import { SelectField, TextField } from '../../components/ui/Field'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import { NOT_REGISTERED, formatShortDate } from '../assets/labels'
import type { AssetDetail } from '../assets/types'
import { useResource } from '../assets/useResource'
import { documentsApi } from './api'
import {
  ACCEPTED_EXTENSIONS,
  DOCUMENT_CATEGORY_LABELS,
  formatBytes,
  formatDocumentDate,
} from './labels'
import type { DocumentItem, DocumentUploadResult } from './types'
import { BatchUploadDialog } from './BatchUploadDialog'
import { UploadDialog } from './UploadDialog'
import styles from './Documents.module.css'

export function DocumentLibrary({
  asset,
  onChanged,
}: {
  asset: AssetDetail
  onChanged: () => void
}) {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [reload, setReload] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [dropped, setDropped] = useState<File[] | null>(null)
  const [versionOf, setVersionOf] = useState<DocumentItem | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const documents = useResource(
    (signal) =>
      documentsApi.list(
        asset.id,
        { q: q.trim(), category, include_archived: includeArchived },
        signal,
      ),
    `${asset.id}|${q}|${category}|${includeArchived}|${reload}`,
  )
  const items = documents.data?.items ?? []
  const filtered = Boolean(q.trim() || category)

  function changed() {
    setReload((value) => value + 1)
    onChanged()
  }

  function uploaded(result: DocumentUploadResult) {
    setUploading(false)
    setVersionOf(null)
    setWarnings(result.warnings)
    changed()
  }

  async function toggleArchive(document: DocumentItem) {
    setError(null)
    try {
      if (document.status === 'active') await documentsApi.archive(document.id)
      else await documentsApi.restore(document.id)
      changed()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <Panel
      title="Biblioteca documental"
      description="Originales privados de este motor. No se comparten con su predecesor ni con su sucesor."
      action={<Button onClick={() => setUploading(true)}>Cargar documento</Button>}
    >
      <div className={styles.library}>
        {asset.status !== 'retired' ? (
          <DropZone
            onFiles={setDropped}
            accept={ACCEPTED_EXTENSIONS}
            title="Arrastre aquí documentos de este motor"
            hint="PDF, Word, Excel, CSV, JPG o PNG, hasta 200 MB cada uno. Se guardan sin modificarse."
          />
        ) : null}
        {warnings.map((warning) => (
          <Alert key={warning} tone="info" title="Archivo repetido">
            {warning}
          </Alert>
        ))}
        {error ? (
          <Alert tone="error" title="Operación no realizada">
            {error}
          </Alert>
        ) : null}
        {documents.error ? (
          <Alert tone="error" title="No fue posible cargar los documentos">
            {documents.error}
          </Alert>
        ) : null}
        <div className={styles.filters}>
          <TextField
            label="Buscar por título o archivo"
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
          <SelectField
            label="Categoría"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Todas</option>
            {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectField>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => setIncludeArchived(event.target.checked)}
            />
            Mostrar archivados
          </label>
        </div>

        {items.length ? (
          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Documentos">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Documento</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Tamaño</th>
                  <th scope="col">Versión</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((document) => {
                  const version = document.current_version
                  return (
                    <tr key={document.id}>
                      <td>
                        <Link
                          className={styles.title}
                          to={`/motores/${asset.id}/documentacion/${document.id}`}
                        >
                          {document.title}
                        </Link>
                        <p className={styles.meta}>
                          {version.original_filename} · {formatShortDate(version.uploaded_at)}
                        </p>
                        {document.status === 'archived' ? (
                          <StatusPill tone="neutral">Archivado</StatusPill>
                        ) : null}
                      </td>
                      <td>{DOCUMENT_CATEGORY_LABELS[document.category]}</td>
                      <td>{formatDocumentDate(document.document_date) ?? NOT_REGISTERED}</td>
                      <td className={styles.nowrap}>{formatBytes(version.size_bytes)}</td>
                      <td>v{version.version_number}</td>
                      <td>
                        <div className={styles.rowActions}>
                          <a
                            className={styles.textAction}
                            href={documentsApi.contentUrl(document.id, version.version_number)}
                            download={version.original_filename}
                            aria-label={`Descargar ${document.title}`}
                          >
                            Descargar
                          </a>
                          {document.status === 'active' ? (
                            <Button
                              variant="ghost"
                              className={styles.small}
                              aria-label={`Nueva versión de ${document.title}`}
                              onClick={() => setVersionOf(document)}
                            >
                              Nueva versión
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            className={styles.small}
                            aria-label={`${document.status === 'active' ? 'Archivar' : 'Restaurar'} ${document.title}`}
                            onClick={() => toggleArchive(document)}
                          >
                            {document.status === 'active' ? 'Archivar' : 'Restaurar'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : documents.loading ? (
          <p className={styles.meta}>Cargando documentos…</p>
        ) : (
          <EmptyState
            badge=""
            titleAs="h3"
            icon={<DocumentIcon />}
            title={filtered ? 'Sin resultados' : 'Este motor aún no tiene documentos'}
            description={
              filtered
                ? 'Ningún documento coincide con la búsqueda.'
                : 'Cargue placa, datasheet, manuales, planos, informes o fotografías.'
            }
          />
        )}
      </div>

      {uploading ? (
        <UploadDialog assetId={asset.id} onClose={() => setUploading(false)} onDone={uploaded} />
      ) : null}
      {dropped ? (
        <BatchUploadDialog
          assetId={asset.id}
          files={dropped}
          onClose={() => setDropped(null)}
          onDone={changed}
        />
      ) : null}
      {versionOf ? (
        <UploadDialog
          assetId={asset.id}
          document={versionOf}
          onClose={() => setVersionOf(null)}
          onDone={uploaded}
        />
      ) : null}
    </Panel>
  )
}
