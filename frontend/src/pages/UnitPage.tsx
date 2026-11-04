import { useParams } from 'react-router-dom'

import { CheckIcon, DocumentIcon, SettingsIcon, UnitIcon } from '../components/icons/Icons'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { PendingModuleCard } from '../components/ui/PendingModuleCard'
import { StatusPill } from '../components/ui/StatusPill'
import { AssetInventory } from '../features/assets/AssetInventory'
import { useUnits } from '../features/units/useUnits'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatUnitTitle } from '../utils/format'
import styles from './UnitPage.module.css'
import { NotFoundPage } from './NotFoundPage'

const VALID_CODES = new Set(['U1', 'U2'])

export function UnitPage() {
  const { unitCode } = useParams()
  const code = unitCode?.toUpperCase() ?? ''
  const isValid = VALID_CODES.has(code)
  const title = isValid ? formatUnitTitle(code) : 'Unidad no encontrada'

  useDocumentTitle(title)
  const { units, loading, error, reload } = useUnits()

  if (!isValid) {
    return <NotFoundPage />
  }

  const unit = units.find((item) => item.code === code)
  const unitNumber = code.replace(/^U/i, '')
  const inventoryNote =
    code === 'U1'
      ? 'Los motores de la Unidad 1 provienen de un listado preliminar de 23 posiciones. Tags oficiales, datos de placa, tensión y estado operativo siguen pendientes de verificación.'
      : 'El listado de motores de la Unidad 2 aún no ha sido suministrado. No se muestran registros inventados; los motores pueden registrarse o importarse cuando se disponga del listado.'

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Operación · Unidades 1 y 2"
        title={title}
        description="Contexto registrado de la unidad generadora y estado de los módulos que se incorporarán en fases posteriores."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: title }]}
      />

      {loading ? (
        <Panel title="Ficha de la unidad" description="Información del catálogo local.">
          <p className={styles.loading} role="status">
            Cargando información de la unidad…
          </p>
        </Panel>
      ) : null}

      {error ? (
        <Alert
          tone="error"
          title="No fue posible consultar la unidad"
          action={
            <Button variant="secondary" onClick={reload}>
              Reintentar
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}

      {!loading && !error && !unit ? (
        <Alert tone="info" title="Unidad no registrada">
          La unidad {title} no aparece en el catálogo de esta instalación.
        </Alert>
      ) : null}

      {unit ? (
        <>
          <Panel title="Ficha de la unidad" description="Datos disponibles en el catálogo local.">
            <dl className={styles.details}>
              <div>
                <dt>Código</dt>
                <dd>
                  <span className={styles.code}>{unit.code}</span>
                </dd>
              </div>
              <div>
                <dt>Nombre</dt>
                <dd>{unit.name}</dd>
              </div>
              <div className={styles.wide}>
                <dt>Descripción</dt>
                <dd>{unit.description ?? 'Sin descripción registrada.'}</dd>
              </div>
              <div>
                <dt>Estado del catálogo</dt>
                <dd>
                  <StatusPill tone="neutral">Registrada</StatusPill>
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Inventario de motores"
            description={`Motores registrados en la Unidad ${unitNumber}.`}
            action={
              <LinkButton to={`/inventario/nuevo?unidad=${code}`} variant="secondary">
                Agregar motor a {code}
              </LinkButton>
            }
          >
            <div className={styles.inventoryBody}>
              <Alert tone="info" title={code === 'U1' ? 'Listado preliminar' : 'Listado pendiente'}>
                {inventoryNote}
              </Alert>
              <AssetInventory fixedUnit={code} />
            </div>
          </Panel>

          <section className={styles.modules} aria-labelledby="modulos-titulo">
            <div className={styles.sectionHeader}>
              <h2 id="modulos-titulo" className={styles.sectionTitle}>
                Módulos previstos
              </h2>
              <p className={styles.sectionNote}>
                Se incorporarán de forma incremental; ningún módulo genera datos sin una fuente
                validada.
              </p>
            </div>
            <div className={styles.modulesGrid}>
              <PendingModuleCard
                title="DATA_MOTOR"
                description="Ficha técnica, datos de placa, ubicación, documentos y atributos extensibles."
                icon={<UnitIcon />}
              />
              <PendingModuleCard
                title="PRUEBA_MOTOR"
                description="Ejecuciones, parámetros, unidades originales, procedencia y aprobación."
                icon={<CheckIcon />}
              />
              <PendingModuleCard
                title="Documentos e historial"
                description="Originales privados, visor PDF.js, línea de tiempo e intervenciones."
                icon={<DocumentIcon />}
              />
              <PendingModuleCard
                title="Reglas técnicas"
                description="Norma, edición, alcance, umbral y aprobador antes de evaluar condición."
                icon={<SettingsIcon />}
              />
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}
