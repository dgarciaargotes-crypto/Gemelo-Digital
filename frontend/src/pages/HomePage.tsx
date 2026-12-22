import { Link } from 'react-router-dom'

import { APP_NAME } from '../config/app'
import { MvMotorIllustration, TransformerIllustration } from '../components/icons/Icons'
import { SystemStatusCard } from '../components/ui/SystemStatusCard'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import styles from './HomePage.module.css'

/**
 * Pantalla de inicio (spec §5.0, FR-12): dos recuadros grandes, «Motores de media tensión»
 * y «Transformadores auxiliares». Decisión del usuario del 2026-12-22: los recuadros de U1
 * y U2 se unifican en el de motores, que funciona como el de transformadores: lleva a una
 * página donde se elige la unidad (`/motores`).
 */
export function HomePage() {
  useDocumentTitle('Inicio')

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>{APP_NAME}</p>
        <h1 className={styles.title}>¿Qué equipos quiere consultar?</h1>
      </header>

      <nav className={styles.equipment} aria-label="Equipos de la central">
        <Link className={styles.motorsCard} to="/motores">
          <MvMotorIllustration className={styles.equipmentArt} />
          <span className={styles.equipmentTitle}>Motores de media tensión</span>
          <span className="visually-hidden"> · </span>
          <span className={styles.equipmentText}>
            Pruebas eléctricas, vibraciones, termografía y documentación de los motores de U1 y U2.
          </span>
        </Link>

        <Link className={styles.equipmentCard} to="/transformadores">
          <TransformerIllustration className={styles.equipmentArt} />
          <span className={styles.equipmentTitle}>Transformadores auxiliares</span>
          <span className="visually-hidden"> · </span>
          <span className={styles.equipmentText}>
            Hoja de vida del aceite de los transformadores auxiliares de U1 y U2: tendencias, gases
            disueltos y pruebas por año.
          </span>
        </Link>
      </nav>

      <section className={styles.status} aria-label="Estado del sistema">
        <SystemStatusCard />
      </section>
    </div>
  )
}
