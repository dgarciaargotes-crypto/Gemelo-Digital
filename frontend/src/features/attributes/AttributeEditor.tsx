import { useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { getErrorMessage } from '../../services/api'
import type { DocumentItem } from '../documents/types'
import { attributesApi } from './api'
import { SOURCE_LABELS } from './labels'
import type { AssetAttribute, AttributeSource } from './types'
import styles from './AttributeSheet.module.css'

interface AttributeEditorProps {
  assetId: string
  attribute: AssetAttribute
  documents: DocumentItem[]
  onClose: () => void
  onSaved: () => void
}

function ValueInput({
  attribute,
  value,
  onChange,
}: {
  attribute: AssetAttribute
  value: string
  onChange: (value: string) => void
}) {
  const { definition } = attribute
  const hint = [
    definition.min_value !== null ? `Mínimo ${definition.min_value}` : null,
    definition.max_value !== null ? `Máximo ${definition.max_value}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  if (definition.data_type === 'enum' || definition.data_type === 'boolean') {
    const options =
      definition.data_type === 'boolean' ? ['true', 'false'] : (definition.allowed_values ?? [])
    return (
      <SelectField
        label="Valor"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Seleccione…</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option === 'true' ? 'Sí' : option === 'false' ? 'No' : option}
          </option>
        ))}
      </SelectField>
    )
  }
  const type = definition.data_type === 'date' ? 'date' : 'text'
  const numeric = definition.data_type === 'decimal' || definition.data_type === 'integer'
  return (
    <TextField
      label="Valor"
      required
      type={type}
      inputMode={numeric ? 'decimal' : undefined}
      value={value}
      suffix={definition.unit ?? undefined}
      hint={hint || undefined}
      maxLength={2000}
      onChange={(event) => onChange(event.target.value)}
      autoFocus
    />
  )
}

export function AttributeEditor({
  assetId,
  attribute,
  documents,
  onClose,
  onSaved,
}: AttributeEditorProps) {
  const { definition, current } = attribute
  const [value, setValue] = useState(current ? String(current.value) : '')
  const [sourceType, setSourceType] = useState<AttributeSource>(current?.source_type ?? 'nameplate')
  const [sourceReference, setSourceReference] = useState(current?.source_reference ?? '')
  const [sourceDocument, setSourceDocument] = useState(current?.source_document?.id ?? '')
  const [originalValue, setOriginalValue] = useState(current?.original_value ?? '')
  const [originalUnit, setOriginalUnit] = useState(current?.original_unit ?? '')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!value.trim()) {
      setError('Escriba el valor tal como aparece en la fuente.')
      return
    }
    if (sourceReference.trim().length < 3) {
      setError('Indique la fuente: documento, página o inspección de la que sale el valor.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await attributesApi.record(assetId, definition.key, {
        value: definition.data_type === 'boolean' ? value === 'true' : value.trim(),
        original_value: originalValue.trim() || null,
        original_unit: originalUnit.trim() || null,
        source_type: sourceType,
        source_reference: sourceReference.trim(),
        source_document_id: sourceDocument || null,
        version: current?.row_version ?? null,
        reason: reason.trim() || null,
      })
      onSaved()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={definition.label}
      description="Registre solo datos tomados de una fuente. Si no se conoce, deje el campo sin valor. Un valor corregido vuelve a quedar pendiente de verificación."
    >
      <form onSubmit={submit} className={styles.form} noValidate>
        {error ? (
          <Alert tone="error" title="No se guardó el valor">
            {error}
          </Alert>
        ) : null}
        <ValueInput attribute={attribute} value={value} onChange={setValue} />
        <SelectField
          label="Tipo de fuente"
          required
          value={sourceType}
          onChange={(event) => setSourceType(event.target.value as AttributeSource)}
        >
          {Object.entries(SOURCE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Referencia de la fuente"
          required
          value={sourceReference}
          maxLength={2000}
          placeholder="Documento, página, foto de placa…"
          onChange={(event) => setSourceReference(event.target.value)}
        />
        {documents.length ? (
          <SelectField
            label="Documento del motor que lo respalda"
            value={sourceDocument}
            onChange={(event) => setSourceDocument(event.target.value)}
          >
            <option value="">Sin documento vinculado</option>
            {documents.map((document) => (
              <option key={document.id} value={document.id}>
                {document.title}
              </option>
            ))}
          </SelectField>
        ) : null}
        <div className={styles.formRow}>
          <TextField
            label="Valor leído en la fuente"
            value={originalValue}
            maxLength={255}
            hint="Si difiere en su escritura."
            onChange={(event) => setOriginalValue(event.target.value)}
          />
          <TextField
            label="Unidad leída"
            value={originalUnit}
            maxLength={30}
            hint={definition.unit ? `No hay conversiones: debe ser ${definition.unit}.` : undefined}
            onChange={(event) => setOriginalUnit(event.target.value)}
          />
        </div>
        {current ? (
          <TextAreaField
            label="Motivo de la corrección"
            value={reason}
            maxLength={2000}
            onChange={(event) => setReason(event.target.value)}
          />
        ) : null}
        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar valor'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
