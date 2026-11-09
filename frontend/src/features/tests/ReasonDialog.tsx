import { useState, type FormEvent, type ReactNode } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { TextAreaField, TextField } from '../../components/ui/Field'
import { getErrorMessage } from '../../services/api'
import styles from './Tests.module.css'

export interface ReasonValues {
  reason: string
  person: string
}

/**
 * Diálogo para acciones que exigen motivo y responsable: anular, corregir,
 * rechazar, devolver a borrador o solicitar una revisión. Nada cambia en silencio.
 */
export function ReasonDialog({
  open,
  title,
  description,
  personLabel = 'Responsable',
  reasonLabel = 'Motivo',
  askPerson = true,
  askReason = true,
  confirmLabel,
  children,
  onClose,
  onConfirm,
}: {
  open: boolean
  title: string
  description?: string
  personLabel?: string
  reasonLabel?: string
  askPerson?: boolean
  askReason?: boolean
  confirmLabel: string
  children?: ReactNode
  onClose: () => void
  onConfirm: (values: ReasonValues) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [person, setPerson] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (askReason && reason.trim().length < 3) {
      setError(`Escriba el ${reasonLabel.toLowerCase()} (al menos 3 caracteres).`)
      return
    }
    if (askPerson && person.trim().length < 2) {
      setError(`Indique ${personLabel.toLowerCase()}.`)
      return
    }
    setSaving(true)
    try {
      await onConfirm({ reason: reason.trim(), person: person.trim() })
      setReason('')
      setPerson('')
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} title={title} description={description} onClose={onClose}>
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se completó la acción">
              {error}
            </Alert>
          </div>
        ) : null}
        {children ? <div className={styles.full}>{children}</div> : null}
        {askPerson ? (
          <TextField
            className={styles.full}
            label={personLabel}
            required
            value={person}
            onChange={(event) => setPerson(event.target.value)}
          />
        ) : null}
        {askReason ? (
          <TextAreaField
            className={styles.full}
            label={reasonLabel}
            required
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        ) : null}
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : confirmLabel}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
