import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { TextField } from '../../components/ui/Field'
import { StatusPill } from '../../components/ui/StatusPill'
import { getErrorMessage } from '../../services/api'
import { documentsApi } from '../documents/api'
import { testsApi } from './api'
import { CONFIDENCE_LABELS, THERMAL_STATUS_LABELS } from './labels'
import { ReasonDialog } from './ReasonDialog'
import type { ExecutionDetail, ThermalImage, ThermalItem } from './types'
import styles from './Tests.module.css'

const IMAGE_MIME = new Set(['image/jpeg', 'image/png'])

function statusTone(status: ThermalImage['status']) {
  return status === 'radiometric_decoded'
    ? 'success'
    : status === 'common_image'
      ? 'neutral'
      : 'info'
}

function Metadata({ image }: { image: ThermalImage }) {
  const scale = image.raw_metadata.color_scale as
    { min: number; max: number; unit: string; note: string } | undefined
  const firmware = image.raw_metadata.firmware as string[] | undefined
  const rows: [string, string | null][] = [
    ['Fabricante', image.manufacturer],
    ['Modelo de cámara', image.camera_model],
    ['Identificador o serie', image.camera_serial],
    ['Captura (hora local de la cámara)', image.captured_at_local?.replace('T', ' ') ?? null],
    ['Imagen visible', image.width ? `${image.width} × ${image.height} px` : null],
    [
      'Matriz térmica detectada',
      image.thermal_width
        ? `${image.thermal_width} × ${image.thermal_height} (no decodificada)`
        : null,
    ],
    [
      'Escala de colores',
      scale ? `${scale.min} a ${scale.max} ${scale.unit} · ${scale.note}` : null,
    ],
    ['Firmware', firmware?.join(' · ') ?? null],
    ['Lector', image.decoder],
    ['Archivo original', `${image.original_filename} · v${image.version_number}`],
    ['SHA-256', `${image.sha256.slice(0, 16)}…`],
  ]
  return (
    <dl className={styles.details}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

function ImageWithPoints({
  image,
  assetId,
  editable,
  onPick,
}: {
  image: ThermalImage
  assetId: string
  editable: boolean
  onPick: (x: number, y: number) => void
}) {
  const url = documentsApi.contentUrl(image.document_id, image.version_number, 'inline')
  const active = image.points.filter((point) => point.status === 'active')

  function pick(event: MouseEvent<HTMLDivElement>) {
    if (!editable) return
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    onPick(Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y)))
  }

  function pickWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    // Con teclado se marca en el centro; luego se puede retirar y volver a marcar.
    if (editable && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onPick(0.5, 0.5)
    }
  }

  return (
    <figure className={styles.thermalFigure}>
      {/* Capa visual sobre el original: el archivo no se modifica ni se recomprime. */}
      <div
        className={styles.thermalStage}
        onClick={pick}
        onKeyDown={pickWithKeyboard}
        role={editable ? 'button' : undefined}
        tabIndex={editable ? 0 : undefined}
        aria-label={editable ? 'Clic en la imagen para marcar un punto' : undefined}
      >
        <img src={url} alt={`${image.title ?? 'Imagen'}: ${image.original_filename}`} />
        <svg
          className={styles.thermalOverlay}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {active.map((point) => (
            <circle
              key={point.id}
              cx={Number(point.x_ratio) * 100}
              cy={Number(point.y_ratio) * 100}
              r={1.6}
              className={styles.thermalMarker}
            />
          ))}
        </svg>
        {active.map((point) => (
          <span
            key={point.id}
            className={styles.thermalLabel}
            style={{
              left: `${Number(point.x_ratio) * 100}%`,
              top: `${Number(point.y_ratio) * 100}%`,
            }}
          >
            {point.label}
          </span>
        ))}
      </div>
      <figcaption className={styles.muted}>
        {image.inspected_point ? `Punto inspeccionado: ${image.inspected_point}. ` : ''}
        Los marcadores son una capa de la vista.{' '}
        <Link
          className={styles.link}
          to={`/inventario/${assetId}/documentos/${image.document_id}?version=${image.version_number}`}
        >
          Ver el original
        </Link>
      </figcaption>
    </figure>
  )
}

function DraftTable({
  image,
  editable,
  onAccept,
  onReject,
}: {
  image: ThermalImage
  editable: boolean
  onAccept: (item: ThermalItem) => void
  onReject: (item: ThermalItem) => void
}) {
  if (!image.items.length) {
    return (
      <p className={styles.muted}>
        Sin valores propuestos: el archivo no trae metadatos reconocibles.
      </p>
    )
  }
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className="visually-hidden">Borrador de extracción de {image.title}</caption>
        <thead>
          <tr>
            <th scope="col">Dato propuesto</th>
            <th scope="col">Valor</th>
            <th scope="col">Origen</th>
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          {image.items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.label}
                {item.note ? <div className={styles.muted}>{item.note}</div> : null}
              </td>
              <td className={styles.numeric}>
                <strong>{item.value}</strong> {item.unit && item.unit !== '1' ? item.unit : ''}
              </td>
              <td>
                {item.source_locator}
                <div className={styles.muted}>
                  {CONFIDENCE_LABELS[item.confidence] ?? item.confidence}
                </div>
              </td>
              <td>
                {item.status === 'pending' ? (
                  editable && item.target !== 'info' ? (
                    <span className={styles.rowActions}>
                      <Button variant="secondary" onClick={() => onAccept(item)}>
                        Aceptar
                      </Button>
                      <Button variant="ghost" onClick={() => onReject(item)}>
                        Rechazar
                      </Button>
                    </span>
                  ) : item.target === 'info' ? (
                    'Informativo'
                  ) : (
                    'Pendiente'
                  )
                ) : item.status === 'accepted' ? (
                  <>
                    Aceptado<div className={styles.muted}>{item.reviewed_by_name}</div>
                  </>
                ) : (
                  <>
                    Rechazado<div className={styles.muted}>{item.review_reason}</div>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Imágenes termográficas: metadatos, borrador revisable y puntos sobre la vista. */
export function ThermalPanel({
  execution,
  onChange,
}: {
  execution: ExecutionDetail
  onChange: (next: ExecutionDetail) => void
}) {
  const editable = execution.status === 'draft'
  const [error, setError] = useState<string | null>(null)
  const [accepting, setAccepting] = useState<ThermalItem | null>(null)
  const [rejecting, setRejecting] = useState<ThermalItem | null>(null)
  const [picking, setPicking] = useState<{ image: ThermalImage; x: number; y: number } | null>(null)
  const [label, setLabel] = useState('')
  const [voiding, setVoiding] = useState<number | null>(null)
  const analyzed = new Set(execution.thermal_images.map((image) => image.evidence_id))
  const pendingImages = execution.evidence.filter(
    (item) => item.status === 'active' && IMAGE_MIME.has(item.mime_type) && !analyzed.has(item.id),
  )
  if (
    !execution.thermal_images.length &&
    !pendingImages.length &&
    execution.test_type.category !== 'thermography'
  ) {
    return null
  }

  async function analyze(evidenceId: string) {
    setError(null)
    try {
      onChange(
        await testsApi.analyzeImage(execution.id, {
          version: execution.row_version,
          evidence_id: evidenceId,
        }),
      )
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <Panel
      title="Termografía"
      description="Las imágenes se conservan intactas. Los metadatos se leen como borrador: nada entra a la prueba sin aceptación. Una imagen no decodificada no produce temperaturas; las de la pantalla de la cámara o del informe se registran como transcritas."
    >
      {error ? (
        <Alert tone="error" title="No se completó la acción">
          {error}
        </Alert>
      ) : null}
      {execution.test_type.category === 'thermography' &&
      !execution.thermal_images.length &&
      !pendingImages.length ? (
        <p className={styles.muted}>
          Cargue un termograma en Evidencias con el tipo «Termograma»: se leerá al cargarlo.
        </p>
      ) : null}
      {pendingImages.map((item) => (
        <div key={item.id} className={styles.listItemHeader}>
          <span>{item.document_title} · sin analizar</span>
          {editable ? (
            <Button variant="secondary" onClick={() => analyze(item.id)}>
              Leer metadatos
            </Button>
          ) : null}
        </div>
      ))}
      {execution.thermal_images.map((image) => (
        <section
          key={image.id}
          className={styles.parameterBlock}
          aria-label={image.title ?? 'Imagen'}
        >
          <div className={styles.parameterHeader}>
            <h3>{image.title}</h3>
            <StatusPill tone={statusTone(image.status)}>
              {THERMAL_STATUS_LABELS[image.status]}
            </StatusPill>
          </div>
          {image.notes.map((note) => (
            <Alert key={note} tone="info" title="Lectura del archivo">
              {note}
            </Alert>
          ))}
          <div className={styles.thermalGrid}>
            <ImageWithPoints
              image={image}
              assetId={execution.asset_id}
              editable={editable}
              onPick={(x, y) => {
                setLabel(`T${image.points.filter((point) => point.status === 'active').length + 1}`)
                setPicking({ image, x, y })
              }}
            />
            <Metadata image={image} />
          </div>
          <h4 className={styles.subheading}>Borrador de extracción</h4>
          <DraftTable
            image={image}
            editable={editable}
            onAccept={setAccepting}
            onReject={setRejecting}
          />
          {image.points.length ? (
            <ul className={styles.list}>
              {image.points.map((point) => (
                <li key={point.id} className={styles.listItemHeader}>
                  <span>
                    <strong>{point.label}</strong> {point.description ?? ''}{' '}
                    {point.status === 'voided' ? (
                      <span className={styles.muted}>(retirado: {point.void_reason})</span>
                    ) : null}
                  </span>
                  {editable && point.status === 'active' ? (
                    <Button variant="ghost" onClick={() => setVoiding(point.id)}>
                      Retirar {point.label}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}

      <ReasonDialog
        open={accepting !== null}
        title="Aceptar valor propuesto"
        description={
          accepting
            ? `${accepting.label}: ${accepting.value}. Se registrará como «Extraído de metadatos» citando esta imagen.`
            : undefined
        }
        personLabel="Nombre de quien revisa"
        askReason={false}
        confirmLabel="Aceptar"
        onClose={() => setAccepting(null)}
        onConfirm={async ({ person }) => {
          if (accepting)
            onChange(await testsApi.acceptItem(accepting.id, execution.row_version, person))
        }}
      />
      <ReasonDialog
        open={rejecting !== null}
        title="Rechazar valor propuesto"
        personLabel="Nombre de quien revisa"
        confirmLabel="Rechazar"
        onClose={() => setRejecting(null)}
        onConfirm={async ({ reason, person }) => {
          if (rejecting)
            onChange(await testsApi.rejectItem(rejecting.id, execution.row_version, person, reason))
        }}
      />
      <ReasonDialog
        open={picking !== null}
        title="Marcar punto en la imagen"
        description="El punto es una capa de la vista. Registre su temperatura, si consta en el informe o en la cámara, como medición «Temperatura en punto» con el mismo nombre."
        personLabel="Descripción del punto"
        askReason={false}
        confirmLabel="Marcar punto"
        onClose={() => setPicking(null)}
        onConfirm={async ({ person }) => {
          if (!picking) return
          onChange(
            await testsApi.addPoint(picking.image.id, {
              version: execution.row_version,
              label: label.trim() || 'T1',
              x: picking.x.toFixed(6),
              y: picking.y.toFixed(6),
              description: person,
            }),
          )
        }}
      >
        <TextField
          label="Nombre del punto"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </ReasonDialog>
      <ReasonDialog
        open={voiding !== null}
        title="Retirar punto"
        askPerson={false}
        confirmLabel="Retirar"
        onClose={() => setVoiding(null)}
        onConfirm={async ({ reason }) => {
          if (voiding !== null)
            onChange(await testsApi.voidPoint(voiding, execution.row_version, reason))
        }}
      />
    </Panel>
  )
}
