import { useState, type FormEvent } from 'react'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { Dialog } from '../components/ui/Dialog'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { SelectField, TextAreaField, TextField } from '../components/ui/Field'
import { StatusPill } from '../components/ui/StatusPill'
import { useResource } from '../features/assets/useResource'
import { testsApi, type NewParameter } from '../features/tests/api'
import { CATEGORY_LABELS, DATA_TYPE_LABELS, MODALITY_LABELS } from '../features/tests/labels'
import type {
  ParameterDataType,
  Quantity,
  TestCategory,
  TestModality,
  TestType,
} from '../features/tests/types'
import styles from '../features/tests/Tests.module.css'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { getErrorMessage } from '../services/api'
import { LoadingState } from '../components/ui/LoadingState'

function TypeDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<TestCategory>('electrical')
  const [modality, setModality] = useState<TestModality>('offline')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await testsApi.createType({
        code,
        name,
        category,
        modality,
        description: description || null,
      })
      setCode('')
      setName('')
      setDescription('')
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nuevo tipo de prueba"
      description="Queda con validación técnica pendiente."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se creó el tipo">
              {error}
            </Alert>
          </div>
        ) : null}
        <TextField
          label="Código"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint="Ej.: SURGE_TEST"
        />
        <TextField label="Nombre" required value={name} onChange={(e) => setName(e.target.value)} />
        <SelectField
          label="Categoría"
          value={category}
          onChange={(e) => setCategory(e.target.value as TestCategory)}
        >
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Modalidad"
          value={modality}
          onChange={(e) => setModality(e.target.value as TestModality)}
        >
          {Object.entries(MODALITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          className={styles.full}
          label="Descripción y referencia"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit">Crear tipo</Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

const FLAGS: { key: keyof NewParameter; label: string }[] = [
  { key: 'is_required', label: 'Obligatorio' },
  { key: 'allows_multiple', label: 'Varias lecturas' },
  { key: 'uses_phase', label: 'Por fase o devanado' },
  { key: 'uses_elapsed_time', label: 'Con tiempo de lectura' },
  { key: 'uses_point', label: 'Por punto de medición' },
  { key: 'uses_direction', label: 'Con dirección' },
]

function ParameterDialog({
  testType,
  units,
  onClose,
  onSaved,
}: {
  testType: TestType
  units: Quantity[]
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState<NewParameter>({
    code: '',
    name: '',
    data_type: 'decimal',
    quantity: '',
  })
  const [isSeries, setIsSeries] = useState(false)
  const [options, setOptions] = useState('')
  const [error, setError] = useState<string | null>(null)
  const numeric = form.data_type === 'decimal' || form.data_type === 'integer'
  const quantityUnits = units.find((item) => item.code === form.quantity)?.units ?? []
  const xUnits = units.find((item) => item.code === form.series_x_quantity)?.units ?? []
  const update = (patch: Partial<NewParameter>) =>
    setForm((previous) => ({ ...previous, ...patch }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await testsApi.addParameter(testType.id, {
        ...form,
        quantity: numeric ? form.quantity || null : null,
        default_unit: numeric ? form.default_unit || null : null,
        enum_options:
          form.data_type === 'enum'
            ? options
                .split('\n')
                .map((item) => item.trim())
                .filter(Boolean)
            : null,
        series_x_quantity: isSeries ? form.series_x_quantity || null : null,
        series_x_label: isSeries ? form.series_x_label || null : null,
        series_x_default_unit: isSeries ? form.series_x_default_unit || null : null,
      })
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Nuevo parámetro de ${testType.name}`}
      description="El código, el tipo de dato y la magnitud no podrán cambiarse después."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se creó el parámetro">
              {error}
            </Alert>
          </div>
        ) : null}
        <TextField
          label="Código"
          required
          value={form.code}
          onChange={(e) => update({ code: e.target.value })}
        />
        <TextField
          label="Nombre"
          required
          value={form.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        <SelectField
          label="Tipo de dato"
          value={form.data_type}
          onChange={(e) => update({ data_type: e.target.value as ParameterDataType })}
        >
          {Object.entries(DATA_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Tipo de valor"
          value={form.value_kind ?? 'measured'}
          onChange={(e) => update({ value_kind: e.target.value as 'measured' | 'calculated' })}
        >
          <option value="measured">Medido</option>
          <option value="calculated">Calculado</option>
        </SelectField>
        {numeric ? (
          <>
            <SelectField
              label="Magnitud"
              value={form.quantity ?? ''}
              onChange={(e) => update({ quantity: e.target.value, default_unit: '' })}
            >
              <option value="">Seleccione…</option>
              {units.map((quantity) => (
                <option key={quantity.code} value={quantity.code}>
                  {quantity.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Unidad sugerida"
              value={form.default_unit ?? ''}
              onChange={(e) => update({ default_unit: e.target.value })}
            >
              <option value="">—</option>
              {quantityUnits.map((unit) => (
                <option key={`${unit.symbol}${unit.name}`} value={unit.symbol}>
                  {unit.symbol} · {unit.name}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        {form.data_type === 'enum' ? (
          <TextAreaField
            className={styles.full}
            label="Opciones (una por línea)"
            rows={3}
            value={options}
            onChange={(e) => setOptions(e.target.value)}
          />
        ) : null}
        <fieldset className={`${styles.full} ${styles.checkboxRow}`}>
          <legend className="visually-hidden">Comportamiento</legend>
          {FLAGS.map((flag) => (
            <label key={flag.key}>
              <input
                type="checkbox"
                checked={Boolean(form[flag.key])}
                onChange={(e) => update({ [flag.key]: e.target.checked })}
              />
              {flag.label}
            </label>
          ))}
          {form.data_type === 'decimal' ? (
            <label>
              <input
                type="checkbox"
                checked={isSeries}
                onChange={(e) => setIsSeries(e.target.checked)}
              />
              Serie de puntos (x-y)
            </label>
          ) : null}
        </fieldset>
        {isSeries ? (
          <>
            <TextField
              label="Nombre del eje x"
              value={form.series_x_label ?? ''}
              onChange={(e) => update({ series_x_label: e.target.value })}
            />
            <SelectField
              label="Magnitud del eje x"
              value={form.series_x_quantity ?? ''}
              onChange={(e) => update({ series_x_quantity: e.target.value })}
            >
              <option value="">Seleccione…</option>
              {units.map((quantity) => (
                <option key={quantity.code} value={quantity.code}>
                  {quantity.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Unidad sugerida del eje x"
              value={form.series_x_default_unit ?? ''}
              onChange={(e) => update({ series_x_default_unit: e.target.value })}
            >
              <option value="">—</option>
              {xUnits.map((unit) => (
                <option key={`${unit.symbol}${unit.name}`} value={unit.symbol}>
                  {unit.symbol}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        <TextAreaField
          className={styles.full}
          label="Referencia técnica"
          rows={2}
          value={form.technical_reference ?? ''}
          onChange={(e) => update({ technical_reference: e.target.value })}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit">Agregar parámetro</Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export function TestCatalogPage() {
  useDocumentTitle('Catálogo de pruebas')
  const [version, setVersion] = useState(0)
  const [creating, setCreating] = useState(false)
  const [adding, setAdding] = useState<TestType | null>(null)
  const [error, setError] = useState<string | null>(null)
  const types = useResource((signal) => testsApi.types(signal), String(version))
  const units = useResource((signal) => testsApi.units(signal), 'units')
  const refresh = () => setVersion((value) => value + 1)

  async function toggle(
    type: TestType,
    patch: { status?: 'active' | 'inactive'; validation_status?: 'pending' | 'validated' },
  ) {
    setError(null)
    try {
      await testsApi.updateType(type.id, { version: type.row_version, ...patch })
      refresh()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <div className={styles.stack}>
      <PageHeader
        eyebrow="Configuración"
        title="Catálogo de pruebas"
        description="Tipos de prueba y parámetros de PRUEBA_MOTOR. Un tipo nuevo no requiere cambios de software. Los rangos informativos nunca son criterios de aceptación."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Configuración', to: '/configuracion' },
          { label: 'Catálogo de pruebas' },
        ]}
        actions={<Button onClick={() => setCreating(true)}>Nuevo tipo de prueba</Button>}
      />
      <Alert tone="info" title="Catálogo pendiente de validación técnica">
        El catálogo eléctrico inicial proviene de la especificación de la Fase 3. Servicios Técnicos
        Eléctricos debe confirmar parámetros, procedimientos y normas aplicables antes de marcar
        cada tipo como validado.
      </Alert>
      {error ? (
        <Alert tone="error" title="No se guardó el cambio">
          {error}
        </Alert>
      ) : null}
      {types.data?.map((type) => (
        <Panel
          key={type.id}
          title={type.name}
          description={type.description ?? undefined}
          action={
            <span className={styles.rowActions}>
              <Button variant="secondary" onClick={() => setAdding(type)}>
                Agregar parámetro
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  toggle(type, {
                    validation_status:
                      type.validation_status === 'pending' ? 'validated' : 'pending',
                  })
                }
              >
                {type.validation_status === 'pending' ? 'Marcar validado' : 'Marcar pendiente'}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  toggle(type, { status: type.status === 'active' ? 'inactive' : 'active' })
                }
              >
                {type.status === 'active' ? 'Desactivar' : 'Activar'}
              </Button>
            </span>
          }
        >
          <div className={styles.chips}>
            <StatusPill tone="info">{type.code}</StatusPill>
            <StatusPill tone="neutral">{CATEGORY_LABELS[type.category]}</StatusPill>
            <StatusPill tone="neutral">{MODALITY_LABELS[type.modality]}</StatusPill>
            <StatusPill tone={type.validation_status === 'validated' ? 'success' : 'neutral'}>
              {type.validation_status === 'validated' ? 'Validado' : 'Validación pendiente'}
            </StatusPill>
            {type.status === 'inactive' ? <StatusPill tone="neutral">Inactivo</StatusPill> : null}
            <span className={styles.muted}>Configuración v{type.config_version}</span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Parámetro</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Unidad</th>
                  <th scope="col">Contexto</th>
                </tr>
              </thead>
              <tbody>
                {type.parameters.map((parameter) => (
                  <tr key={parameter.id}>
                    <td className={styles.key}>{parameter.code}</td>
                    <td>
                      {parameter.name}
                      {parameter.is_required ? (
                        <div className={styles.muted}>Obligatorio</div>
                      ) : null}
                    </td>
                    <td>
                      {parameter.series_x_quantity
                        ? `Serie: ${parameter.series_x_label ?? 'x'} → valor`
                        : DATA_TYPE_LABELS[parameter.data_type]}
                      {parameter.value_kind === 'calculated' ? (
                        <div className={styles.muted}>Calculado</div>
                      ) : null}
                    </td>
                    <td>{parameter.default_unit ?? '—'}</td>
                    <td className={styles.muted}>
                      {[
                        parameter.uses_phase && 'fase',
                        parameter.uses_elapsed_time && 'tiempo',
                        parameter.uses_point && 'punto',
                        parameter.uses_direction && 'dirección',
                        parameter.allows_multiple && 'varias lecturas',
                      ]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ))}
      {types.loading && !types.data ? <LoadingState label="Cargando catálogo…" /> : null}
      <TypeDialog open={creating} onClose={() => setCreating(false)} onSaved={refresh} />
      {adding && units.data ? (
        <ParameterDialog
          testType={adding}
          units={units.data}
          onClose={() => setAdding(null)}
          onSaved={refresh}
        />
      ) : null}
    </div>
  )
}
