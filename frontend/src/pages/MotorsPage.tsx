import { Link } from 'react-router-dom'

import { MvMotorIllustration } from '../components/icons/Icons'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { assetsApi } from '../features/assets/api'
import { useResource } from '../features/assets/useResource'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { MOTORS_CRUMB } from './motor/motorRoutes'
import styles from './MotorsPage.module.css'

const UNITS = [
  { code: 'U1', name: 'Unidad 1' },
  { code: 'U2', name: 'Unidad 2' },
]

/**
 * Motores de media tensión (decisión del usuario del 2026-12-22): se elige la unidad en
 * recuadros grandes, igual que los transformadores auxiliares; cada recuadro lleva a la
 * cuadrícula de los motores de su unidad.
 */
export function MotorsPage() {
  useDocumentTitle('Motores de media tensión')
  const summary = useResource((signal) => assetsApi.summary(signal), 'summary')

  function countFor(code: string): string {
    if (summary.error) return 'Inventario no disponible'
    if (!summary.data) return 'Cargando…'
    const count = summary.data.by_unit.find((item) => item.code === code)?.count ?? 0
    if (count === 0) return 'Sin motores registrados'
    return `${count} ${count === 1 ? 'motor' : 'motores'}`
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Equipos de la central"
        title="Motores de media tensión"
        description="Elija la unidad para ver sus motores."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: MOTORS_CRUMB.label }]}
      />
      {summary.error ? (
        <Alert
          tone="error"
          title="No fue posible contar los motores"
          action={
            <Button variant="secondary" onClick={summary.reload}>
              Reintentar
            </Button>
          }
        >
          {summary.error}
        </Alert>
      ) : null}
      <nav aria-label="Unidades de generación">
        <ul className={styles.grid}>
          {UNITS.map((unit) => (
            <li key={unit.code}>
              <Link className={styles.tile} to={`/unidades/${unit.code.toLowerCase()}`}>
                <MvMotorIllustration className={styles.tileArt} />
                <span className={styles.tileCode}>{unit.code}</span>
                <span className="visually-hidden"> · </span>
                <span className={styles.tileName}>{unit.name}</span>
                <span className="visually-hidden"> · </span>
                <span className={styles.tileCount}>{countFor(unit.code)}</span>
                <span className={styles.tileAction} aria-hidden="true">
                  Ver motores ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
