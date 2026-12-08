import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { getErrorMessage } from '../../services/api'
import { electricalReportsApi } from './api'
import { CondPill } from './editing'
import styles from './ElectricalReports.module.css'
import { fmtDate } from './format'
import type { ElectricalReport } from './types'
import { ReportNameEditor } from './UnitReportsPanel'

/**
 * Botón «Subir informe» de la unidad (FR-14). Carga el PDF consolidado; el
 * backend lo divide por motor y asigna a cada uno sus pruebas, tablas y gráficas.
 */
export function UploadReportButton({
  unitCode,
  onUploaded,
}: {
  unitCode: string
  onUploaded?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<ElectricalReport | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const send = async (file: File | undefined) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Seleccione el informe en PDF.')
      return
    }
    setBusy(true)
    setError(null)
    setReport(null)
    try {
      const created = await electricalReportsApi.upload(unitCode, file)
      setReport(created)
      onUploaded?.()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const close = () => {
    if (busy) return
    setOpen(false)
    setReport(null)
    setError(null)
  }

  const matched = report?.motors.filter((m) => m.asset_id) ?? []
  const unmatched = report?.motors.filter((m) => !m.asset_id) ?? []

  return (
    <>
      <Button onClick={() => setOpen(true)}>Subir informe de pruebas eléctricas</Button>
      {open ? (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Subir informe"
          onClick={close}
        >
          <div
            className={`${styles.modal} ${styles.uploadModal}`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.modalHeader}>
              <h3>Subir informe de pruebas eléctricas · {unitCode}</h3>
              <button
                type="button"
                className={styles.iconButton}
                onClick={close}
                aria-label="Cerrar"
                disabled={busy}
              >
                ×
              </button>
            </header>
            {!report ? (
              <>
                <p className={styles.muted}>
                  Cargue el PDF consolidado del contratista (todos los motores de la unidad). La
                  aplicación lo divide por motor, extrae datos de placa, resultados OFF-LINE y
                  ON-LINE, conclusiones, tablas, series históricas y espectros, y los asigna a cada
                  motor del inventario. No hay que digitar ningún dato.
                </p>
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
                    <p className={styles.busy}>
                      <span className={styles.spinner} aria-hidden="true" /> Leyendo el informe y
                      repartiéndolo por motor… (puede tardar unos segundos)
                    </p>
                  ) : (
                    <>
                      <p>Arrastre aquí el PDF del informe</p>
                      <Button variant="secondary" onClick={() => input.current?.click()}>
                        Elegir archivo PDF
                      </Button>
                    </>
                  )}
                  <input
                    ref={input}
                    type="file"
                    accept="application/pdf,.pdf"
                    hidden
                    onChange={(event) => void send(event.target.files?.[0])}
                  />
                </div>
                {error ? (
                  <Alert tone="error" title="No se cargó el informe">
                    {error}
                  </Alert>
                ) : null}
              </>
            ) : (
              <>
                <Alert tone="success" title="Informe cargado y distribuido">
                  {report.title ?? report.original_filename} · pruebas hasta{' '}
                  {fmtDate(report.test_date)} · {report.page_count} páginas · {report.motors.length}{' '}
                  motores en el informe · {matched.length} asignados.
                </Alert>
                <div className={styles.uploadName}>
                  <span className={styles.uploadNameLabel}>Nombre del informe</span>
                  <ReportNameEditor
                    report={report}
                    onRenamed={(updated) => {
                      setReport(updated)
                      onUploaded?.()
                    }}
                  />
                  <span className={styles.muted}>
                    Se propone automáticamente según el año de las pruebas. Puede cambiarlo ahora o
                    después desde la lista de informes de la unidad.
                  </span>
                </div>
                {report.motors.some((m) => m.discrepancias) ? (
                  <Alert tone="info" title="El PDF se contradice en algunos datos">
                    En {report.motors.filter((m) => m.discrepancias).length} motores el mismo dato
                    aparece con valores distintos (por ejemplo, el resumen repite la campaña
                    anterior y el anexo trae la medición). Se muestra la medición de cada anexo y
                    cada contradicción queda señalada en el motor con sus páginas.
                  </Alert>
                ) : null}
                <div className={styles.tableScroll}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        <th>Motor en el informe</th>
                        <th>Motor del inventario</th>
                        <th>Páginas</th>
                        <th>Ensayos</th>
                        <th>Condición global</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.motors.map((m) => (
                        <tr key={m.id} className={m.asset_id ? undefined : styles.flagged}>
                          <td>{m.report_name}</td>
                          <td>
                            {m.asset_id ? (
                              <Link
                                to={`/motores/${m.asset_id}/pruebas/electricas`}
                                onClick={close}
                              >
                                {m.asset_name}
                              </Link>
                            ) : (
                              'Sin coincidencia'
                            )}
                          </td>
                          <td>
                            {m.pages.length ? `${m.pages[0]}–${m.pages[m.pages.length - 1]}` : '—'}
                          </td>
                          <td>
                            {[
                              m.ejecutados.offline ? 'OFF-LINE' : null,
                              m.ejecutados.online ? 'ON-LINE' : null,
                            ]
                              .filter(Boolean)
                              .join(' + ') || 'No test'}
                          </td>
                          <td>
                            <CondPill value={m.condicion_global} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {unmatched.length ? (
                  <Alert tone="info" title="Motores sin coincidencia en el inventario">
                    {unmatched.map((m) => m.report_name).join(', ')}. Se guardaron con el informe;
                    no se asignaron a ningún motor.
                  </Alert>
                ) : null}
                {report.warnings?.length ? (
                  <details className={styles.warnings}>
                    <summary>Avisos de la lectura ({report.warnings.length})</summary>
                    <ul>
                      {report.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
                <div className={styles.modalFooter}>
                  <Button onClick={close}>Listo</Button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  )
}
