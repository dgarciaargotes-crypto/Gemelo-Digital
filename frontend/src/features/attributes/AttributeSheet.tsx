import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SelectField, TextAreaField } from '../../components/ui/Field'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import { NOT_REGISTERED, VERIFICATION_LABELS, formatShortDate } from '../assets/labels'
import type { AssetDetail, VerificationStatus } from '../assets/types'
import { useResource } from '../assets/useResource'
import { documentsApi } from '../documents/api'
import { attributesApi } from './api'
import { AttributeEditor } from './AttributeEditor'
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  HISTORY_LABELS,
  REVIEW_LABELS,
  SOURCE_LABELS,
  displayAttributeValue,
  historyDetail,
  reviewTone,
} from './labels'
import type { AssetAttribute } from './types'
import styles from './AttributeSheet.module.css'

function HistoryDialog({
  assetId,
  attribute,
  onClose,
}: {
  assetId: string
  attribute: AssetAttribute
  onClose: () => void
}) {
  const { key, label } = attribute.definition
  const history = useResource(
    (signal) => attributesApi.history(assetId, key, signal),
    `${assetId}|${key}`,
  )
  return (
    <Dialog open onClose={onClose} title={`Historial: ${label}`}>
      {history.error ? (
        <Alert tone="error" title="Historial no disponible">
          {history.error}
        </Alert>
      ) : null}
      <ol className={styles.history}>
        {history.data?.items.map((entry) => (
          <li key={entry.id}>
            <p className={styles.historyTitle}>{HISTORY_LABELS[entry.action] ?? entry.action}</p>
            <p className={styles.meta}>
              {formatShortDate(entry.occurred_at)} · {entry.actor}
            </p>
            <p className={styles.historyValue}>{historyDetail(entry)}</p>
            {entry.reason ? <p className={styles.meta}>Motivo: {entry.reason}</p> : null}
          </li>
        ))}
      </ol>
    </Dialog>
  )
}

function RejectDialog({
  attribute,
  onCancel,
  onConfirm,
}: {
  attribute: AssetAttribute
  onCancel: () => void
  onConfirm: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (reason.trim().length < 3) {
      setError('Indique el motivo del rechazo.')
      return
    }
    await onConfirm(reason.trim())
  }

  return (
    <Dialog open onClose={onCancel} title={`Rechazar: ${attribute.definition.label}`}>
      <form onSubmit={submit} className={styles.form} noValidate>
        <TextAreaField
          label="Motivo del rechazo"
          required
          value={reason}
          error={error ?? undefined}
          maxLength={2000}
          onChange={(event) => setReason(event.target.value)}
          autoFocus
        />
        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit">Confirmar rechazo</Button>
        </div>
      </form>
    </Dialog>
  )
}

function AssetVerificationPanel({
  asset,
  onChanged,
}: {
  asset: AssetDetail
  onChanged: () => void
}) {
  const [status, setStatus] = useState<VerificationStatus>(asset.verification_status)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await attributesApi.setAssetVerification(
        asset.id,
        status,
        asset.row_version,
        note.trim() || null,
      )
      setNote('')
      onChanged()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title="Verificación de la ficha"
      description="La ficha solo se marca como verificada cuando tiene valores y todos están verificados."
    >
      {error ? (
        <Alert tone="error" title="No se cambió la verificación">
          {error}
        </Alert>
      ) : null}
      <form className={styles.verification} onSubmit={submit} noValidate>
        <SelectField
          label="Estado de verificación"
          required
          value={status}
          onChange={(event) => setStatus(event.target.value as VerificationStatus)}
        >
          {Object.entries(VERIFICATION_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          label="Nota"
          value={note}
          maxLength={2000}
          rows={1}
          onChange={(event) => setNote(event.target.value)}
        />
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy ? 'Guardando…' : 'Actualizar verificación'}
        </Button>
      </form>
    </Panel>
  )
}

export function AttributeSheet({
  asset,
  onChanged,
}: {
  asset: AssetDetail
  onChanged: () => void
}) {
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<AssetAttribute | null>(null)
  const [viewing, setViewing] = useState<AssetAttribute | null>(null)
  const [rejecting, setRejecting] = useState<AssetAttribute | null>(null)
  const [error, setError] = useState<string | null>(null)
  const attributes = useResource(
    (signal) => attributesApi.list(asset.id, signal),
    `${asset.id}|${version}`,
  )
  // Se recarga al abrir el editor: incluye documentos cargados después de abrir la página.
  const documents = useResource(
    (signal) => documentsApi.list(asset.id, {}, signal),
    `${asset.id}|${editing?.definition.key ?? ''}`,
  )
  const editable = asset.status !== 'retired'

  function refresh() {
    setVersion((value) => value + 1)
  }

  async function review(
    attribute: AssetAttribute,
    status: 'verified' | 'rejected' | 'pending',
    reason: string | null = null,
  ) {
    if (!attribute.current) return
    setError(null)
    try {
      await attributesApi.review(
        asset.id,
        attribute.definition.key,
        status,
        attribute.current.row_version,
        reason,
      )
      setRejecting(null)
      refresh()
    } catch (caught) {
      setRejecting(null)
      setError(getErrorMessage(caught))
    }
  }

  const items = attributes.data?.items ?? []

  return (
    <div className={styles.sheet}>
      {!editable ? (
        <Alert tone="info" title="Motor retirado">
          La ficha técnica se conserva para consulta y no admite cambios. No se transfiere al
          sucesor.
        </Alert>
      ) : null}
      {attributes.error ? (
        <Alert tone="error" title="No fue posible cargar la ficha técnica">
          {attributes.error}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" title="Operación no realizada">
          {error}
        </Alert>
      ) : null}
      {editable ? <AssetVerificationPanel asset={asset} onChanged={onChanged} /> : null}

      {CATEGORY_ORDER.map((category) => {
        const rows = items.filter((item) => item.definition.category === category)
        if (!rows.length) return null
        return (
          <Panel key={category} title={CATEGORY_LABELS[category]}>
            <ul className={styles.rows}>
              {rows.map((attribute) => {
                const { definition, current } = attribute
                return (
                  <li key={definition.id} className={styles.row}>
                    <div className={styles.info}>
                      <p className={styles.label}>{definition.label}</p>
                      {current ? (
                        <>
                          <p className={styles.value}>
                            {displayAttributeValue(current.value, definition.unit)}
                          </p>
                          <p className={styles.meta}>
                            Fuente: {SOURCE_LABELS[current.source_type]} ·{' '}
                            {current.source_reference}
                            {current.source_document ? (
                              <>
                                {' · '}
                                <Link
                                  to={`/inventario/${asset.id}/documentos/${current.source_document.id}`}
                                >
                                  {current.source_document.title}
                                </Link>
                              </>
                            ) : null}
                          </p>
                          <p className={styles.meta}>
                            {current.original_value
                              ? `Leído: ${current.original_value} ${current.original_unit ?? ''} · `
                              : ''}
                            Registrado por {current.recorded_by},{' '}
                            {formatShortDate(current.recorded_at)}
                            {current.verified_by && current.verified_at
                              ? ` · Revisado por ${current.verified_by}, ${formatShortDate(current.verified_at)}`
                              : ''}
                          </p>
                        </>
                      ) : (
                        <p className={styles.missing}>{NOT_REGISTERED}</p>
                      )}
                    </div>
                    <div className={styles.actions}>
                      {current ? (
                        <StatusPill tone={reviewTone(current.verification_status)}>
                          {REVIEW_LABELS[current.verification_status]}
                        </StatusPill>
                      ) : null}
                      {editable && definition.is_active ? (
                        <Button
                          variant="secondary"
                          className={styles.small}
                          aria-label={`${current ? 'Corregir' : 'Registrar'} ${definition.label}`}
                          onClick={() => setEditing(attribute)}
                        >
                          {current ? 'Corregir' : 'Registrar'}
                        </Button>
                      ) : null}
                      {editable && current?.verification_status === 'pending' ? (
                        <>
                          <Button
                            variant="secondary"
                            className={styles.small}
                            aria-label={`Verificar ${definition.label}`}
                            onClick={() => review(attribute, 'verified')}
                          >
                            Verificar
                          </Button>
                          <Button
                            variant="ghost"
                            className={styles.small}
                            aria-label={`Rechazar ${definition.label}`}
                            onClick={() => setRejecting(attribute)}
                          >
                            Rechazar
                          </Button>
                        </>
                      ) : null}
                      {editable && current && current.verification_status !== 'pending' ? (
                        <Button
                          variant="ghost"
                          className={styles.small}
                          aria-label={`Reabrir ${definition.label}`}
                          onClick={() => review(attribute, 'pending')}
                        >
                          Reabrir
                        </Button>
                      ) : null}
                      {current ? (
                        <Button
                          variant="ghost"
                          className={styles.small}
                          aria-label={`Historial de ${definition.label}`}
                          onClick={() => setViewing(attribute)}
                        >
                          Historial
                        </Button>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )
      })}

      {editing ? (
        <AttributeEditor
          assetId={asset.id}
          attribute={editing}
          documents={documents.data?.items ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            refresh()
            onChanged()
          }}
        />
      ) : null}
      {viewing ? (
        <HistoryDialog assetId={asset.id} attribute={viewing} onClose={() => setViewing(null)} />
      ) : null}
      {rejecting ? (
        <RejectDialog
          attribute={rejecting}
          onCancel={() => setRejecting(null)}
          onConfirm={(reason) => review(rejecting, 'rejected', reason)}
        />
      ) : null}
    </div>
  )
}
