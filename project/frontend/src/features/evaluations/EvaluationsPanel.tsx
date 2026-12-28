import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import { cx } from '../../utils/cx'
import { useResource } from '../assets/useResource'
import type { DocumentItem } from '../documents/types'
import { formatDateTimeShort, fromLocalInput, toLocalInput } from '../tests/labels'
import { ReasonDialog } from '../tests/ReasonDialog'
import formStyles from '../tests/Tests.module.css'
import type { ExecutionDetail } from '../tests/types'
import { evaluationsApi } from './api'
import { ConditionPill } from './ConditionPill'
import styles from './Evaluations.module.css'
import { SOURCE_HELP, SOURCE_LABELS, VALIDATION_LABELS, referenceLabel } from './labels'
import type { Classification, Evaluation, NewEvaluation, NormativeReference } from './types'

interface CitedReference {
  reference_id: string
  clause: string
}

/** Tarjeta de una evaluación: muestra cada concepto por separado. */
export function EvaluationCard({
  evaluation,
  assetId,
  showTest = false,
  onVoid,
  onCorrect,
}: {
  evaluation: Evaluation
  assetId: string
  showTest?: boolean
  onVoid?: (evaluation: Evaluation) => void
  onCorrect?: (evaluation: Evaluation) => void
}) {
  const voided = evaluation.status === 'voided'
  const fields: [string, string | null][] = [
    ['Resultado', evaluation.result],
    ['Hallazgos', evaluation.findings],
    ['Observaciones', evaluation.observations],
    ['Justificación', evaluation.justification],
    ['Recomendaciones', evaluation.recommendations],
  ]
  return (
    <li
      className={cx(
        styles.card,
        evaluation.source_kind === 'contractor_report' ? styles.contractor : undefined,
        voided ? styles.voided : undefined,
      )}
    >
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>
          {SOURCE_LABELS[evaluation.source_kind]}
          <ConditionPill classification={evaluation.classification} />
          {voided ? <StatusPill tone="neutral">Anulada</StatusPill> : null}
        </h3>
        <p className={styles.meta}>{formatDateTimeShort(evaluation.evaluated_at)}</p>
      </div>
      {showTest ? (
        <p className={styles.meta}>
          Prueba:{' '}
          <Link
            className={formStyles.link}
            to={`/inventario/${assetId}/pruebas/${evaluation.execution_id}`}
          >
            {evaluation.execution.test_type.name}
          </Link>{' '}
          del {formatDateTimeShort(evaluation.execution.executed_at)}
          {evaluation.execution.status === 'superseded'
            ? ' · esa versión de la prueba fue sustituida por una revisión'
            : ''}
        </p>
      ) : null}
      <p className={styles.meta}>
        {evaluation.source_kind === 'contractor_report'
          ? `Informe de ${evaluation.reported_by_organization ?? 'empresa no indicada'} · transcrito por ${evaluation.evaluator_name}`
          : `Responsable de la evaluación: ${evaluation.evaluator_name}`}
        {evaluation.evaluator_role ? ` (${evaluation.evaluator_role})` : ''}
      </p>
      <dl className={styles.fields}>
        {fields
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className={label === 'Resultado' ? styles.wide : undefined}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        {evaluation.source_document ? (
          <div>
            <dt>Documento de origen</dt>
            <dd>
              <Link
                className={formStyles.link}
                to={`/motores/${assetId}/documentacion/${evaluation.source_document.document_id}`}
              >
                {evaluation.source_document.title}
              </Link>
              {evaluation.source_locator ? ` · ${evaluation.source_locator}` : ''}
            </dd>
          </div>
        ) : null}
      </dl>
      {evaluation.references.length ? (
        <div>
          <p className={styles.meta}>Referencias normativas citadas</p>
          <ul className={styles.references}>
            {evaluation.references.map((reference) => (
              <li key={reference.reference_id}>
                <strong>{referenceLabel(reference)}</strong> — {reference.title}
                {reference.clause ? ` · ${reference.clause}` : ''}
                <span className={formStyles.muted}>
                  {' '}
                  · {VALIDATION_LABELS[reference.validation_status]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {voided ? (
        <p className={styles.meta}>
          Anulada el {formatDateTimeShort(evaluation.voided_at)} por {evaluation.voided_by_name}.
          Motivo: {evaluation.void_reason}
          {evaluation.replaced_by_id ? ' Fue reemplazada por una corrección.' : ''}
        </p>
      ) : null}
      {evaluation.replaces_id && !voided ? (
        <p className={styles.meta}>Corrige una evaluación anterior, que se conserva anulada.</p>
      ) : null}
      {!voided && (onVoid || onCorrect) ? (
        <div className={styles.actions}>
          {onCorrect ? (
            <Button variant="secondary" onClick={() => onCorrect(evaluation)}>
              Corregir
            </Button>
          ) : null}
          {onVoid ? (
            <Button variant="ghost" onClick={() => onVoid(evaluation)}>
              Anular
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

function EvaluationDialog({
  open,
  execution,
  correcting,
  classifications,
  references,
  documents,
  onClose,
  onSaved,
}: {
  open: boolean
  execution: ExecutionDetail
  correcting: Evaluation | null
  classifications: Classification[]
  references: NormativeReference[]
  documents: DocumentItem[]
  onClose: () => void
  onSaved: () => void
}) {
  const base = correcting
  const [sourceKind, setSourceKind] = useState<'engineer' | 'contractor_report'>(
    base?.source_kind === 'contractor_report' ? 'contractor_report' : 'engineer',
  )
  const [classificationId, setClassificationId] = useState(base?.classification?.id ?? '')
  const [result, setResult] = useState(base?.result ?? '')
  const [findings, setFindings] = useState(base?.findings ?? '')
  const [observations, setObservations] = useState(base?.observations ?? '')
  const [justification, setJustification] = useState(base?.justification ?? '')
  const [recommendations, setRecommendations] = useState(base?.recommendations ?? '')
  const [evaluator, setEvaluator] = useState(base?.evaluator_name ?? '')
  const [role, setRole] = useState(base?.evaluator_role ?? '')
  const [evaluatedAt, setEvaluatedAt] = useState(() =>
    toLocalInput(base?.evaluated_at ?? new Date().toISOString()),
  )
  const [organization, setOrganization] = useState(base?.reported_by_organization ?? '')
  const [documentId, setDocumentId] = useState(base?.source_document?.document_id ?? '')
  const [locator, setLocator] = useState(base?.source_locator ?? '')
  const [cited, setCited] = useState<CitedReference[]>(
    base?.references.map((item) => ({
      reference_id: item.reference_id,
      clause: item.clause ?? '',
    })) ?? [],
  )
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const citable = references.filter(
    (item) =>
      item.status === 'active' &&
      item.validation_status !== 'suspendida' &&
      item.validation_status !== 'obsoleta',
  )
  const activeClassifications = classifications.filter((item) => item.status === 'active')
  const contractor = sourceKind === 'contractor_report'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (result.trim().length < 3) return setError('Escriba el resultado de la evaluación.')
    if (evaluator.trim().length < 2) return setError('Indique quién registra la evaluación.')
    if (contractor && (!documentId || organization.trim().length < 2)) {
      return setError('Cite el informe e indique la empresa que lo emitió.')
    }
    if (cited.some((item) => !item.reference_id)) {
      return setError('Elija la referencia normativa de cada fila o quite la fila vacía.')
    }
    if (correcting && reason.trim().length < 3) return setError('Explique el motivo del cambio.')
    const body: NewEvaluation = {
      source_kind: sourceKind,
      classification_id: classificationId || null,
      result: result.trim(),
      findings: findings.trim() || null,
      observations: observations.trim() || null,
      justification: justification.trim() || null,
      recommendations: recommendations.trim() || null,
      evaluator_name: evaluator.trim(),
      evaluator_role: role.trim() || null,
      evaluated_at: evaluatedAt ? fromLocalInput(evaluatedAt) : null,
      reported_by_organization: contractor ? organization.trim() : null,
      source_document_id: documentId || null,
      source_locator: locator.trim() || null,
      references: cited.map((item) => ({
        reference_id: item.reference_id,
        clause: item.clause.trim() || null,
      })),
    }
    setSaving(true)
    try {
      if (correcting) await evaluationsApi.correct(correcting.id, reason.trim(), body)
      else await evaluationsApi.create(execution.id, body)
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={correcting ? 'Corregir evaluación' : 'Registrar evaluación técnica'}
      description={
        correcting
          ? 'La evaluación actual se conserva anulada, con el motivo. Se registra una nueva.'
          : 'La evaluación no modifica la prueba ni sus mediciones. La clasificación la elige usted: la aplicación no la calcula.'
      }
    >
      <form className={formStyles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={formStyles.full}>
            <Alert tone="error" title="No se guardó la evaluación">
              {error}
            </Alert>
          </div>
        ) : null}
        <SelectField
          className={formStyles.full}
          label="Origen de la evaluación"
          hint={SOURCE_HELP[sourceKind]}
          value={sourceKind}
          disabled={Boolean(correcting)}
          onChange={(event) =>
            setSourceKind(event.target.value as 'engineer' | 'contractor_report')
          }
        >
          <option value="engineer">{SOURCE_LABELS.engineer}</option>
          <option value="contractor_report">{SOURCE_LABELS.contractor_report}</option>
        </SelectField>
        {contractor ? (
          <>
            <TextField
              label="Empresa que emitió el informe"
              required
              value={organization}
              onChange={(event) => setOrganization(event.target.value)}
            />
            <SelectField
              label="Informe de origen"
              required
              hint="Documentos de la biblioteca de este motor."
              value={documentId}
              onChange={(event) => setDocumentId(event.target.value)}
            >
              <option value="">Seleccione un documento…</option>
              {documents.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </SelectField>
            <TextField
              className={formStyles.full}
              label="Ubicación en el informe"
              hint="Página, sección o tabla."
              value={locator}
              onChange={(event) => setLocator(event.target.value)}
            />
          </>
        ) : null}
        <SelectField
          label="Clasificación"
          hint="Opcional. Se configura en Configuración → Normas y clasificaciones."
          value={classificationId}
          onChange={(event) => setClassificationId(event.target.value)}
        >
          <option value="">Sin clasificación</option>
          {activeClassifications.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Fecha de la evaluación"
          type="datetime-local"
          value={evaluatedAt}
          onChange={(event) => setEvaluatedAt(event.target.value)}
        />
        <TextAreaField
          className={formStyles.full}
          label="Resultado"
          required
          rows={2}
          value={result}
          onChange={(event) => setResult(event.target.value)}
        />
        <TextAreaField
          className={formStyles.full}
          label="Hallazgos"
          rows={2}
          value={findings}
          onChange={(event) => setFindings(event.target.value)}
        />
        <TextAreaField
          className={formStyles.full}
          label="Observaciones"
          rows={2}
          value={observations}
          onChange={(event) => setObservations(event.target.value)}
        />
        <TextAreaField
          className={formStyles.full}
          label="Justificación"
          hint="Por qué se llega a ese resultado y a esa clasificación."
          rows={2}
          value={justification}
          onChange={(event) => setJustification(event.target.value)}
        />
        <TextAreaField
          className={formStyles.full}
          label="Recomendaciones"
          hint="Son sugerencias para revisión; no crean órdenes de trabajo."
          rows={2}
          value={recommendations}
          onChange={(event) => setRecommendations(event.target.value)}
        />

        <fieldset className={formStyles.full} style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className={formStyles.subheading}>Referencias normativas</legend>
          <p className={formStyles.muted}>
            Cite la norma y, si la consultó, la cláusula o tabla. La aplicación no deduce cláusulas
            ni límites.
          </p>
          {cited.map((item, index) => (
            <div key={index} className={styles.referenceRow}>
              <SelectField
                label={`Referencia ${index + 1}`}
                value={item.reference_id}
                onChange={(event) =>
                  setCited((rows) =>
                    rows.map((row, position) =>
                      position === index ? { ...row, reference_id: event.target.value } : row,
                    ),
                  )
                }
              >
                <option value="">Seleccione…</option>
                {citable
                  .filter(
                    (reference) =>
                      reference.id === item.reference_id ||
                      !cited.some((row) => row.reference_id === reference.id),
                  )
                  .map((reference) => (
                    <option key={reference.id} value={reference.id}>
                      {referenceLabel(reference)}
                    </option>
                  ))}
              </SelectField>
              <TextField
                label={`Cláusula o tabla ${index + 1}`}
                value={item.clause}
                onChange={(event) =>
                  setCited((rows) =>
                    rows.map((row, position) =>
                      position === index ? { ...row, clause: event.target.value } : row,
                    ),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCited((rows) => rows.filter((_, position) => position !== index))}
              >
                Quitar<span className="visually-hidden"> la referencia {index + 1}</span>
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={cited.length >= citable.length}
            onClick={() => setCited((rows) => [...rows, { reference_id: '', clause: '' }])}
          >
            Añadir referencia
          </Button>
        </fieldset>

        <TextField
          label={contractor ? 'Transcrito por' : 'Responsable de la evaluación'}
          required
          value={evaluator}
          onChange={(event) => setEvaluator(event.target.value)}
        />
        <TextField label="Cargo" value={role} onChange={(event) => setRole(event.target.value)} />
        {correcting ? (
          <TextAreaField
            className={formStyles.full}
            label="Motivo de la corrección"
            required
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        ) : null}
        <div className={`${formStyles.full} ${formStyles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : correcting ? 'Guardar corrección' : 'Registrar evaluación'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Evaluaciones técnicas de una prueba, dentro de su vista de detalle. */
export function EvaluationsPanel({
  execution,
  documents,
}: {
  execution: ExecutionDetail
  documents: DocumentItem[]
}) {
  const [version, setVersion] = useState(0)
  const [creating, setCreating] = useState(false)
  const [correcting, setCorrecting] = useState<Evaluation | null>(null)
  const [voiding, setVoiding] = useState<Evaluation | null>(null)
  const evaluations = useResource(
    (signal) => evaluationsApi.forExecution(execution.id, signal),
    `${execution.id}|${execution.status}|${version}`,
  )
  const classifications = useResource(
    (signal) => evaluationsApi.classifications(signal),
    'classifications',
  )
  const references = useResource((signal) => evaluationsApi.references(signal), 'references')
  const approved = execution.status === 'approved'
  const refresh = () => setVersion((value) => value + 1)
  const dialogOpen = creating || correcting !== null

  return (
    <Panel
      title="Evaluación técnica"
      description="Juicio del ingeniero y condición declarada por informes, separados de las mediciones. La aplicación no clasifica por su cuenta."
      action={
        approved ? (
          <Button
            onClick={() => setCreating(true)}
            disabled={!classifications.data || !references.data}
          >
            Registrar evaluación
          </Button>
        ) : undefined
      }
    >
      {!approved ? (
        <Alert tone="info" title="La evaluación se registra sobre una prueba aprobada">
          {execution.status === 'superseded'
            ? 'Esta versión fue sustituida por una revisión. Sus evaluaciones se conservan; las nuevas se registran en la versión vigente.'
            : 'Apruebe la prueba para poder registrar su evaluación técnica.'}
        </Alert>
      ) : null}
      {evaluations.error ? (
        <Alert tone="error" title="No fue posible cargar las evaluaciones">
          {evaluations.error}
        </Alert>
      ) : null}
      {evaluations.data && evaluations.data.length === 0 ? (
        <p className={formStyles.muted}>Esta prueba no tiene evaluaciones registradas.</p>
      ) : null}
      {evaluations.data?.length ? (
        <ul className={styles.cards}>
          {evaluations.data.map((item) => (
            <EvaluationCard
              key={item.id}
              evaluation={item}
              assetId={execution.asset_id}
              onVoid={approved ? setVoiding : undefined}
              onCorrect={approved ? setCorrecting : undefined}
            />
          ))}
        </ul>
      ) : null}

      {dialogOpen && classifications.data && references.data ? (
        <EvaluationDialog
          key={correcting?.id ?? 'new'}
          open
          execution={execution}
          correcting={correcting}
          classifications={classifications.data}
          references={references.data}
          documents={documents}
          onClose={() => {
            setCreating(false)
            setCorrecting(null)
          }}
          onSaved={refresh}
        />
      ) : null}
      <ReasonDialog
        open={voiding !== null}
        title="Anular evaluación"
        description="La evaluación se conserva, marcada como anulada, con el motivo y el responsable."
        confirmLabel="Anular evaluación"
        onClose={() => setVoiding(null)}
        onConfirm={async ({ reason, person }) => {
          if (voiding) await evaluationsApi.void(voiding.id, reason, person)
          refresh()
        }}
      />
    </Panel>
  )
}
