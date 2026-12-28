import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { SelectField, TextField } from '../../components/ui/Field'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import type { AssetDetail } from '../assets/types'
import { useResource } from '../assets/useResource'
import { testsApi } from './api'
import {
  CATEGORY_LABELS,
  MODALITY_LABELS,
  STATUS_LABELS,
  STATUS_TONES,
  formatDateTimeShort,
  fromLocalInput,
  toLocalInput,
} from './labels'
import type { ExecutionStatus, TestCategory, TestModality, TestType } from './types'
import styles from './Tests.module.css'
import { LoadingState } from '../../components/ui/LoadingState'

export function StatusBadge({
  status,
  selfReview,
}: {
  status: ExecutionStatus
  selfReview?: boolean
}) {
  return (
    <span className={styles.chips}>
      <StatusPill tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</StatusPill>
      {selfReview ? (
        <StatusPill tone="neutral" className={styles.selfReview}>
          Autorrevisión
        </StatusPill>
      ) : null}
    </span>
  )
}

function NewTestDialog({
  asset,
  types,
  open,
  onClose,
}: {
  asset: AssetDetail
  types: TestType[]
  open: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [typeId, setTypeId] = useState('')
  const [executedAt, setExecutedAt] = useState(() => toLocalInput(new Date().toISOString()))
  const [responsible, setResponsible] = useState('')
  const [recordedBy, setRecordedBy] = useState('')
  const [instrument, setInstrument] = useState('')
  const [serial, setSerial] = useState('')
  const [procedure, setProcedure] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const active = types.filter((type) => type.status === 'active')
  const groups = (['electrical', 'vibration', 'thermography', 'other'] as TestCategory[])
    .map((category) => ({
      category,
      items: active.filter((type) => type.category === category),
    }))
    .filter((group) => group.items.length)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!typeId || !executedAt || responsible.trim().length < 2) {
      setError('Seleccione el tipo de prueba e indique la fecha y el responsable.')
      return
    }
    setSaving(true)
    try {
      const created = await testsApi.create(asset.id, {
        test_type_id: typeId,
        executed_at: fromLocalInput(executedAt),
        responsible_name: responsible.trim(),
        recorded_by_name: recordedBy.trim() || null,
        instrument_name: instrument.trim() || null,
        instrument_serial: serial.trim() || null,
        procedure: procedure.trim() || null,
      })
      navigate(`/inventario/${asset.id}/pruebas/${created.id}`)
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
      title="Registrar prueba"
      description="La prueba queda en borrador y ligada a este motor de forma permanente."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se registró la prueba">
              {error}
            </Alert>
          </div>
        ) : null}
        <SelectField
          className={styles.full}
          label="Tipo de prueba"
          required
          value={typeId}
          onChange={(event) => setTypeId(event.target.value)}
        >
          <option value="">Seleccione…</option>
          {groups.map((group) => (
            <optgroup key={group.category} label={CATEGORY_LABELS[group.category]}>
              {group.items.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name} · {MODALITY_LABELS[type.modality]}
                </option>
              ))}
            </optgroup>
          ))}
        </SelectField>
        <TextField
          label="Fecha y hora de ejecución"
          type="datetime-local"
          required
          value={executedAt}
          onChange={(event) => setExecutedAt(event.target.value)}
          hint="Hora local de este equipo."
        />
        <TextField
          label="Responsable de la prueba"
          required
          value={responsible}
          onChange={(event) => setResponsible(event.target.value)}
        />
        <TextField
          label="Registrado por"
          value={recordedBy}
          onChange={(event) => setRecordedBy(event.target.value)}
          hint="Si es distinto del responsable."
        />
        <TextField
          label="Instrumento"
          value={instrument}
          onChange={(event) => setInstrument(event.target.value)}
        />
        <TextField
          label="Número de serie del instrumento"
          value={serial}
          onChange={(event) => setSerial(event.target.value)}
        />
        <TextField
          label="Procedimiento"
          value={procedure}
          onChange={(event) => setProcedure(event.target.value)}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Registrando…' : 'Registrar y continuar'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Pestaña PRUEBA_MOTOR de la ficha: todas las pruebas del motor. */
export function TestHistory({
  asset,
  fixedCategory,
}: {
  asset: AssetDetail
  /** Cuando se abre desde el menú de pruebas, la categoría queda fija. */
  fixedCategory?: TestCategory
}) {
  const [chosenCategory, setCategory] = useState<TestCategory | ''>('')
  const category = fixedCategory ?? chosenCategory
  const [modality, setModality] = useState<TestModality | ''>('')
  const [status, setStatus] = useState<ExecutionStatus | ''>('')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [typeId, setTypeId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [responsible, setResponsible] = useState('')
  const [creating, setCreating] = useState(false)
  const types = useResource((signal) => testsApi.types(signal), 'types')
  const typeOptions = (types.data ?? []).filter((type) => !category || type.category === category)
  const chosenType = typeOptions.some((type) => type.id === typeId) ? typeId : ''
  const key = [asset.id, category, modality, status, order, chosenType, from, to, responsible].join(
    '|',
  )
  const list = useResource(
    (signal) =>
      testsApi.list(
        asset.id,
        {
          category,
          modality,
          status: status ? [status] : [],
          test_type_id: chosenType,
          date_from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
          date_to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
          responsible: responsible.trim(),
          order,
          page_size: 200,
        },
        signal,
      ),
    key,
  )

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        {fixedCategory ? null : (
          <SelectField
            label="Categoría"
            value={category}
            onChange={(event) => setCategory(event.target.value as TestCategory | '')}
          >
            <option value="">Todas</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          label="Tipo de prueba"
          value={chosenType}
          onChange={(event) => setTypeId(event.target.value)}
        >
          <option value="">Todos</option>
          {typeOptions.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Modalidad"
          value={modality}
          onChange={(event) => setModality(event.target.value as TestModality | '')}
        >
          <option value="">Todas</option>
          {Object.entries(MODALITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Estado"
          value={status}
          onChange={(event) => setStatus(event.target.value as ExecutionStatus | '')}
        >
          <option value="">Todos</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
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
        <TextField
          label="Responsable"
          value={responsible}
          onChange={(event) => setResponsible(event.target.value)}
        />
        <SelectField
          label="Orden"
          value={order}
          onChange={(event) => setOrder(event.target.value as 'asc' | 'desc')}
        >
          <option value="desc">Más recientes primero</option>
          <option value="asc">Más antiguas primero</option>
        </SelectField>
        <div className={styles.grow} />
        <Button onClick={() => setCreating(true)} disabled={!types.data}>
          Registrar prueba
        </Button>
      </div>

      {list.error ? (
        <Alert tone="error" title="No fue posible cargar las pruebas">
          {list.error}
        </Alert>
      ) : null}

      {list.data && list.data.items.length === 0 ? (
        <EmptyState
          title="Sin pruebas registradas"
          badge="Sin registros"
          titleAs="h3"
          description="No hay pruebas con estos filtros. Las pruebas del motor aparecen aquí en orden cronológico."
        />
      ) : null}

      {list.data && list.data.items.length ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="visually-hidden">Pruebas del motor {asset.name}</caption>
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Prueba</th>
                <th scope="col">Modalidad</th>
                <th scope="col">Estado</th>
                <th scope="col">Responsable</th>
                <th scope="col">Datos</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((item) => (
                <tr key={item.id}>
                  <td className={styles.numeric}>{formatDateTimeShort(item.executed_at)}</td>
                  <td>
                    <Link className={styles.link} to={`/inventario/${asset.id}/pruebas/${item.id}`}>
                      {item.test_type.name}
                    </Link>
                    {item.revision_number > 1 ? (
                      <div className={styles.muted}>Revisión {item.revision_number}</div>
                    ) : null}
                  </td>
                  <td>{MODALITY_LABELS[item.modality]}</td>
                  <td>
                    <StatusBadge status={item.status} selfReview={item.self_review} />
                  </td>
                  <td>{item.responsible_name}</td>
                  <td className={styles.numeric}>{item.measurement_count + item.series_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {list.loading && !list.data ? <LoadingState label="Cargando pruebas…" /> : null}

      {types.data ? (
        <NewTestDialog
          asset={asset}
          types={
            fixedCategory
              ? types.data.filter((type) => type.category === fixedCategory)
              : types.data
          }
          open={creating}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </div>
  )
}
