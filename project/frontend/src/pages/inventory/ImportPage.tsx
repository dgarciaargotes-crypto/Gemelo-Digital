import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { TextField } from '../../components/ui/Field'
import { LinkButton } from '../../components/ui/LinkButton'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { ApiRequestError, importsApi } from '../../features/assets/api'
import { IMPORT_ROW_LABELS, importRowTone } from '../../features/assets/labels'
import type { Asset, ImportBatch, ImportRow } from '../../features/assets/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { getErrorMessage } from '../../services/api'
import { cx } from '../../utils/cx'
import styles from './ImportPage.module.css'

const STEPS = ['Seleccionar archivo', 'Revisar y corregir', 'Informe final']

const EDITABLE_FIELDS: { key: string; label: string }[] = [
  { key: 'import_key', label: 'Clave de importación' },
  { key: 'unit_code', label: 'Unidad (U1, U2…)' },
  { key: 'name', label: 'Nombre del motor' },
  { key: 'equipment_family', label: 'Familia de equipo' },
  { key: 'plant_tag', label: 'Tag oficial de planta' },
  { key: 'manufacturer', label: 'Fabricante' },
  { key: 'model', label: 'Modelo' },
  { key: 'serial_number', label: 'Número de serie' },
  { key: 'manufacturing_year', label: 'Año de fabricación' },
  { key: 'rated_power_kw', label: 'Potencia (kW)' },
  { key: 'rated_voltage_v', label: 'Tensión (V)' },
  { key: 'rated_current_a', label: 'Corriente (A)' },
  { key: 'frequency_hz', label: 'Frecuencia (Hz)' },
  { key: 'rated_speed_rpm', label: 'Velocidad (rpm)' },
  { key: 'power_factor', label: 'Factor de potencia' },
  { key: 'location', label: 'Ubicación' },
  { key: 'status', label: 'Estado' },
]

type RowFilter = 'all' | 'valid' | 'invalid' | 'duplicate' | 'excluded'

const FILTERS: { key: RowFilter; label: string }[] = [
  { key: 'all', label: 'Todas' },
  { key: 'valid', label: 'Válidas' },
  { key: 'invalid', label: 'Con errores' },
  { key: 'duplicate', label: 'Posibles duplicados' },
  { key: 'excluded', label: 'Excluidas' },
]

function matchesFilter(row: ImportRow, filter: RowFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'excluded') return !row.include
  return row.status === filter
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function cell(row: ImportRow, key: string) {
  const value = row.raw_data[key]
  return value ? value : <span className={styles.missing}>—</span>
}

function Stepper({ current }: { current: number }) {
  return (
    <ol className={styles.steps} aria-label="Pasos de la importación">
      {STEPS.map((label, index) => (
        <li
          key={label}
          className={cx(
            styles.step,
            index === current ? styles.stepActive : undefined,
            index < current ? styles.stepDone : undefined,
          )}
          aria-current={index === current ? 'step' : undefined}
        >
          <span className={styles.stepNumber}>{index < current ? '✓' : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}

function FileStep({ onUploaded }: { onUploaded: (batch: ImportBatch) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; details: string[] } | null>(null)

  function pick(selected: File | undefined | null) {
    setError(null)
    if (!selected) return
    if (!/\.(csv|xlsx)$/i.test(selected.name)) {
      setError({
        message: 'Formato no soportado. Seleccione un archivo .csv o .xlsx.',
        details: [],
      })
      return
    }
    setFile(selected)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    pick(event.dataTransfer.files?.[0])
  }

  async function analyze(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      onUploaded(await importsApi.upload(file))
    } catch (caught) {
      const details =
        caught instanceof ApiRequestError && Array.isArray(caught.details)
          ? (caught.details as { message?: string }[])
              .map((item) => item.message ?? '')
              .filter(Boolean)
          : []
      setError({ message: getErrorMessage(caught), details })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.columns}>
      <Panel
        title="1. Seleccione el archivo"
        description="CSV (separado por punto y coma o coma) o Excel .xlsx, máximo 10 MB. Nada se guarda hasta que confirme."
      >
        <form onSubmit={analyze} className={styles.stack}>
          {error ? (
            <Alert tone="error" title="No fue posible analizar el archivo">
              {error.message}
              {error.details.length ? (
                <ul className={styles.errorList}>
                  {error.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              ) : null}
            </Alert>
          ) : null}
          <label
            className={cx(styles.dropzone, dragging ? styles.dropzoneActive : undefined)}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="visually-hidden"
              onChange={(event) => pick(event.target.files?.[0])}
            />
            <span className={styles.dropTitle}>
              {file ? file.name : 'Arrastre el archivo aquí o haga clic para seleccionarlo'}
            </span>
            <span className={styles.dropNote}>
              {file
                ? `${formatBytes(file.size)} · listo para analizar`
                : 'Formatos aceptados: .csv y .xlsx'}
            </span>
          </label>
          <div className={styles.actions}>
            {file ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFile(null)
                  if (inputRef.current) inputRef.current.value = ''
                }}
              >
                Quitar archivo
              </Button>
            ) : null}
            <Button type="submit" disabled={!file || busy}>
              {busy ? 'Analizando…' : 'Analizar archivo'}
            </Button>
          </div>
        </form>
      </Panel>

      <Panel
        title="Plantilla de inventario"
        tone="subtle"
        description="Use la plantilla oficial para evitar errores de columnas."
      >
        <div className={styles.stack}>
          <div className={styles.actions}>
            <a className={styles.download} href={importsApi.templateUrl('xlsx')}>
              Descargar plantilla Excel
            </a>
            <a className={styles.download} href={importsApi.templateUrl('csv')}>
              Descargar plantilla CSV
            </a>
          </div>
          <ul className={styles.rules}>
            <li>
              Obligatorias: <strong>unidad</strong> y <strong>nombre_motor</strong>.
            </li>
            <li>
              Una fila por motor. Los datos técnicos son opcionales: deje vacío lo que no esté
              verificado.
            </li>
            <li>
              <strong>clave_importacion_temporal</strong> sirve para no duplicar registros al
              repetir una importación; no es un tag oficial.
            </li>
            <li>
              Estados aceptados: EN SERVICIO, FUERA DE SERVICIO, MANTENIMIENTO, RESERVA o vacío.
            </li>
            <li>Decimales con punto o coma (por ejemplo 0,89).</li>
          </ul>
        </div>
      </Panel>
    </div>
  )
}

function RowEditor({
  row,
  onClose,
  onSave,
}: {
  row: ImportRow | null
  onClose: () => void
  onSave: (values: Record<string, string | null>) => Promise<void>
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setValues(row ? { ...row.raw_data } : {})
    setError(null)
  }, [row])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!row) return
    const changes: Record<string, string | null> = {}
    for (const field of EDITABLE_FIELDS) {
      const before = row.raw_data[field.key] ?? ''
      const after = values[field.key] ?? ''
      if (before !== after) changes[field.key] = after.trim() || null
    }
    setBusy(true)
    setError(null)
    try {
      await onSave(changes)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={row !== null}
      onClose={onClose}
      title={row ? `Corregir fila ${row.row_number}` : 'Corregir fila'}
      description="La corrección se aplica a la previsualización; el archivo original no se modifica. La fila se vuelve a validar al guardar."
    >
      {row ? (
        <form onSubmit={submit} className={styles.stack} noValidate>
          {error ? (
            <Alert tone="error" title="No se aplicó la corrección">
              {error}
            </Alert>
          ) : null}
          {row.errors.length ? (
            <Alert tone="info" title="Motivos actuales">
              <ul className={styles.errorList}>
                {row.errors.map((item, index) => (
                  <li key={index}>{item.message}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
          <div className={styles.editGrid}>
            {EDITABLE_FIELDS.map((field) => (
              <TextField
                key={field.key}
                label={field.label}
                required={field.key === 'unit_code' || field.key === 'name'}
                value={values[field.key] ?? ''}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.key]: event.target.value }))
                }
              />
            ))}
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Validando…' : 'Aplicar corrección'}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  )
}

function ReviewStep({
  batch,
  onBatch,
  onConfirmed,
  onCancelled,
}: {
  batch: ImportBatch
  onBatch: (batch: ImportBatch) => void
  onConfirmed: (batch: ImportBatch, created: Asset[]) => void
  onCancelled: () => void
}) {
  const [filter, setFilter] = useState<RowFilter>('all')
  const [editing, setEditing] = useState<ImportRow | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toImport = batch.rows.filter((row) => row.include && row.status === 'valid').length
  const rows = batch.rows.filter((row) => matchesFilter(row, filter))

  async function toggle(row: ImportRow) {
    setError(null)
    try {
      onBatch(await importsApi.updateRow(batch.id, row.id, { include: !row.include }))
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      const result = await importsApi.confirm(batch.id)
      onConfirmed(result.batch, result.created_assets)
    } catch (caught) {
      setConfirmOpen(false)
      setError(getErrorMessage(caught))
      // La base pudo cambiar: se recarga el lote para mostrar el estado revalidado.
      try {
        onBatch(await importsApi.get(batch.id))
      } catch {
        // Se conserva la vista anterior.
      }
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    setBusy(true)
    try {
      await importsApi.cancel(batch.id)
      onCancelled()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
      setCancelOpen(false)
    }
  }

  return (
    <div className={styles.stack}>
      <Panel
        title="2. Revise la previsualización"
        description={`${batch.original_filename} · ${formatBytes(batch.size_bytes)} · SHA-256 ${batch.file_sha256.slice(0, 12)}…`}
      >
        <div className={styles.counters}>
          <div className={styles.counter}>
            <span>Filas leídas</span>
            <strong>{batch.total_rows}</strong>
          </div>
          <div className={cx(styles.counter, styles.counterOk)}>
            <span>Válidas</span>
            <strong>{batch.valid_rows}</strong>
          </div>
          <div className={styles.counter}>
            <span>Con errores</span>
            <strong>{batch.invalid_rows}</strong>
          </div>
          <div className={styles.counter}>
            <span>Posibles duplicados</span>
            <strong>{batch.duplicate_rows}</strong>
          </div>
          <div className={styles.counter}>
            <span>Excluidas</span>
            <strong>{batch.excluded_rows}</strong>
          </div>
          <div className={cx(styles.counter, styles.counterStrong)}>
            <span>Se importarán</span>
            <strong>{toImport}</strong>
          </div>
        </div>
        {batch.warnings?.length ? (
          <Alert tone="info" title="Advertencias del archivo">
            <ul className={styles.errorList}>
              {batch.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </Alert>
        ) : null}
      </Panel>

      {error ? (
        <Alert tone="error" title="Operación no realizada">
          {error}
        </Alert>
      ) : null}

      <Panel
        title="Filas del archivo"
        description="Las filas con errores o duplicados no se importan. Corríjalas o déjelas excluidas."
      >
        <div className={styles.filterTabs} role="group" aria-label="Filtrar filas">
          {FILTERS.map((item) => {
            const count = batch.rows.filter((row) => matchesFilter(row, item.key)).length
            return (
              <button
                key={item.key}
                type="button"
                className={cx(
                  styles.filterTab,
                  filter === item.key ? styles.filterTabActive : undefined,
                )}
                aria-pressed={filter === item.key}
                onClick={() => setFilter(item.key)}
              >
                {item.label} <span className={styles.tabCount}>{count}</span>
              </button>
            )
          })}
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Fila</th>
                <th scope="col">Incluir</th>
                <th scope="col">Resultado</th>
                <th scope="col">Clave</th>
                <th scope="col">Unidad</th>
                <th scope="col">Nombre</th>
                <th scope="col">Tag</th>
                <th scope="col">Fabricante</th>
                <th scope="col">Motivo</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={!row.include ? styles.excluded : undefined}>
                  <td>{row.row_number}</td>
                  <td>
                    <input
                      type="checkbox"
                      className={styles.checkbox}
                      checked={row.include}
                      disabled={row.status !== 'valid'}
                      onChange={() => toggle(row)}
                      aria-label={`Incluir fila ${row.row_number}`}
                    />
                  </td>
                  <td>
                    <StatusPill tone={importRowTone(row.status)}>
                      {IMPORT_ROW_LABELS[row.status]}
                    </StatusPill>
                  </td>
                  <td className={styles.mono}>{cell(row, 'import_key')}</td>
                  <td>{cell(row, 'unit_code')}</td>
                  <td className={styles.nameCol}>{cell(row, 'name')}</td>
                  <td className={styles.mono}>{cell(row, 'plant_tag')}</td>
                  <td>{cell(row, 'manufacturer')}</td>
                  <td className={styles.reason}>
                    {row.errors.length ? (
                      <ul className={styles.errorList}>
                        {row.errors.map((item, index) => (
                          <li key={index}>{item.message}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className={styles.missing}>Sin observaciones</span>
                    )}
                    {row.duplicate_asset_id ? (
                      <Link
                        to={`/inventario/${row.duplicate_asset_id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ver motor existente
                      </Link>
                    ) : null}
                  </td>
                  <td>
                    <Button
                      variant="ghost"
                      className={styles.small}
                      onClick={() => setEditing(row)}
                    >
                      Corregir
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className={styles.footerBar}>
        <Button variant="secondary" onClick={() => setCancelOpen(true)} disabled={busy}>
          Cancelar importación
        </Button>
        <Button onClick={() => setConfirmOpen(true)} disabled={busy || toImport === 0}>
          Confirmar importación ({toImport})
        </Button>
      </div>

      <RowEditor
        row={editing}
        onClose={() => setEditing(null)}
        onSave={async (values) => {
          if (!editing) return
          onBatch(await importsApi.updateRow(batch.id, editing.id, { values }))
          setEditing(null)
        }}
      />

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmar importación"
        description={`Se crearán ${toImport} motores en una sola transacción. Si alguna fila incluida deja de ser válida, no se creará ninguno.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={busy}>
              Volver a revisar
            </Button>
            <Button onClick={confirm} disabled={busy}>
              {busy ? 'Importando…' : `Importar ${toImport} motores`}
            </Button>
          </>
        }
      >
        <p className={styles.note}>
          Todos los motores importados quedan con verificación pendiente. Las filas excluidas, con
          errores o duplicadas se omiten y aparecerán en el informe final.
        </p>
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancelar importación"
        description="El lote se marcará como cancelado y no se creará ningún motor."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={busy}>
              Seguir revisando
            </Button>
            <Button onClick={cancel} disabled={busy}>
              Cancelar importación
            </Button>
          </>
        }
      >
        <p className={styles.note}>Podrá cargar un archivo nuevo después.</p>
      </Dialog>
    </div>
  )
}

function ReportStep({
  batch,
  created,
  onRestart,
}: {
  batch: ImportBatch
  created: Asset[]
  onRestart: () => void
}) {
  const skipped = batch.rows.filter((row) => row.status !== 'imported')
  const excludedValid = skipped.filter((row) => row.status === 'valid').length

  return (
    <div className={styles.stack}>
      <Alert
        tone="success"
        title={`Importación confirmada: ${batch.imported_rows} motores creados`}
      >
        Archivo {batch.original_filename}. Los motores quedaron con verificación pendiente.
      </Alert>
      <Panel title="3. Informe final">
        <div className={styles.counters}>
          <div className={cx(styles.counter, styles.counterOk)}>
            <span>Registros importados</span>
            <strong>{batch.imported_rows}</strong>
          </div>
          <div className={styles.counter}>
            <span>Omitidos por exclusión</span>
            <strong>{excludedValid}</strong>
          </div>
          <div className={styles.counter}>
            <span>Duplicados</span>
            <strong>{batch.duplicate_rows}</strong>
          </div>
          <div className={styles.counter}>
            <span>Filas con errores</span>
            <strong>{batch.invalid_rows}</strong>
          </div>
        </div>
      </Panel>

      {skipped.length ? (
        <Panel title="Filas no importadas" description="Motivo por el que cada fila quedó fuera.">
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Fila</th>
                  <th scope="col">Resultado</th>
                  <th scope="col">Nombre</th>
                  <th scope="col">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {skipped.map((row) => (
                  <tr key={row.id}>
                    <td>{row.row_number}</td>
                    <td>
                      <StatusPill tone="neutral">
                        {row.status === 'valid' ? 'Excluida' : IMPORT_ROW_LABELS[row.status]}
                      </StatusPill>
                    </td>
                    <td>{cell(row, 'name')}</td>
                    <td className={styles.reason}>
                      {row.errors.length
                        ? row.errors.map((item) => item.message).join(' ')
                        : 'Excluida por el usuario.'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      {created.length ? (
        <Panel title="Motores creados">
          <ul className={styles.createdList}>
            {created.map((asset) => (
              <li key={asset.id}>
                <Link to={`/inventario/${asset.id}`}>{asset.name}</Link>
                <span className={styles.missing}> · {asset.unit.code}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <div className={styles.footerBar}>
        <Button variant="secondary" onClick={onRestart}>
          Nueva importación
        </Button>
        <LinkButton to="/inventario">Ver inventario</LinkButton>
      </div>
    </div>
  )
}

export function ImportPage() {
  useDocumentTitle('Importar motores')
  const [params, setParams] = useSearchParams()
  const [batch, setBatch] = useState<ImportBatch | null>(null)
  const [created, setCreated] = useState<Asset[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const batchId = params.get('lote')

  // Permite recargar la página sin perder el lote en revisión.
  useEffect(() => {
    if (!batchId || batch?.id === batchId) return
    importsApi
      .get(batchId)
      .then(setBatch)
      .catch((error: unknown) => setLoadError(getErrorMessage(error)))
  }, [batchId, batch?.id])

  function restart(message: string | null = null) {
    setBatch(null)
    setCreated([])
    setNotice(message)
    setParams({}, { replace: true })
  }

  const step = !batch ? 0 : batch.status === 'confirmed' ? 2 : 1

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Inventario de motores"
        title="Importar motores"
        description="Carga masiva desde CSV o Excel con previsualización. Ningún motor se crea hasta que usted confirme."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Inventario', to: '/inventario' },
          { label: 'Importar' },
        ]}
      />
      <Stepper current={step} />
      {notice ? <Alert tone="info" title={notice} /> : null}
      {loadError ? (
        <Alert
          tone="error"
          title="No fue posible recuperar el lote"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setLoadError(null)
                restart()
              }}
            >
              Empezar de nuevo
            </Button>
          }
        >
          {loadError}
        </Alert>
      ) : null}

      {step === 0 && !loadError ? (
        <FileStep
          onUploaded={(uploaded) => {
            setNotice(null)
            setBatch(uploaded)
            setParams({ lote: uploaded.id }, { replace: true })
          }}
        />
      ) : null}

      {batch && batch.status === 'preview_ready' ? (
        <ReviewStep
          batch={batch}
          onBatch={setBatch}
          onConfirmed={(confirmed, assets) => {
            setBatch(confirmed)
            setCreated(assets)
          }}
          onCancelled={() => restart('Importación cancelada. No se creó ningún motor.')}
        />
      ) : null}

      {batch && (batch.status === 'cancelled' || batch.status === 'failed') ? (
        <Alert
          tone="info"
          title={
            batch.status === 'cancelled'
              ? 'Este lote fue cancelado'
              : 'Este lote falló y se revirtió'
          }
          action={
            <Button variant="secondary" onClick={() => restart()}>
              Nueva importación
            </Button>
          }
        >
          No se creó ningún motor con este lote.
        </Alert>
      ) : null}

      {batch && batch.status === 'confirmed' ? (
        <ReportStep batch={batch} created={created} onRestart={() => restart()} />
      ) : null}
    </div>
  )
}
