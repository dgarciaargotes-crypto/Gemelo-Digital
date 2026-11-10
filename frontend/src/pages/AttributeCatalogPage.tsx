import { useState, type FormEvent } from 'react'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { SelectField, TextField } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { StatusPill } from '../components/ui/StatusPill'
import { useResource } from '../features/assets/useResource'
import { attributesApi } from '../features/attributes/api'
import { CATEGORY_LABELS, DATA_TYPE_LABELS } from '../features/attributes/labels'
import type {
  AttributeCategory,
  AttributeDataType,
  AttributeDefinition,
} from '../features/attributes/types'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { getErrorMessage } from '../services/api'
import styles from '../features/documents/Documents.module.css'
import inventory from './inventory/InventoryPages.module.css'

function toKey(label: string): string {
  return label
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^(\d)/, 'a_$1')
    .slice(0, 80)
}

function NewAttributeForm({ onCreated }: { onCreated: () => void }) {
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<AttributeCategory>('other')
  const [dataType, setDataType] = useState<AttributeDataType>('text')
  const [unit, setUnit] = useState('')
  const [allowed, setAllowed] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const numeric = dataType === 'decimal' || dataType === 'integer'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (toKey(label).length < 2) {
      setError('Escriba el nombre del atributo.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await attributesApi.createDefinition({
        key: toKey(label),
        label: label.trim(),
        category,
        data_type: dataType,
        unit: unit.trim() || null,
        allowed_values:
          dataType === 'enum'
            ? allowed
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean)
            : null,
        min_value: numeric && min.trim() ? Number(min.replace(',', '.')) : null,
        max_value: numeric && max.trim() ? Number(max.replace(',', '.')) : null,
      })
      setLabel('')
      setUnit('')
      setAllowed('')
      setMin('')
      setMax('')
      onCreated()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title="Nuevo atributo"
      description="Queda disponible en la ficha de todos los motores sin cambiar la base de datos. La clave y el tipo no se pueden modificar después."
    >
      {error ? (
        <Alert tone="error" title="No se creó el atributo">
          {error}
        </Alert>
      ) : null}
      <form className={inventory.formGrid} onSubmit={submit} noValidate>
        <TextField
          label="Nombre visible"
          required
          value={label}
          maxLength={160}
          hint={toKey(label) ? `Clave: ${toKey(label)}` : undefined}
          onChange={(event) => setLabel(event.target.value)}
        />
        <SelectField
          label="Categoría"
          required
          value={category}
          onChange={(event) => setCategory(event.target.value as AttributeCategory)}
        >
          {Object.entries(CATEGORY_LABELS).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Tipo de dato"
          required
          value={dataType}
          onChange={(event) => setDataType(event.target.value as AttributeDataType)}
        >
          {Object.entries(DATA_TYPE_LABELS).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Unidad"
          value={unit}
          maxLength={30}
          onChange={(event) => setUnit(event.target.value)}
        />
        {dataType === 'enum' ? (
          <TextField
            label="Valores permitidos"
            required
            value={allowed}
            hint="Separados por comas."
            onChange={(event) => setAllowed(event.target.value)}
          />
        ) : null}
        {numeric ? (
          <>
            <TextField
              label="Mínimo"
              inputMode="decimal"
              value={min}
              hint="Solo para detectar errores de captura. No es un límite técnico."
              onChange={(event) => setMin(event.target.value)}
            />
            <TextField
              label="Máximo"
              inputMode="decimal"
              value={max}
              onChange={(event) => setMax(event.target.value)}
            />
          </>
        ) : null}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Creando…' : 'Crear atributo'}
          </Button>
        </div>
      </form>
    </Panel>
  )
}

export function AttributeCatalogPage() {
  useDocumentTitle('Catálogo de atributos')
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const definitions = useResource((signal) => attributesApi.definitions(signal), String(version))

  async function toggle(definition: AttributeDefinition) {
    setError(null)
    try {
      await attributesApi.setDefinitionActive(definition.id, !definition.is_active)
      setVersion((value) => value + 1)
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <div className={inventory.page}>
      <PageHeader
        eyebrow="Configuración"
        title="Catálogo de atributos"
        description="Datos técnicos que se pueden registrar en DATA_MOTOR. Este catálogo no contiene valores de ningún motor."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Configuración', to: '/configuracion' },
          { label: 'Catálogo de atributos' },
        ]}
      />
      {definitions.error ? (
        <Alert tone="error" title="No fue posible cargar el catálogo">
          {definitions.error}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" title="Operación no realizada">
          {error}
        </Alert>
      ) : null}
      <NewAttributeForm onCreated={() => setVersion((value) => value + 1)} />
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Atributos">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Atributo</th>
              <th scope="col">Categoría</th>
              <th scope="col">Tipo</th>
              <th scope="col">Unidad</th>
              <th scope="col">Estado</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            {definitions.data?.map((definition) => (
              <tr key={definition.id}>
                <td>
                  <strong>{definition.label}</strong>
                  <p className={styles.meta}>{definition.key}</p>
                </td>
                <td>{CATEGORY_LABELS[definition.category]}</td>
                <td>{DATA_TYPE_LABELS[definition.data_type]}</td>
                <td>{definition.unit ?? '—'}</td>
                <td>
                  <StatusPill tone={definition.is_active ? 'success' : 'neutral'}>
                    {definition.is_active ? 'Activo' : 'Inactivo'}
                  </StatusPill>
                </td>
                <td>
                  <Button
                    variant="ghost"
                    className={styles.small}
                    aria-label={`${definition.is_active ? 'Desactivar' : 'Activar'} ${definition.label}`}
                    onClick={() => toggle(definition)}
                  >
                    {definition.is_active ? 'Desactivar' : 'Activar'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
