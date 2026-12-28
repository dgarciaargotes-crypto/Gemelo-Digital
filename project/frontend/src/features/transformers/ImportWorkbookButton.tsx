import { useRef, useState } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { getErrorMessage } from '../../services/api'
import { transformersApi } from './api'
import styles from './Transformers.module.css'
import type { TransformerImport } from './types'

/**
 * Importa la hoja de vida en Excel (.xlsx). Reemplaza las muestras de la
 * importación anterior; las pruebas digitadas se conservan.
 */
export function ImportWorkbookButton({
  transformerId,
  name,
  onImported,
}: {
  transformerId: string
  name: string
  onImported: () => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<TransformerImport | null>(null)
  const input = useRef<HTMLInputElement>(null)

  async function send(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const record = await transformersApi.importWorkbook(transformerId, file)
      setResult(record)
      onImported()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  function close() {
    if (busy) return
    setOpen(false)
    setError(null)
    setResult(null)
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Importar hoja de vida (Excel)
      </Button>
      <Dialog
        open={open}
        title={`Importar hoja de vida · ${name}`}
        description="Libro de Excel (.xlsx) con la hoja «Inicio» y una hoja por parámetro."
        onClose={close}
        footer={
          <Button variant="secondary" onClick={close} disabled={busy}>
            {result ? 'Listo' : 'Cancelar'}
          </Button>
        }
      >
        {error ? (
          <Alert tone="error" title="No se pudo importar">
            {error}
          </Alert>
        ) : null}
        {result ? (
          <Alert tone="success" title="Hoja de vida importada">
            {result.sample_count} muestras leídas de «{result.original_filename}». Las pruebas
            digitadas en la aplicación se conservaron.
            {result.warnings.length
              ? ` Revise los ${result.warnings.length} avisos en «Notas y origen».`
              : ''}
          </Alert>
        ) : (
          <div
            className={`${styles.drop} ${dragging ? styles.dropActive : ''}`}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              void send(event.dataTransfer.files[0])
            }}
          >
            {busy ? (
              <p>Leyendo el libro… puede tardar unos segundos.</p>
            ) : (
              <>
                <p>Arrastre aquí el archivo .xlsx o elíjalo.</p>
                <Button variant="secondary" onClick={() => input.current?.click()}>
                  Elegir archivo
                </Button>
                <p className={styles.muted}>
                  Se transcribe cada valor con su hoja y celda, sin corregir cifras. Un libro .xls
                  (Excel 97-2003) debe guardarse antes como .xlsx.
                </p>
              </>
            )}
            <input
              ref={input}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              hidden
              onChange={(event) => void send(event.target.files?.[0])}
            />
          </div>
        )}
      </Dialog>
    </>
  )
}
