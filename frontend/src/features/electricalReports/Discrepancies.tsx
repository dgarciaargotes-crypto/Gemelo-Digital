import styles from './ElectricalReports.module.css'
import { conditionLabel, fmtDate, fmtNumber } from './format'
import type { Discrepancy } from './types'

function show(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'number') {
    const digits = Number.isInteger(value) ? 0 : Math.abs(value) >= 100 ? 1 : 2
    return fmtNumber(value, digits)
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return fmtDate(value)
  if (typeof value === 'string' && value === value.toUpperCase()) return conditionLabel(value)
  return String(value)
}

/**
 * Contradicciones del propio PDF (FR-14, conciliación del 2026-11-16).
 *
 * El mismo dato aparece varias veces en el informe (resumen del motor, resumen
 * general, tabla del anexo y gráfica) y a veces no coincide. La aplicación
 * muestra la medición y aquí lista las otras copias con su página, para que se
 * vea de dónde sale cada valor. Con el candado se puede cambiar el valor.
 */
export function Discrepancies({ items }: { items: Discrepancy[] | undefined }) {
  if (!items?.length) return null
  return (
    <details className={styles.discrepancies}>
      <summary>
        <strong>
          El informe se contradice en {items.length} {items.length === 1 ? 'dato' : 'datos'}
        </strong>
        <span>
          Se muestra la medición de cada anexo. Abra para ver los valores distintos que trae el
          mismo PDF y sus páginas.
        </span>
      </summary>
      <div className={styles.tableScroll}>
        <table className={styles.dataTable}>
          <thead>
            <tr>
              <th>Dato</th>
              <th>Se muestra</th>
              <th>El informe también dice</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.campo}>
                <th scope="row">{item.titulo}</th>
                <td>
                  <strong>{show(item.valor)}</strong>
                  <span className={styles.sourceNote}>{item.fuente}</span>
                </td>
                <td>
                  {item.otros.map((other) => (
                    <span key={other.fuente} className={styles.otherValue}>
                      <strong>{show(other.valor)}</strong>
                      <span className={styles.sourceNote}>{other.fuente}</span>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
