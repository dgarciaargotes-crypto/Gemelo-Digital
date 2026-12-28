import { useSystemStatus, type SystemPhase } from '../../features/system/system-context'
import { formatDateTime } from '../../utils/format'
import { AlertIcon, RefreshIcon } from '../icons/Icons'
import { Button } from './Button'
import { StatusPill, type StatusTone } from './StatusPill'
import styles from './SystemStatusCard.module.css'

const STATUS_COPY: Record<SystemPhase, { label: string; tone: StatusTone; message: string }> = {
  loading: {
    label: 'Verificando',
    tone: 'info',
    message: 'Consultando el estado de la API y de la base de datos…',
  },
  ok: {
    label: 'Operativo',
    tone: 'success',
    message: 'La API y la base de datos responden correctamente.',
  },
  degraded: {
    label: 'Degradado',
    tone: 'danger',
    message: 'La API responde, pero la base de datos presenta un error.',
  },
  offline: {
    label: 'Sin conexión',
    tone: 'neutral',
    message: 'No fue posible obtener el estado del sistema.',
  },
}

export function SystemStatusCard() {
  const { phase, data, error, checkedAt, isRefreshing, refresh } = useSystemStatus()
  const status = STATUS_COPY[phase]

  return (
    <div className={styles.root} aria-busy={isRefreshing}>
      <div className={styles.top}>
        <div className={styles.summary}>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <p className={styles.message} role="status" aria-live="polite">
            {status.message}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={refresh}
          disabled={isRefreshing}
          icon={<RefreshIcon className={isRefreshing ? styles.spinning : undefined} />}
        >
          {isRefreshing ? 'Actualizando…' : 'Actualizar estado'}
        </Button>
      </div>

      <dl className={styles.grid}>
        <div className={styles.item}>
          <dt>Servicio</dt>
          <dd>{data?.service ?? '—'}</dd>
        </div>
        <div className={styles.item}>
          <dt>API</dt>
          <dd>{data ? (data.status === 'ok' ? 'Operativa' : 'Degradada') : '—'}</dd>
        </div>
        <div className={styles.item}>
          <dt>Base de datos</dt>
          <dd>{data ? (data.database === 'ok' ? 'Conectada' : 'Error') : '—'}</dd>
        </div>
        <div className={styles.item}>
          <dt>Entorno</dt>
          <dd>{data?.environment ?? '—'}</dd>
        </div>
        <div className={styles.item}>
          <dt>Versión</dt>
          <dd>{data?.version ?? '—'}</dd>
        </div>
        <div className={styles.item}>
          <dt>Última verificación</dt>
          <dd>{formatDateTime(checkedAt)}</dd>
        </div>
      </dl>

      {error ? (
        <p className={styles.error}>
          <AlertIcon aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
}
