import { useState } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { getErrorMessage } from '../../services/api'
import { electricalReportsApi } from './api'
import styles from './ElectricalReports.module.css'
import { fmtDate, reportLabel } from './format'
import type { ElectricalReport } from './types'

/** Nombre editable en el sitio (lápiz → campo → Enter). */
export function ReportNameEditor({
  report,
  onRenamed,
}: {
  report: ElectricalReport
  onRenamed: (updated: ElectricalReport) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(reportLabel(report))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    const name = draft.trim()
    if (!name) {
      setError('Escriba un nombre para el informe.')
      return
    }
    if (name === report.name) {
      setEditing(false)
      return
    }
    setBusy(true)
    setError(null)
    try {
      onRenamed(await electricalReportsApi.rename(report.id, name))
      setEditing(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <span className={styles.reportName}>
        <strong>{reportLabel(report)}</strong>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            setDraft(reportLabel(report))
            setEditing(true)
          }}
          aria-label={`Cambiar el nombre de ${reportLabel(report)}`}
        >
          Cambiar nombre
        </button>
      </span>
    )
  }
  return (
    <span className={styles.reportNameEdit}>
      <input
        className={styles.textInput}
        value={draft}
        maxLength={120}
        autoFocus
        aria-label="Nombre del informe"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void save()
          if (event.key === 'Escape') setEditing(false)
        }}
      />
      <Button onClick={() => void save()} disabled={busy}>
        {busy ? 'Guardando…' : 'Guardar'}
      </Button>
      <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}>
        Cancelar
      </Button>
      {error ? <span className={styles.inlineError}>{error}</span> : null}
    </span>
  )
}

/**
 * Informes de pruebas eléctricas cargados en la unidad (FR-14), ordenados por la
 * fecha de sus pruebas. Desde aquí se renombran, se vuelven a leer con el
 * extractor actual o se eliminan si se cargó el informe equivocado.
 */
export function UnitReportsPanel({
  reports,
  onChanged,
}: {
  reports: ElectricalReport[]
  onChanged: () => void
}) {
  const [confirm, setConfirm] = useState<ElectricalReport | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  if (!reports.length) return null

  const reprocess = async (report: ElectricalReport) => {
    setBusy(report.id)
    setMessage(null)
    try {
      const updated = await electricalReportsApi.reprocess(report.id)
      const contradictions = updated.motors.reduce((sum, m) => sum + (m.discrepancias ?? 0), 0)
      setMessage({
        tone: 'success',
        text: `«${reportLabel(updated)}» se volvió a leer: ${updated.motors.length} motores, ${contradictions} contradicciones del PDF señaladas.`,
      })
      onChanged()
    } catch (err) {
      setMessage({ tone: 'error', text: getErrorMessage(err) })
    } finally {
      setBusy(null)
    }
  }

  const remove = async (report: ElectricalReport) => {
    setBusy(report.id)
    setMessage(null)
    try {
      await electricalReportsApi.remove(report.id)
      setConfirm(null)
      setMessage({ tone: 'success', text: `Se eliminó «${reportLabel(report)}» y sus resultados.` })
      onChanged()
    } catch (err) {
      setMessage({ tone: 'error', text: getErrorMessage(err) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className={styles.unitReports} aria-label="Informes de pruebas eléctricas cargados">
      <header className={styles.unitReportsHead}>
        <h2>Informes de pruebas eléctricas</h2>
        <p className={styles.muted}>
          Ordenados por la fecha de las pruebas. Cada motor muestra el resultado de su prueba más
          reciente, aunque un informe anterior se haya subido después.
        </p>
      </header>
      {message ? (
        <Alert tone={message.tone} title={message.tone === 'success' ? 'Listo' : 'No se completó'}>
          {message.text}
        </Alert>
      ) : null}
      <ul className={styles.unitReportList}>
        {reports.map((report) => {
          const matched = report.motors.filter((m) => m.asset_id).length
          const contradictions = report.motors.reduce((sum, m) => sum + (m.discrepancias ?? 0), 0)
          return (
            <li key={report.id} className={styles.unitReportItem}>
              <div className={styles.unitReportMain}>
                <ReportNameEditor report={report} onRenamed={onChanged} />
                <span className={styles.muted}>
                  Pruebas hasta {fmtDate(report.test_date)} · {matched} motores ·{' '}
                  {report.page_count} páginas · subido {fmtDate(report.uploaded_at.slice(0, 10))}
                  {contradictions ? ` · ${contradictions} contradicciones del PDF señaladas` : ''}
                </span>
                <span className={styles.muted}>{report.original_filename}</span>
              </div>
              <div className={styles.unitReportActions}>
                <a
                  className={styles.linkButton}
                  href={electricalReportsApi.fileUrl(report.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ver PDF
                </a>
                <Button
                  variant="ghost"
                  onClick={() => void reprocess(report)}
                  disabled={busy !== null}
                  title="Vuelve a leer el PDF guardado con el extractor actual"
                >
                  {busy === report.id ? 'Leyendo…' : 'Volver a leer'}
                </Button>
                <Button variant="ghost" onClick={() => setConfirm(report)} disabled={busy !== null}>
                  Eliminar
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      {confirm ? (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Eliminar informe"
          onClick={() => (busy ? null : setConfirm(null))}
        >
          <div
            className={`${styles.modal} ${styles.confirmModal}`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.modalHeader}>
              <h3>¿Eliminar «{reportLabel(confirm)}»?</h3>
            </header>
            <p>
              Se quitan de la aplicación el informe y los resultados de sus {confirm.motors.length}{' '}
              motores
              {confirm.motors.some((m) => m.edited)
                ? ', incluidas las correcciones hechas con el candado'
                : ''}
              . Cada motor volverá a mostrar su informe anterior, si lo tiene. La eliminación queda
              registrada en la auditoría.
            </p>
            <div className={styles.modalFooter}>
              <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy !== null}>
                Cancelar
              </Button>
              <Button
                className={styles.dangerButton}
                onClick={() => void remove(confirm)}
                disabled={busy !== null}
              >
                {busy ? 'Eliminando…' : 'Eliminar informe'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
