import { useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { getErrorMessage } from '../../services/api'
import { documentsApi } from './api'
import { DOCUMENT_CATEGORY_LABELS, MAX_UPLOAD_BYTES, formatBytes, suggestCategory } from './labels'
import type { DocumentCategory } from './types'
import styles from './Documents.module.css'

type RowState = 'pending' | 'uploading' | 'done' | 'error'

interface Row {
  file: File
  category: DocumentCategory
  title: string
  state: RowState
  progress: number
  message: string | null
}

function baseTitle(name: string): string {
  return name.replace(/\.[^.]+$/, '').slice(0, 255)
}

/**
 * Carga varios originales arrastrados a la biblioteca de un motor. Cada archivo
 * se valida en el servidor (firma real, tamaño y tipo) y se guarda sin cambios.
 */
export function BatchUploadDialog({
  assetId,
  files,
  onClose,
  onDone,
}: {
  assetId: string
  files: File[]
  onClose: () => void
  onDone: () => void
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    files.map((file) => ({
      file,
      category: suggestCategory(file.name),
      title: baseTitle(file.name),
      state: 'pending',
      progress: 0,
      message: file.size > MAX_UPLOAD_BYTES ? 'Supera el límite de 200 MB.' : null,
    })),
  )
  const [running, setRunning] = useState(false)
  const finished = rows.every((row) => row.state === 'done' || row.state === 'error')

  function update(index: number, patch: Partial<Row>) {
    setRows((previous) => previous.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  async function upload(event: FormEvent) {
    event.preventDefault()
    setRunning(true)
    for (const [index, row] of rows.entries()) {
      if (row.state === 'done') continue
      if (row.file.size > MAX_UPLOAD_BYTES) {
        update(index, { state: 'error', message: 'Supera el límite de 200 MB.' })
        continue
      }
      update(index, { state: 'uploading', progress: 0, message: null })
      try {
        const result = await documentsApi.create(
          assetId,
          { file: row.file, category: row.category, title: row.title, documentDate: '', notes: '' },
          (progress) => update(index, { progress }),
        )
        update(index, {
          state: 'done',
          progress: 100,
          message: result.warnings.length ? result.warnings.join(' ') : null,
        })
      } catch (caught) {
        update(index, { state: 'error', message: getErrorMessage(caught) })
      }
    }
    setRunning(false)
    onDone()
  }

  const okCount = rows.filter((row) => row.state === 'done').length

  return (
    <Dialog
      open
      onClose={running ? () => undefined : onClose}
      title={`Cargar ${files.length} ${files.length === 1 ? 'archivo' : 'archivos'}`}
      description="Confirme la categoría de cada archivo. Los originales se guardan sin modificarse en la biblioteca de este motor."
    >
      <form className={styles.batch} onSubmit={upload} noValidate>
        {finished ? (
          <Alert
            tone={okCount === rows.length ? 'success' : 'error'}
            title={`${okCount} de ${rows.length} archivos cargados`}
          >
            {okCount === rows.length
              ? 'Ya están disponibles en la biblioteca.'
              : 'Revise los archivos con error.'}
          </Alert>
        ) : null}
        <ul className={styles.batchList}>
          {rows.map((row, index) => (
            <li key={`${row.file.name}-${index}`} className={styles.batchRow}>
              <div className={styles.batchName}>
                <strong>{row.file.name}</strong>
                <span className={styles.batchMeta}>{formatBytes(row.file.size)}</span>
              </div>
              <label className={styles.batchField}>
                <span>Título</span>
                <input
                  value={row.title}
                  disabled={running || row.state === 'done'}
                  onChange={(event) => update(index, { title: event.target.value })}
                />
              </label>
              <label className={styles.batchField}>
                <span>Categoría</span>
                <select
                  value={row.category}
                  disabled={running || row.state === 'done'}
                  onChange={(event) =>
                    update(index, { category: event.target.value as DocumentCategory })
                  }
                >
                  {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <span className={styles.batchState} role="status">
                {row.state === 'uploading'
                  ? `Cargando… ${row.progress} %`
                  : row.state === 'done'
                    ? 'Cargado'
                    : row.state === 'error'
                      ? 'Error'
                      : 'Listo para cargar'}
              </span>
              {row.message ? <span className={styles.batchMessage}>{row.message}</span> : null}
            </li>
          ))}
        </ul>
        <div className={styles.batchActions}>
          {finished ? (
            <Button type="button" onClick={onClose}>
              Listo
            </Button>
          ) : (
            <>
              <Button type="submit" disabled={running}>
                {running ? 'Cargando…' : 'Cargar a la biblioteca'}
              </Button>
              <Button type="button" variant="ghost" onClick={onClose} disabled={running}>
                Cancelar
              </Button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  )
}
