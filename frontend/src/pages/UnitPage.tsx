import { useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { assetsApi } from '../features/assets/api'
import { CoupledEquipmentIllustration } from '../features/assets/CoupledEquipmentIllustration'
import { electricalReportsApi } from '../features/electricalReports/api'
import { CondPill } from '../features/electricalReports/editing'
import {
  conditionLabel,
  fmtDate,
  latestByAsset,
  reportOrder,
} from '../features/electricalReports/format'
import { evaluationsApi } from '../features/evaluations/api'
import { generatedReportsApi, type ReportCandidate } from '../features/generatedReports/api'
import { GenerateReportButton } from '../features/generatedReports/GenerateReportDialog'
import type { UnitTestCondition } from '../features/evaluations/types'
import { AssistantCard } from '../features/assistant/AssistantCard'
import { UnitReportsPanel } from '../features/electricalReports/UnitReportsPanel'
import { UploadReportButton } from '../features/electricalReports/UploadReportButton'
import type { Asset } from '../features/assets/types'
import { useResource } from '../features/assets/useResource'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatUnitTitle } from '../utils/format'
import { NotFoundPage } from './NotFoundPage'
import styles from './UnitPage.module.css'
import { LoadingState } from '../components/ui/LoadingState'
import { transformersApi } from '../features/transformers/api'
import { MOTORS_CRUMB } from './motor/motorRoutes'
import { TransformerTile } from './transformer/TransformerPages'

const VALID_CODES = new Set(['U1', 'U2'])

/** Una señal por tipo de prueba en cada recuadro (decisión del usuario del 2026-12-08). */
const SIGNALS = [
  { key: 'electrical', label: 'Eléctricas' },
  { key: 'vibration', label: 'Vibraciones' },
  { key: 'thermography', label: 'Termografía' },
] as const

type SignalKey = (typeof SIGNALS)[number]['key']

const SOURCE_LABEL: Record<UnitTestCondition['source_kind'], string> = {
  engineer: 'evaluación de ingeniería',
  contractor_report: 'informe de la contratista',
  rule: 'regla aprobada',
}

interface Signal {
  code: string | null
  label?: string
  title: string
  /** aaaa-mm-dd de la prueba: decide cuál señal es la más reciente. */
  date?: string | null
}

const ALARM_NAMES: Record<string, string> = {
  verde: 'verde',
  amarillo: 'amarilla',
  naranja: 'naranja',
  rojo: 'roja',
}
const PAGE_SIZE = 100

/** Orden de los recuadros (pedido del usuario del 2026-12-22); se recuerda en el navegador. */
type TileOrder = 'habitual' | 'criticidad'
const ORDER_KEY = 'gemelo.unidad.orden'

function readOrder(): TileOrder {
  try {
    return window.localStorage.getItem(ORDER_KEY) === 'criticidad' ? 'criticidad' : 'habitual'
  } catch {
    return 'habitual'
  }
}

function saveOrder(order: TileOrder) {
  try {
    window.localStorage.setItem(ORDER_KEY, order)
  } catch {
    // Sin almacenamiento local: al recargar vuelve el orden habitual.
  }
}

/** Todos los motores de la unidad: la API pagina de 100 en 100. */
async function loadAllMotors(unit: string, signal: AbortSignal): Promise<Asset[]> {
  const motors: Asset[] = []
  for (let page = 1; ; page += 1) {
    const result = await assetsApi.list(
      { unit, page, page_size: PAGE_SIZE, sort_by: 'name', sort_dir: 'asc' },
      signal,
    )
    motors.push(...result.items)
    if (motors.length >= result.total || result.items.length === 0) return motors
  }
}

/**
 * Motores de una unidad en una cuadrícula de tres columnas (spec §5.0, FR-12).
 * Cada recuadro muestra solo el nombre del motor y abre su menú.
 */
export function UnitPage() {
  const { unitCode } = useParams()
  const code = unitCode?.toUpperCase() ?? ''
  const isValid = VALID_CODES.has(code)
  const title = isValid ? formatUnitTitle(code) : 'Unidad no encontrada'
  const [showRetired, setShowRetired] = useState(false)
  const [tileOrder, setTileOrder] = useState<TileOrder>(readOrder)
  useDocumentTitle(title)

  const reports = useResource(
    (signal) =>
      isValid
        ? electricalReportsApi.listForUnit(code, signal)
        : Promise.resolve({ items: [], total: 0 }),
    `reports-${code}`,
  )
  // Vibraciones y termografía: si la consulta falla, los recuadros siguen funcionando.
  const conditions = useResource(
    (signal) =>
      isValid
        ? evaluationsApi
            .unitConditions(code, signal)
            .catch(() => ({ items: [] as UnitTestCondition[] }))
        : Promise.resolve({ items: [] as UnitTestCondition[] }),
    `conditions-${code}`,
  )
  // Lecturas de vibraciones (informe del software o DEMO): alarma de la más reciente.
  const vibrationReadings = useResource(
    (signal) =>
      isValid
        ? generatedReportsApi
            .candidates(code, 'vibration', undefined, signal)
            .catch(() => ({ items: [] as ReportCandidate[], campaigns: [] }))
        : Promise.resolve({ items: [] as ReportCandidate[], campaigns: [] }),
    `vibration-readings-${code}`,
  )
  const motors = useResource(
    (signal) => (isValid ? loadAllMotors(code, signal) : Promise.resolve([])),
    code,
  )
  // Transformador auxiliar de la unidad (ADR-027); si la consulta falla, no se muestra.
  const transformers = useResource(
    (signal) =>
      isValid
        ? transformersApi.list(signal).catch(() => ({ items: [], total: 0 }))
        : Promise.resolve({ items: [], total: 0 }),
    `transformers-${code}`,
  )
  const unitTransformers = (transformers.data?.items ?? []).filter((t) => t.unit_code === code)

  if (!isValid) return <NotFoundPage />

  // Condición global de cada motor según SU prueba más reciente (fecha de prueba,
  // no fecha de carga): un informe antiguo subido después no la reemplaza.
  const reportItems = reports.data?.items ?? []
  const latest = latestByAsset(reportItems)
  const testConditions = conditions.data?.items ?? []
  const readings = vibrationReadings.data?.items ?? []
  const showSignals = reportItems.length > 0 || testConditions.length > 0 || readings.length > 0

  // Vibraciones: alarma del software en la lectura más reciente del motor.
  function readingSignal(assetId: string): Signal | null {
    const item = readings.find((entry) => entry.asset_id === assetId)
    if (!item) return null
    const alarm = item.level && item.level !== 'sin_dato' ? item.level : null
    const demo = item.source?.startsWith('DEMO') ? ' · DATOS DE DEMOSTRACIÓN' : ''
    return {
      code: alarm,
      label: alarm ? `Alarma ${ALARM_NAMES[alarm] ?? alarm}` : 'Sin alarma',
      title: `Alarma del software de vibraciones · informe del ${fmtDate(item.test_date)}${demo}`,
      date: item.test_date,
    }
  }

  // Entre la evaluación técnica y la lectura del software, manda la prueba más reciente.
  function newest(a: Signal | null, b: Signal | null): Signal | null {
    if (!a || !b) return a ?? b
    return (b.date ?? '') > (a.date ?? '') ? b : a
  }

  // Señal de cada tipo de prueba, con su criterio escrito (AGENTS, regla 40).
  function signalsFor(assetId: string): Record<SignalKey, Signal | null> {
    const electrical = latest.get(assetId)
    const other = (category: UnitTestCondition['category']): Signal | null => {
      const item = testConditions.find(
        (entry) => entry.asset_id === assetId && entry.category === category,
      )
      if (!item) return null
      return {
        code: item.classification.code,
        label: item.classification.name,
        title: `Clasificación de la ${SOURCE_LABEL[item.source_kind]} · prueba del ${fmtDate(item.executed_at)}`,
        date: item.executed_at.slice(0, 10),
      }
    }
    return {
      electrical: electrical
        ? {
            code: electrical.condicion,
            title: `Condición declarada por la contratista · ${electrical.informe}${
              electrical.fecha ? ` · prueba del ${fmtDate(electrical.fecha)}` : ''
            }`,
          }
        : null,
      vibration: newest(other('vibration'), readingSignal(assetId)),
      thermography: other('thermography'),
    }
  }

  // Mismo orden que el listado de motores del informe eléctrico; los que no figuran
  // en ningún informe van al final, en el orden del inventario (por nombre).
  const order = reportOrder(reportItems)
  const rank = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER
  const all = [...(motors.data ?? [])].sort((a, b) => rank(a.id) - rank(b.id))
  const retiredCount = all.filter((motor) => motor.status === 'retired').length
  const active = showRetired ? all : all.filter((motor) => motor.status !== 'retired')
  // «Más críticos primero»: por la señal más grave del recuadro (la que le da el color).
  // A igual gravedad se conserva el orden habitual; sin ninguna prueba, al final.
  const severity = (id: string) => worstSignal(signalsFor(id))?.rank ?? 0
  const byCriticality = showSignals && tileOrder === 'criticidad'
  const visible = byCriticality
    ? [...active].sort((a, b) => severity(b.id) - severity(a.id))
    : active

  function changeOrder(order: TileOrder) {
    setTileOrder(order)
    saveOrder(order)
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Unidad de generación"
        title={title}
        description="Seleccione un motor para consultar su documentación o sus pruebas."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, MOTORS_CRUMB, { label: title }]}
        actions={
          <>
            <UploadReportButton unitCode={code} onUploaded={reports.reload} />
            <GenerateReportButton unitCode={code} unitName={title} />
            <LinkButton to={`/inventario?unit=${code}`} variant="secondary">
              Administrar inventario
            </LinkButton>
          </>
        }
      />
      {showSignals ? (
        <p className={styles.muted}>
          Cada recuadro señala la condición del motor por tipo de prueba, según su prueba más
          reciente. <strong>Eléctricas:</strong> la declarada por la contratista en el informe (
          {reportItems.length} {reportItems.length === 1 ? 'informe cargado' : 'informes cargados'};
          la lista está al final de la página). <strong>Vibraciones:</strong> la alarma del software
          en la lectura más reciente, o la clasificación de la evaluación técnica si es posterior.{' '}
          <strong>Termografía:</strong> la clasificación de la evaluación técnica. «Sin prueba»
          indica que aún no hay resultados de ese tipo.
        </p>
      ) : reportItems.length ? null : (
        <p className={styles.muted}>
          Aún no hay informe de pruebas eléctricas para esta unidad. Use «Subir informe de pruebas
          eléctricas» para cargar el PDF consolidado.
        </p>
      )}

      {motors.error ? (
        <Alert
          tone="error"
          title="No fue posible cargar los motores"
          action={
            <Button variant="secondary" onClick={motors.reload}>
              Reintentar
            </Button>
          }
        >
          {motors.error}
        </Alert>
      ) : null}

      {motors.loading && !motors.data ? <LoadingState label="Cargando motores…" /> : null}

      {motors.data && visible.length === 0 ? (
        <EmptyState
          title="Sin motores registrados"
          description={
            code === 'U2'
              ? 'El listado de motores de la Unidad 2 aún no se ha suministrado. No se muestran registros inventados.'
              : 'Esta unidad no tiene motores activos registrados.'
          }
          badge="Sin registros"
          action={<LinkButton to="/inventario/nuevo">Registrar motor</LinkButton>}
        />
      ) : null}

      {visible.length ? (
        <>
          <div className={styles.listBar}>
            <p className={styles.muted}>
              {visible.length} {visible.length === 1 ? 'motor' : 'motores'}
              {code === 'U1'
                ? ' · Listado preliminar: tags y datos de placa pendientes de verificación.'
                : ''}
              {byCriticality
                ? ' · Primero los de condición más grave (roja, naranja, amarilla, observación, normal); los que no tienen pruebas van al final.'
                : ''}
            </p>
            {showSignals ? (
              <div className={styles.orderBar}>
                <span className={styles.orderLabel} id="unit-order-label">
                  Ordenar los motores:
                </span>
                <div className={styles.segmented} role="group" aria-labelledby="unit-order-label">
                  <button
                    type="button"
                    aria-pressed={tileOrder === 'habitual'}
                    onClick={() => changeOrder('habitual')}
                  >
                    Orden habitual
                  </button>
                  <button
                    type="button"
                    aria-pressed={tileOrder === 'criticidad'}
                    onClick={() => changeOrder('criticidad')}
                  >
                    Más críticos primero
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          <ul className={styles.grid} aria-label={`Motores de la ${title}`}>
            {visible.map((motor) => {
              const signals = showSignals ? signalsFor(motor.id) : null
              const top = signals ? worstSignal(signals) : null
              return (
                <li key={motor.id}>
                  <Link
                    className={
                      motor.status === 'retired' ? `${styles.tile} ${styles.retired}` : styles.tile
                    }
                    style={
                      top
                        ? ({ '--tile-accent': top.color, '--tile-ink': top.ink } as CSSProperties)
                        : undefined
                    }
                    data-accent={top ? 'true' : undefined}
                    data-level={top?.level}
                    to={`/motores/${motor.id}`}
                  >
                    <span className={styles.tileName}>
                      <span className={styles.tileIcon} aria-hidden="true">
                        <CoupledEquipmentIllustration
                          name={motor.name}
                          family={motor.equipment_family}
                        />
                      </span>
                      <span>{motor.name}</span>
                    </span>
                    {signals ? <TileSignals signals={signals} /> : null}
                    {top ? (
                      <span className="visually-hidden"> (señal más alta: {top.label})</span>
                    ) : null}
                    {motor.status === 'retired' ? (
                      <span className="visually-hidden"> (retirado)</span>
                    ) : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </>
      ) : null}

      {unitTransformers.length ? (
        <section aria-labelledby="unit-transformers" className={styles.transformers}>
          <h2 id="unit-transformers" className={styles.sectionTitle}>
            Transformador auxiliar
          </h2>
          <ul className={styles.transformerList}>
            {unitTransformers.map((item) => (
              <li key={item.id}>
                <TransformerTile transformer={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {retiredCount ? (
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={showRetired}
            onChange={(event) => setShowRetired(event.target.checked)}
          />
          Mostrar motores retirados ({retiredCount})
        </label>
      ) : null}

      {reportItems.length ? (
        <UnitReportsPanel reports={reportItems} onChanged={reports.reload} />
      ) : null}

      {reportItems.length ? <AssistantCard /> : null}
    </div>
  )
}

// Gravedad y color (paleta GECELCA, AGENTS 45) de cada estado o alarma del software.
// `ink`: letra sobre ese color (negra sobre amarillo y naranja, AGENTS 45). `level`: ritmo
// de la animación del recuadro, más rápido cuanto más grave (UnitPage.module.css).
const NORMAL_SEV = { rank: 1, color: '#00a54e', ink: '#ffffff', level: 'normal' }
const YELLOW_SEV = { rank: 3, color: '#ffc20e', ink: '#000000', level: 'precaucion' }
const RED_SEV = { rank: 4, color: '#d62828', ink: '#ffffff', level: 'severo' }
const SEVERITY: Record<string, { rank: number; color: string; ink: string; level: string }> = {
  NORMAL: NORMAL_SEV,
  verde: NORMAL_SEV,
  OBSERVACION: { rank: 2, color: '#0050b6', ink: '#ffffff', level: 'observacion' },
  PRECAUCION: YELLOW_SEV,
  amarillo: YELLOW_SEV,
  naranja: { rank: 3.5, color: '#eb751b', ink: '#000000', level: 'alarma' },
  SEVERO: RED_SEV,
  rojo: RED_SEV,
}

/** La señal más grave del motor: el recuadro toma su color (el nombre sigue escrito). */
function worstSignal(signals: Record<SignalKey, Signal | null>) {
  let best: { rank: number; color: string; ink: string; level: string; label: string } | null = null
  for (const { key, label } of SIGNALS) {
    const signal = signals[key]
    const severity = signal?.code ? SEVERITY[signal.code] : undefined
    if (!signal || !severity || (best && best.rank >= severity.rank)) continue
    best = { ...severity, label: `${label}, ${signal.label ?? conditionLabel(signal.code)}` }
  }
  return best
}

/** Señal por tipo de prueba dentro del recuadro; el nombre del nivel siempre va escrito. */
function TileSignals({ signals }: { signals: Record<SignalKey, Signal | null> }) {
  return (
    <span className={styles.signals}>
      {SIGNALS.map(({ key, label }) => {
        const signal = signals[key]
        return (
          <span key={key} className={styles.signal}>
            <span className={styles.signalName}>{label}</span>
            {signal ? (
              <CondPill value={signal.code} label={signal.label} title={signal.title} />
            ) : (
              <span className={styles.noTest}>Sin prueba</span>
            )}
          </span>
        )
      })}
    </span>
  )
}
