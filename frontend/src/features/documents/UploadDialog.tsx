import { useState, type ChangeEvent, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { getErrorMessage } from '../../services/api'
import { documentsApi } from './api'
import {
  ACCEPTED_EXTENSIONS,
  DOCUMENT_CATEGORY_LABELS,
  MAX_UPLOAD_BYTES,
  formatBytes,
} from './labels'
import type { DocumentItem, DocumentUploadResult } from './types'
import styles from './Documents.module.css'

interface UploadDialogProps {
  assetId: string
  /** Si existe, el archivo se agrega como nueva versión de este documento. */
  document?: DocumentItem
  onClose: () => void
  onDone: (result: DocumentUploadResult) => void
}

export function UploadDialog({ assetId, document, onClose, onDone }: UploadDialogProps) {
  const [file, setFile] = useState<File | null>(null)
  const [category, setCategory] = useState('')
  const [title, setTitle] = useState('')
  const [documentDate, setDocumentDate] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const busy = progress !== null

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null
    setError(
      selected && selected.size > MAX_UPLOAD_BYTES
        ? `El archivo pesa ${formatBytes(selected.size)} y el límite es 200 MB.`
        : null,
    )
    setFile(selected && selected.size <= MAX_UPLOAD_BYTES ? selected : null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!file) {
      setError('Seleccione un archivo.')
      return
    }
    if (!document && !category) {
      setError('Seleccione la categoría del documento.')
      return
    }
    setError(null)
    setProgress(0)
    try {
      const result = document
        ? await documentsApi.addVersion(document.id, file, notes, setProgress)
        : await documentsApi.create(
            assetId,
            { file, category, title, documentDate, notes },
            setProgress,
          )
      onDone(result)
    } catch (caught) {
      setError(getErrorMessage(caught))
      setProgress(null)
    }
  }

  return (
    <Dialog
      open
      onClose={busy ? () => undefined : onClose}
      title={document ? `Nueva versión de «${document.title}»` : 'Cargar documento'}
      description="El archivo se conserva exactamente como se carga. Una versión nueva nunca reemplaza ni borra las anteriores."
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        {error ? (
          <Alert tone="error" title="No se cargó el archivo">
            {error}
          </Alert>
        ) : null}
        <div>
          <label className={styles.fileLabel} htmlFor="document-file">
            Archivo original <span aria-hidden="true">*</span>
          </label>
          <input
            id="document-file"
            className={styles.fileInput}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            required
            disabled={busy}
            onChange={pick}
          />
          <p className={styles.meta}>PDF, DOCX, XLSX, CSV, JPG, JPEG o PNG. Máximo 200 MB.</p>
        </div>
        {!document ? (
          <>
            <SelectField
              label="Categoría"
              required
              value={category}
              disabled={busy}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">Seleccione…</option>
              {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Título"
              value={title}
              maxLength={255}
              disabled={busy}
              hint="Si lo deja vacío se usa el nombre del archivo."
              onChange={(event) => setTitle(event.target.value)}
            />
            <TextField
              label="Fecha del documento"
              type="date"
              value={documentDate}
              disabled={busy}
              onChange={(event) => setDocumentDate(event.target.value)}
            />
          </>
        ) : null}
        <TextAreaField
          label="Notas"
          value={notes}
          maxLength={2000}
          disabled={busy}
          onChange={(event) => setNotes(event.target.value)}
        />
        {busy ? (
          <div>
            <progress
              className={styles.progress}
              max={100}
              value={progress}
              aria-label="Progreso de la carga"
            />
            <p className={styles.meta} role="status">
              {progress < 100 ? `Cargando… ${progress} %` : 'Verificando y guardando el original…'}
            </p>
          </div>
        ) : null}
        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {document ? 'Cargar versión' : 'Cargar documento'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
