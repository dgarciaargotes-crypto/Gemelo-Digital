import { useState } from 'react'
import { MotorKindIcon } from '../../features/assets/MotorKindIcon'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import { SelectField, TextField } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import type { AssetDetail } from '../../features/assets/types'
import { useResource } from '../../features/assets/useResource'
import { evaluationsApi } from '../../features/evaluations/api'
import { ConditionPill } from '../../features/evaluations/ConditionPill'
import evaluationStyles from '../../features/evaluations/Evaluations.module.css'
import { EvaluationCard } from '../../features/evaluations/EvaluationsPanel'
import { SOURCE_LABELS, TIMELINE_GROUPS, TIMELINE_LABELS } from '../../features/evaluations/labels'
import type { EvaluationSource, TimelineEvent } from '../../features/evaluations/types'
import { CATEGORY_LABELS, MODALITY_LABELS } from '../../features/tests/labels'
import { StatusBadge, TestHistory } from '../../features/tests/TestHistory'
import testStyles from '../../features/tests/Tests.module.css'
import type { TestCategory } from '../../features/tests/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { cx } from '../../utils/cx'
import styles from './Motor.module.css'
import { motorCrumbs } from './motorRoutes'
import { MotorLoader } from './motorShared'
import { LoadingState } from '../../components/ui/LoadingState'

const TESTS_CRUMB = (asset: AssetDetail) => ({
  label: 'Pruebas realizadas',
  to: `/motores/${asset.id}/pruebas`,
})

/** Inicio y fin del día local escritos en un <input type="date">, como instantes ISO. */
function dayStart(value: string): string | undefined {
  return value ? new Date(`${value}T00:00:00`).toISOString() : undefined
}

function dayEnd(value: string): string | undefined {
  return value ? new Date(`${value}T23:59:59.999`).toISOString() : undefined
}

function CategorySelect({
  value,
  onChange,
}: {
  value: TestCategory | ''
  onChange: (value: TestCategory | '') => void
}) {
  return (
    <SelectField
      label="Categoría"
      value={value}
      onChange={(event) => onChange(event.target.value as TestCategory | '')}
    >
      <option value="">Todas</option>
      {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </SelectField>
  )
}

// --- Todas las pruebas ------------------------------------------------------------

function AllTests({ asset }: { asset: AssetDetail }) {
  useDocumentTitle(`Todas las pruebas · ${asset.name}`)
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Todas las pruebas"
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Pruebas de todas las categorías. Filtre por tipo, categoría, modalidad, fecha, estado o responsable."
        breadcrumbs={motorCrumbs(asset, [TESTS_CRUMB(asset), { label: 'Todas las pruebas' }])}
      />
      <TestHistory asset={asset} />
    </div>
  )
}

export function MotorAllTestsPage() {
  return <MotorLoader>{(asset) => <AllTests asset={asset} />}</MotorLoader>
}

// --- Evaluaciones técnicas --------------------------------------------------------

function Evaluations({ asset }: { asset: AssetDetail }) {
  useDocumentTitle(`Evaluaciones técnicas · ${asset.name}`)
  const [category, setCategory] = useState<TestCategory | ''>('')
  const [classificationId, setClassificationId] = useState('')
  const [source, setSource] = useState<EvaluationSource | ''>('')
  const [evaluator, setEvaluator] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [voided, setVoided] = useState(false)
  const classifications = useResource(
    (signal) => evaluationsApi.classifications(signal),
    'classifications',
  )
  const key = [asset.id, category, classificationId, source, evaluator, from, to, voided].join('|')
  const list = useResource(
    (signal) =>
      evaluationsApi.forAsset(
        asset.id,
        {
          category,
          classification_id: classificationId,
          source_kind: source,
          evaluator: evaluator.trim(),
          date_from: dayStart(from),
          date_to: dayEnd(to),
          include_voided: voided,
        },
        signal,
      ),
    key,
  )

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Evaluaciones técnicas"
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Evaluaciones de las pruebas aprobadas de este motor, de la más reciente a la más antigua. Se registran desde el detalle de cada prueba."
        breadcrumbs={motorCrumbs(asset, [TESTS_CRUMB(asset), { label: 'Evaluaciones técnicas' }])}
      />
      <div className={testStyles.toolbar}>
        <CategorySelect value={category} onChange={setCategory} />
        <SelectField
          label="Clasificación"
          value={classificationId}
          onChange={(event) => setClassificationId(event.target.value)}
        >
          <option value="">Todas</option>
          {(classifications.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Origen"
          value={source}
          onChange={(event) => setSource(event.target.value as EvaluationSource | '')}
        >
          <option value="">Todos</option>
          <option value="engineer">{SOURCE_LABELS.engineer}</option>
          <option value="contractor_report">{SOURCE_LABELS.contractor_report}</option>
        </SelectField>
        <TextField
          label="Responsable"
          value={evaluator}
          onChange={(event) => setEvaluator(event.target.value)}
        />
        <TextField
          label="Desde"
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <TextField
          label="Hasta"
          type="date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
        <label className={testStyles.checkboxRow}>
          <input
            type="checkbox"
            checked={voided}
            onChange={(event) => setVoided(event.target.checked)}
          />
          Mostrar anuladas
        </label>
      </div>
      {list.error ? (
        <Alert tone="error" title="No fue posible cargar las evaluaciones">
          {list.error}
        </Alert>
      ) : null}
      {list.data && list.data.items.length === 0 ? (
        <EmptyState
          title="Sin evaluaciones técnicas"
          badge="Sin registros"
          titleAs="h2"
          description="Abra una prueba aprobada y use «Registrar evaluación» para añadir la primera."
        />
      ) : null}
      {list.data?.items.length ? (
        <ul className={evaluationStyles.cards} aria-label="Evaluaciones técnicas del motor">
          {list.data.items.map((item) => (
            <EvaluationCard key={item.id} evaluation={item} assetId={asset.id} showTest />
          ))}
        </ul>
      ) : null}
      {list.loading && !list.data ? <LoadingState label="Cargando evaluaciones…" /> : null}
    </div>
  )
}

export function MotorEvaluationsPage() {
  return <MotorLoader>{(asset) => <Evaluations asset={asset} />}</MotorLoader>
}

// --- Historial cronológico --------------------------------------------------------

const dayFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'full' })
const timeFormat = new Intl.DateTimeFormat('es-CO', { timeStyle: 'short' })

function groupByDay(events: TimelineEvent[]): { day: string; items: TimelineEvent[] }[] {
  const groups: { day: string; items: TimelineEvent[] }[] = []
  for (const event of events) {
    const day = dayFormat.format(new Date(event.occurred_at))
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.items.push(event)
    else groups.push({ day, items: [event] })
  }
  return groups
}

function TimelineRow({ event, assetId }: { event: TimelineEvent; assetId: string }) {
  const isEvaluation = event.kind.startsWith('evaluation')
  return (
    <li className={evaluationStyles.timelineItem}>
      <time className={evaluationStyles.timelineTime} dateTime={event.occurred_at}>
        {timeFormat.format(new Date(event.occurred_at))}
      </time>
      <span
        className={cx(
          evaluationStyles.timelineDot,
          event.kind === 'test_executed' ? evaluationStyles.test : undefined,
          isEvaluation ? evaluationStyles.evaluation : undefined,
        )}
        aria-hidden="true"
      />
      <div className={evaluationStyles.timelineBody}>
        <div className={evaluationStyles.timelineTitle}>
          {TIMELINE_LABELS[event.kind]}
          {event.kind === 'evaluation_registered' ? (
            <ConditionPill classification={event.classification} />
          ) : null}
          {event.kind === 'test_executed' ? <StatusBadge status={event.execution_status} /> : null}
        </div>
        <div className={testStyles.muted}>
          <Link
            className={testStyles.link}
            to={`/inventario/${assetId}/pruebas/${event.execution_id}`}
          >
            {event.test_type.name}
          </Link>{' '}
          · {CATEGORY_LABELS[event.test_type.category]} · {MODALITY_LABELS[event.modality]}
          {event.revision_number > 1 ? ` · Revisión ${event.revision_number}` : ''}
          {event.actor_name ? ` · ${event.actor_name}` : ''}
          {event.source_kind && event.kind === 'evaluation_registered'
            ? ` · ${SOURCE_LABELS[event.source_kind]}`
            : ''}
          {event.details?.self_review === true ? ' · Autorrevisión' : ''}
        </div>
        {event.summary ? <p className={evaluationStyles.timelineSummary}>{event.summary}</p> : null}
      </div>
    </li>
  )
}

function Timeline({ asset }: { asset: AssetDetail }) {
  useDocumentTitle(`Historial cronológico · ${asset.name}`)
  const [category, setCategory] = useState<TestCategory | ''>('')
  const [group, setGroup] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const kinds = TIMELINE_GROUPS.find((item) => item.value === group)?.kinds
  const list = useResource(
    (signal) =>
      evaluationsApi.timeline(
        asset.id,
        { category, kinds, date_from: dayStart(from), date_to: dayEnd(to), order },
        signal,
      ),
    [asset.id, category, group, from, to, order].join('|'),
  )
  const days = list.data ? groupByDay(list.data.items) : []

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Historial cronológico"
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Pruebas realizadas, cambios de estado y evaluaciones técnicas, ordenados por fecha. Cada hecho enlaza a su prueba."
        breadcrumbs={motorCrumbs(asset, [TESTS_CRUMB(asset), { label: 'Historial cronológico' }])}
      />
      <div className={testStyles.toolbar}>
        <CategorySelect value={category} onChange={setCategory} />
        <SelectField
          label="Tipo de hecho"
          value={group}
          onChange={(event) => setGroup(event.target.value)}
        >
          <option value="">Todos</option>
          {TIMELINE_GROUPS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Desde"
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <TextField
          label="Hasta"
          type="date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
        <SelectField
          label="Orden"
          value={order}
          onChange={(event) => setOrder(event.target.value as 'asc' | 'desc')}
        >
          <option value="desc">Más recientes primero</option>
          <option value="asc">Más antiguos primero</option>
        </SelectField>
      </div>
      {list.error ? (
        <Alert tone="error" title="No fue posible cargar el historial">
          {list.error}
        </Alert>
      ) : null}
      {list.data && list.data.items.length === 0 ? (
        <EmptyState
          title="Sin hechos en el historial"
          badge="Sin registros"
          titleAs="h2"
          description="Aquí aparecerán las pruebas de este motor, sus aprobaciones y sus evaluaciones."
        />
      ) : null}
      {days.map((day) => (
        <section key={day.day} aria-label={day.day}>
          <h2 className={evaluationStyles.timelineDay}>{day.day}</h2>
          <ul className={evaluationStyles.timeline}>
            {day.items.map((event) => (
              <TimelineRow key={event.id} event={event} assetId={asset.id} />
            ))}
          </ul>
        </section>
      ))}
      {list.data && list.data.total > list.data.items.length ? (
        <p className={styles.muted}>
          Se muestran {list.data.items.length} de {list.data.total} hechos. Acote las fechas para
          ver los demás.
        </p>
      ) : null}
      {list.loading && !list.data ? <LoadingState label="Cargando historial…" /> : null}
    </div>
  )
}

export function MotorTimelinePage() {
  return <MotorLoader>{(asset) => <Timeline asset={asset} />}</MotorLoader>
}
