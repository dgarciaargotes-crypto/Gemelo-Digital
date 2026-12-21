import { Link } from 'react-router-dom'

import { APP_NAME } from '../config/app'
import { TransformerIllustration } from '../components/icons/Icons'
import { SystemStatusCard } from '../components/ui/SystemStatusCard'
import { assetsApi } from '../features/assets/api'
import { useResource } from '../features/assets/useResource'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import styles from './HomePage.module.css'

const UNITS = [
  { code: 'U1', name: 'Unidad 1' },
  { code: 'U2', name: 'Unidad 2' },
]

/**
 * Pantalla de inicio: selección de la unidad de generación (spec §5.0, FR-12).
 * Cada unidad lleva a la cuadrícula de sus motores de media tensión.
 */
export function HomePage() {
  useDocumentTitle('Inicio')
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
      <header className={styles.hero}>
        <p className={styles.eyebrow}>{APP_NAME}</p>
        <h1 className={styles.title}>Seleccione la unidad de generación</h1>
      </header>

      <nav className={styles.units} aria-label="Unidades de generación">
        {UNITS.map((unit) => (
          <Link
            key={unit.code}
            className={styles.unitCard}
            to={`/unidades/${unit.code.toLowerCase()}`}
          >
            <span className={styles.unitCode}>{unit.code}</span>
            <span className="visually-hidden"> · </span>
            <span className={styles.unitName}>{unit.name}</span>
            <span className="visually-hidden"> · </span>
            <span className={styles.unitCount}>{countFor(unit.code)}</span>
          </Link>
        ))}
      </nav>

      <Link className={styles.equipmentCard} to="/transformadores">
        <TransformerIllustration className={styles.equipmentArt} />
        <span className={styles.equipmentTitle}>Transformadores auxiliares</span>
        <span className="visually-hidden"> · </span>
        <span className={styles.equipmentText}>
          Hoja de vida del aceite de los transformadores auxiliares de U1 y U2: tendencias, gases
          disueltos y pruebas por año.
        </span>
      </Link>

      <section className={styles.status} aria-label="Estado del sistema">
        <SystemStatusCard />
      </section>
    </div>
  )
}
