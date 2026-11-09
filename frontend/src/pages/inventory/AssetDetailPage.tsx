import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { LinkButton } from '../../components/ui/LinkButton'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { Tabs } from '../../components/ui/Tabs'
import { ApiRequestError, assetsApi } from '../../features/assets/api'
import {
  ALIAS_STATUS_LABELS,
  ALIAS_TYPES,
  AUDIT_ACTION_LABELS,
  NOT_REGISTERED,
  TECHNICAL_FIELDS,
  VERIFICATION_LABELS,
  aliasTypeLabel,
  formatShortDate,
  formatValue,
  statusLabel,
  statusTone,
  verificationTone,
} from '../../features/assets/labels'
import type { AssetAlias, AssetDetail, AuditEvent } from '../../features/assets/types'
import { useResource } from '../../features/assets/useResource'
import { DocumentLibrary } from '../../features/documents/DocumentLibrary'
import { TestHistory } from '../../features/tests/TestHistory'
import { getErrorMessage } from '../../services/api'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { NotFoundPage } from '../NotFoundPage'
import styles from './InventoryPages.module.css'

const TABS = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'pruebas', label: 'PRUEBA_MOTOR' },
  { id: 'documentos', label: 'Documentos' },
]

function Value({
  value,
  unit,
  mono,
}: {
  value: string | number | null
  unit?: string
  mono?: boolean
}) {
  if (value === null || value === '')
    return <span className={styles.missing}>{NOT_REGISTERED}</span>
  return <span className={mono ? styles.mono : undefined}>{formatValue(value, unit)}</span>
}

const AUDIT_FIELD_LABELS: Record<string, string> = {
  name: 'nombre',
  equipment_family: 'familia',
  plant_tag: 'tag',
  manufacturer: 'fabricante',
  model: 'modelo',
  serial_number: 'serie',
  manufacturing_year: 'año',
  location: 'ubicación',
  description: 'descripción',
  notes: 'observaciones',
  status: 'estado',
  ...Object.fromEntries(TECHNICAL_FIELDS.map((field) => [field.key, field.label.toLowerCase()])),
}

function auditDetail(event: AuditEvent): string | null {
  const changes = event.changes ?? {}
  if (event.action === 'asset_updated') {
    const fields = Object.keys(changes).map((key) => AUDIT_FIELD_LABELS[key] ?? key)
    return fields.length ? `Campos modificados: ${fields.join(', ')}.` : 'Sin cambios de valor.'
  }
  if (event.action === 'asset_retired' && typeof changes.reason === 'string') {
    return `Motivo: ${changes.reason}`
  }
  if (event.action.startsWith('document_') && typeof changes.title === 'string') {
    return `${changes.title}${typeof changes.version === 'number' ? ` · versión ${changes.version}` : ''}`
  }
  if (event.action.startsWith('alias') && typeof changes.value === 'string') {
    return `Alias: ${changes.value}`
  }
  if (event.action === 'asset_seeded' && typeof changes.import_key === 'string') {
    return `Clave de importación ${changes.import_key} (${String(changes.source ?? '')}).`
  }
  return null
}

function RetireDialog({
  asset,
  open,
  onClose,
  onDone,
}: {
  asset: AssetDetail
  open: boolean
  onClose: () => void
  onDone: () => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (reason.trim().length < 3) {
      setError('Indique el motivo del retiro (mínimo 3 caracteres).')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await assetsApi.retire(asset.id, asset.row_version, reason.trim())
      setReason('')
      onDone()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Retirar motor"
      description={`«${asset.name}» quedará retirado. No se elimina: conserva su identificador, alias e historial. Esta acción no se deshace desde la interfaz.`}
    >
      <form onSubmit={submit} className={styles.stack} noValidate>
        {error ? (
          <Alert tone="error" title="No se retiró el motor">
            {error}
          </Alert>
        ) : null}
        <TextAreaField
          label="Motivo del retiro"
          required
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          autoFocus
        />
        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Retirando…' : 'Confirmar retiro'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function AliasPanel({ asset, onChanged }: { asset: AssetDetail; onChanged: () => void }) {
  const [value, setValue] = useState('')
  const [aliasType, setAliasType] = useState('historical')
  const [source, setSource] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!value.trim()) {
      setError('Escriba el alias.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await assetsApi.addAlias(asset.id, value.trim(), aliasType, source.trim() || null)
      setValue('')
      setSource('')
      onChanged()
    } catch (caught) {
      const message = getErrorMessage(caught)
      const conflict =
        caught instanceof ApiRequestError && Array.isArray(caught.details)
          ? (caught.details as { asset_name?: string }[])[0]?.asset_name
          : undefined
      setError(conflict ? `${message} Motor en conflicto: ${conflict}.` : message)
    } finally {
      setBusy(false)
    }
  }

  async function setStatus(alias: AssetAlias, status: AssetAlias['status']) {
    setError(null)
    try {
      await assetsApi.setAliasStatus(asset.id, alias.id, status)
      onChanged()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  const editable = asset.status !== 'retired'

  return (
    <Panel
      title="Alias históricos"
      description="Nombres o códigos con los que el motor aparece en informes. Se verifican por separado y no pueden repetir el identificador de otro motor activo."
      headingLevel={2}
    >
      {error ? (
        <Alert tone="error" title="Operación no realizada">
          {error}
        </Alert>
      ) : null}
      {asset.aliases.length === 0 ? (
        <p className={styles.note}>Sin alias registrados.</p>
      ) : (
        <ul className={styles.list}>
          {asset.aliases.map((alias) => (
            <li key={alias.id} className={styles.listItem}>
              <div>
                <p className={styles.itemTitle}>{alias.value}</p>
                <p className={styles.itemMeta}>
                  {aliasTypeLabel(alias.alias_type)}
                  {alias.source ? ` · Fuente: ${alias.source}` : ''}
                  {alias.verified_at ? ` · Verificado ${formatShortDate(alias.verified_at)}` : ''}
                </p>
              </div>
              <div className={styles.itemActions}>
                <StatusPill tone={alias.status === 'verified' ? 'success' : 'neutral'}>
                  {ALIAS_STATUS_LABELS[alias.status]}
                </StatusPill>
                {editable && alias.status !== 'verified' ? (
                  <Button
                    variant="secondary"
                    className={styles.small}
                    onClick={() => setStatus(alias, 'verified')}
                  >
                    Verificar
                  </Button>
                ) : null}
                {editable && alias.status === 'pending' ? (
                  <Button
                    variant="ghost"
                    className={styles.small}
                    onClick={() => setStatus(alias, 'rejected')}
                  >
                    Rechazar
                  </Button>
                ) : null}
                {editable && alias.status !== 'pending' ? (
                  <Button
                    variant="ghost"
                    className={styles.small}
                    onClick={() => setStatus(alias, 'pending')}
                  >
                    Volver a pendiente
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {editable ? (
        <form className={styles.inlineForm} onSubmit={add} noValidate>
          <TextField
            label="Nuevo alias"
            required
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={160}
          />
          <SelectField
            label="Tipo"
            required
            value={aliasType}
            onChange={(event) => setAliasType(event.target.value)}
          >
            {ALIAS_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Fuente"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            maxLength={2000}
            placeholder="Informe, placa, plano…"
          />
          <Button type="submit" variant="secondary" disabled={busy}>
            {busy ? 'Agregando…' : 'Agregar alias'}
          </Button>
        </form>
      ) : null}
    </Panel>
  )
}

export function AssetDetailPage() {
  const { assetId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [version, setVersion] = useState(0)
  const [retireOpen, setRetireOpen] = useState(false)
  const [flash, setFlash] = useState<string | null>(
    (location.state as { flash?: string } | null)?.flash ?? null,
  )
  const asset = useResource((signal) => assetsApi.get(assetId, signal), `${assetId}|${version}`)
  const audit = useResource((signal) => assetsApi.audit(assetId, signal), `${assetId}|${version}`)
  useDocumentTitle(asset.data?.name ?? 'Ficha del motor')

  const refresh = () => setVersion((value) => value + 1)
  const data = asset.data
  const requestedTab = params.get('tab')
  const tab = TABS.some((item) => item.id === requestedTab) ? (requestedTab as string) : 'resumen'

  function selectTab(id: string) {
    setParams(id === 'resumen' ? {} : { tab: id }, { replace: true })
  }

  if (asset.error && !data && asset.error.includes('no existe')) return <NotFoundPage />

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Ficha del motor"
        title={data?.name ?? 'Motor'}
        description={data?.equipment_family ?? undefined}
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Inventario', to: '/inventario' },
          ...(data
            ? [{ label: data.unit.name, to: `/unidades/${data.unit.code.toLowerCase()}` }]
            : []),
          { label: data?.name ?? 'Motor' },
        ]}
        actions={
          data ? (
            data.status === 'retired' ? (
              data.successor ? null : (
                <LinkButton to={`/inventario/${data.id}/reemplazo`}>Registrar reemplazo</LinkButton>
              )
            ) : (
              <>
                <Button variant="secondary" onClick={() => setRetireOpen(true)}>
                  Retirar motor
                </Button>
                <LinkButton to={`/inventario/${data.id}/editar`}>Editar</LinkButton>
              </>
            )
          ) : null
        }
      />

      {flash ? (
        <Alert
          tone="success"
          title={flash}
          action={
            <Button variant="ghost" onClick={() => setFlash(null)}>
              Cerrar
            </Button>
          }
        />
      ) : null}

      {asset.error ? (
        <Alert
          tone="error"
          title="No fue posible cargar el motor"
          action={
            <Button variant="secondary" onClick={refresh}>
              Reintentar
            </Button>
          }
        >
          {asset.error}
        </Alert>
      ) : null}

      {!data && asset.loading ? <p className={styles.loading}>Cargando ficha…</p> : null}

      {data ? (
        <>
          <div className={styles.chips}>
            <StatusPill tone="info">{data.unit.name}</StatusPill>
            <StatusPill tone={statusTone(data.status)}>
              Estado: {statusLabel(data.status)}
            </StatusPill>
            <StatusPill tone={verificationTone(data.verification_status)}>
              {VERIFICATION_LABELS[data.verification_status]}
            </StatusPill>
          </div>

          {data.status === 'retired' ? (
            <Alert tone="info" title={`Motor retirado el ${formatShortDate(data.retired_at)}`}>
              Motivo: {data.retirement_reason ?? NOT_REGISTERED}. El registro y su historial se
              conservan; no se transfieren a ningún sucesor.
            </Alert>
          ) : null}

          <Tabs label="Secciones de la ficha" tabs={TABS} active={tab} onChange={selectTab}>
            {tab === 'pruebas' ? <TestHistory asset={data} /> : null}
            {tab === 'documentos' ? <DocumentLibrary asset={data} onChanged={refresh} /> : null}
            {tab === 'resumen' ? (
              <div className={styles.columns}>
                <div className={styles.stack}>
                  <Panel title="Identificación">
                    <dl className={styles.details}>
                      <div className={styles.wide}>
                        <dt>ID interno (permanente)</dt>
                        <dd className={styles.mono}>{data.id}</dd>
                      </div>
                      <div>
                        <dt>Tag oficial de planta</dt>
                        <dd>
                          <Value value={data.plant_tag} mono />
                        </dd>
                      </div>
                      <div>
                        <dt>Clave temporal de importación</dt>
                        <dd>
                          <Value value={data.import_key} mono />
                          {data.import_key ? (
                            <span className={styles.itemMeta}> No es un tag oficial.</span>
                          ) : null}
                        </dd>
                      </div>
                      <div>
                        <dt>Unidad</dt>
                        <dd>{data.unit.name}</dd>
                      </div>
                      <div>
                        <dt>Familia de equipo</dt>
                        <dd>
                          <Value value={data.equipment_family} />
                        </dd>
                      </div>
                      <div>
                        <dt>Ubicación</dt>
                        <dd>
                          <Value value={data.location} />
                        </dd>
                      </div>
                      <div className={styles.wide}>
                        <dt>Descripción</dt>
                        <dd>
                          <Value value={data.description} />
                        </dd>
                      </div>
                      <div className={styles.wide}>
                        <dt>Observaciones</dt>
                        <dd>
                          <Value value={data.notes} />
                        </dd>
                      </div>
                    </dl>
                  </Panel>

                  <Panel title="Fabricante">
                    <dl className={styles.details}>
                      <div>
                        <dt>Fabricante</dt>
                        <dd>
                          <Value value={data.manufacturer} />
                        </dd>
                      </div>
                      <div>
                        <dt>Modelo</dt>
                        <dd>
                          <Value value={data.model} />
                        </dd>
                      </div>
                      <div>
                        <dt>Número de serie</dt>
                        <dd>
                          <Value value={data.serial_number} mono />
                        </dd>
                      </div>
                      <div>
                        <dt>Año de fabricación</dt>
                        <dd>
                          <Value value={data.manufacturing_year?.toString() ?? null} />
                        </dd>
                      </div>
                    </dl>
                  </Panel>

                  <Panel
                    title="Información técnica inicial"
                    description="Datos base del inventario. Los demás datos de placa, con su fuente, están en la pestaña Ficha técnica."
                  >
                    <dl className={styles.details}>
                      {TECHNICAL_FIELDS.map((field) => (
                        <div key={field.key}>
                          <dt>{field.label}</dt>
                          <dd>
                            <Value
                              value={data[field.key]}
                              unit={field.key === 'power_factor' ? undefined : field.unit}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </Panel>

                  <AliasPanel asset={data} onChanged={refresh} />
                </div>

                <div className={styles.stack}>
                  <Panel title="Ciclo de vida">
                    <dl className={styles.details}>
                      <div className={styles.wide}>
                        <dt>Registrado</dt>
                        <dd>{formatShortDate(data.created_at)}</dd>
                      </div>
                      <div className={styles.wide}>
                        <dt>Última actualización</dt>
                        <dd>{formatShortDate(data.updated_at)}</dd>
                      </div>
                      <div className={styles.wide}>
                        <dt>Reemplaza a</dt>
                        <dd>
                          {data.predecessor ? (
                            <Link to={`/inventario/${data.predecessor.id}`}>
                              {data.predecessor.name}
                            </Link>
                          ) : (
                            <span className={styles.missing}>Sin predecesor</span>
                          )}
                        </dd>
                      </div>
                      <div className={styles.wide}>
                        <dt>Reemplazado por</dt>
                        <dd>
                          {data.successor ? (
                            <Link to={`/inventario/${data.successor.id}`}>
                              {data.successor.name}
                            </Link>
                          ) : (
                            <span className={styles.missing}>Sin sucesor</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </Panel>

                  <Panel
                    title="Historial del activo"
                    description="Operaciones registradas para este motor únicamente."
                  >
                    {audit.error ? (
                      <Alert tone="error" title="Historial no disponible">
                        {audit.error}
                      </Alert>
                    ) : null}
                    {audit.data ? (
                      <ol className={styles.timeline}>
                        {audit.data.items.map((event) => (
                          <li key={event.id}>
                            <p className={styles.itemTitle}>
                              {AUDIT_ACTION_LABELS[event.action] ?? event.action}
                            </p>
                            <p className={styles.itemMeta}>
                              {formatShortDate(event.occurred_at)} · {event.actor}
                            </p>
                            {auditDetail(event) ? (
                              <p className={styles.note}>{auditDetail(event)}</p>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </Panel>
                </div>
              </div>
            ) : null}
          </Tabs>

          <RetireDialog
            asset={data}
            open={retireOpen}
            onClose={() => setRetireOpen(false)}
            onDone={() => {
              setRetireOpen(false)
              setFlash('Motor retirado. Su historial se conserva.')
              refresh()
            }}
          />
          {data.status === 'retired' && !data.successor ? (
            <Panel title="¿Se instaló otro motor en esta posición?" tone="info">
              <p className={styles.note}>
                Registre el motor nuevo como reemplazo. Recibirá su propio identificador; las
                pruebas y documentos de este motor permanecen aquí.
              </p>
              <div className={styles.panelActions}>
                <Button onClick={() => navigate(`/inventario/${data.id}/reemplazo`)}>
                  Registrar reemplazo
                </Button>
              </div>
            </Panel>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
