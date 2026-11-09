import { Link } from 'react-router-dom'

import { BrandPlaceholder } from '../components/brand/BrandPlaceholder'
import { ArrowRightIcon, CheckIcon, DocumentIcon, UnitIcon } from '../components/icons/Icons'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LinkButton } from '../components/ui/LinkButton'
import { Panel } from '../components/ui/Panel'
import { PendingModuleCard } from '../components/ui/PendingModuleCard'
import { StatusPill } from '../components/ui/StatusPill'
import { SystemStatusCard } from '../components/ui/SystemStatusCard'
import { APP_PHASE } from '../config/app'
import { assetsApi } from '../features/assets/api'
import { useResource } from '../features/assets/useResource'
import { useUnits } from '../features/units/useUnits'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import type { Unit } from '../types/api'
import styles from './HomePage.module.css'

function UnitCard({ unit, count }: { unit: Unit; count: number | null }) {
  const inventory =
    count === null ? 'Inventario no disponible' : count === 0 ? 'Sin motores registrados' : ` `

  return (
    <Link to={`/unidades/${unit.code.toLowerCase()}`} className={styles.unitCard}>
      <span className={styles.unitTop}>
        <span className={styles.unitCode} aria-hidden="true">
          {unit.code}
        </span>
        <span className={styles.unitArrow} aria-hidden="true">
          <ArrowRightIcon />
        </span>
      </span>
      <span className={styles.unitTitle}>{unit.name}</span>
      <span className={styles.unitDescription}>
        {unit.description ?? 'Unidad registrada sin descripción.'}
      </span>
      <span className={styles.unitMeta}>
        <StatusPill tone="neutral">Catálogo</StatusPill>
        <span className={styles.unitPending}>{inventory}</span>
      </span>
    </Link>
  )
}

function UnitGrid() {
  const { units, loading, error, reload } = useUnits()
  // Los totales se calculan en el backend a partir de los registros reales.
  const summary = useResource((signal) => assetsApi.summary(signal), 'home-summary')
  const countFor = (code: string) =>
    summary.data?.by_unit.find((item) => item.code === code)?.count ?? null

  if (loading) {
    return (
      <div className={styles.loading} role="status">
        Cargando unidades…
      </div>
    )
  }

  if (error) {
    return (
      <Alert
        tone="error"
        title="No fue posible cargar las unidades"
        action={
          <Button variant="secondary" onClick={reload}>
            Reintentar
          </Button>
        }
      >
        {error}
      </Alert>
    )
  }

  if (units.length === 0) {
    return (
      <Alert tone="info" title="Catálogo vacío">
        No hay unidades registradas en esta instalación.
      </Alert>
    )
  }

  return (
    <div className={styles.unitGrid}>
      {units.map((unit) => (
        <UnitCard key={unit.id} unit={unit} count={countFor(unit.code)} />
      ))}
    </div>
  )
}

export function HomePage() {
  useDocumentTitle('Inicio')

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="inicio-titulo">
        <BrandPlaceholder variant="hero" />
        <div className={styles.heroText}>
          <p className={styles.heroKicker}>Gestión de condición · Unidades 1 y 2</p>
          <h1 id="inicio-titulo" className={styles.heroTitle}>
            Gemelo Digital Inteligente
          </h1>
          <p className={styles.heroSubtitle}>
            Una base trazable para consolidar la información técnica de los motores de media tensión
            de Termoguajira.
          </p>
          <div className={styles.heroActions}>
            <LinkButton
              to="/unidades/u1"
              variant="onBrand"
              icon={<ArrowRightIcon />}
              iconPosition="end"
            >
              Explorar Unidad 1
            </LinkButton>
            <LinkButton to="/inventario" variant="onBrandOutline">
              Inventario de motores
            </LinkButton>
          </div>
        </div>
        <p className={styles.heroPhase}>
          <StatusPill tone="info">{APP_PHASE}</StatusPill>
          <span>Base técnica e inventario de motores habilitados.</span>
        </p>
      </section>

      <section className={styles.section} aria-labelledby="unidades-titulo">
        <div className={styles.sectionHeader}>
          <div>
            <p className={styles.sectionKicker}>Contexto</p>
            <h2 id="unidades-titulo" className={styles.sectionTitle}>
              Unidades disponibles
            </h2>
          </div>
          <p className={styles.sectionNote}>Catálogo registrado en la base local.</p>
        </div>
        <UnitGrid />
      </section>

      <div className={styles.twoColumn}>
        <Panel
          title="Alcance disponible"
          description="Inventario de motores, documentos originales y PRUEBA_MOTOR (Fase 3, hitos 3A y 3B). Sin tendencias ni IA todavía."
        >
          <ul className={styles.checkList}>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>Navegación y contexto</strong>
                <span>Inicio, Unidades 1 y 2, Inventario, Documentación y Configuración.</span>
              </div>
            </li>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>Catálogo de unidades</strong>
                <span>Unidad 1 y Unidad 2 registradas en SQLite mediante una migración.</span>
              </div>
            </li>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>Inventario de motores</strong>
                <span>
                  Alta, edición, búsqueda, filtros, retiro, reemplazo e importación CSV/XLSX con
                  previsualización.
                </span>
              </div>
            </li>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>Documentos</strong>
                <span>Originales inmutables con hash, versiones y visor PDF.js.</span>
              </div>
            </li>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>PRUEBA_MOTOR</strong>
                <span>
                  Pruebas eléctricas con mediciones, series, cálculo de PI y DAR, evidencias y
                  revisión con trazabilidad.
                </span>
              </div>
            </li>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>Temas y preferencias</strong>
                <span>Modos Automático, Claro y Oscuro con persistencia local.</span>
              </div>
            </li>
            <li>
              <CheckIcon aria-hidden="true" />
              <div>
                <strong>Estado del sistema</strong>
                <span>Consulta real de la API y de la base de datos desde la interfaz.</span>
              </div>
            </li>
          </ul>
        </Panel>

        <Panel
          title="Estado del sistema"
          description="Verificación en vivo de la API y de la base de datos local."
        >
          <SystemStatusCard />
        </Panel>
      </div>

      <Panel
        title="Próximas fases"
        description="Los módulos funcionales se incorporarán de forma incremental y con datos validados."
      >
        <div className={styles.pendingGrid}>
          <PendingModuleCard
            title="Vibraciones y termografías"
            description="Puntos y direcciones de vibración, espectros e imágenes HIKMICRO con metadatos revisables."
            icon={<DocumentIcon />}
          />
          <PendingModuleCard
            title="DATA_MOTOR"
            description="Ficha técnica por motor, datos de placa, ubicación y atributos extensibles."
            icon={<UnitIcon />}
          />
          <PendingModuleCard
            title="Historial técnico"
            description="Vista cronológica, evaluaciones técnicas y referencias normativas por prueba."
            icon={<CheckIcon />}
          />
        </div>
      </Panel>
    </div>
  )
}
