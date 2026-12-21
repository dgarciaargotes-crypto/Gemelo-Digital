import { Link, useParams } from 'react-router-dom'

import { TransformerIcon, TransformerIllustration } from '../../components/icons/Icons'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { LoadingState } from '../../components/ui/LoadingState'
import { PageHeader } from '../../components/ui/PageHeader'
import { useResource } from '../../features/assets/useResource'
import { AddSampleButton } from '../../features/transformers/AddSampleWizard'
import { transformersApi } from '../../features/transformers/api'
import { fmtDay, fmtNumber } from '../../features/transformers/format'
import { ImportWorkbookButton } from '../../features/transformers/ImportWorkbookButton'
import { TransformerHistory } from '../../features/transformers/TransformerHistory'
import styles from '../../features/transformers/Transformers.module.css'
import type { TransformerSummary } from '../../features/transformers/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const PLATE_KEYS = ['nº serie', 'potencia', 'voltaje primario', 'voltaje secundario', 'conexión']

/** Valor de placa cuyo rótulo empieza por `prefix` («Potencia», «Voltaje primario»…). */
function plateValue(transformer: TransformerSummary, prefix: string): string | null {
  const item = transformer.nameplate.find((p) =>
    p.etiqueta.toLowerCase().startsWith(prefix.toLowerCase()),
  )
  if (!item?.valor) return null
  const n = Number(String(item.valor).replace(',', '.'))
  return Number.isFinite(n) ? fmtNumber(n) : String(item.valor)
}

/**
 * Recuadro grande de un transformador, como las unidades en Inicio: dibujo,
 * unidad en grande, datos de placa y del historial, y «Ver hoja de vida».
 */
export function TransformerTile({ transformer }: { transformer: TransformerSummary }) {
  const brand = plateValue(transformer, 'Marca')
  const power = plateValue(transformer, 'Potencia')
  const hv = plateValue(transformer, 'Voltaje primario')
  const lv = plateValue(transformer, 'Voltaje secundario')
  const plate = [brand, power ? `${power} MVA` : null, hv && lv ? `${hv} / ${lv} kV` : null].filter(
    Boolean,
  )
  return (
    <Link className={styles.tile} to={`/transformadores/${transformer.id}`}>
      <TransformerIllustration className={styles.tileArt} />
      <span className={styles.tileCode}>{transformer.unit_code}</span>
      <span className="visually-hidden"> · </span>
      <span className={styles.tileName}>{transformer.name}</span>
      {plate.length ? <span className={styles.tilePlate}>{plate.join(' · ')}</span> : null}
      {transformer.sample_count ? (
        <ul className={styles.tileChips}>
          <li>{transformer.sample_count} muestras</li>
          <li>
            {transformer.first_date?.slice(0, 4)} – {transformer.last_date?.slice(0, 4)}
          </li>
          <li>Última: {fmtDay(transformer.last_date ?? '')}</li>
        </ul>
      ) : (
        <span className={styles.tilePlate}>Sin historial cargado</span>
      )}
      <span className={styles.tileAction} aria-hidden="true">
        Ver hoja de vida ›
      </span>
    </Link>
  )
}

export function TransformersPage() {
  useDocumentTitle('Transformadores auxiliares')
  const list = useResource((signal) => transformersApi.list(signal), 'transformers')
  return (
    <div className={styles.history}>
      <PageHeader
        eyebrow="Equipos de la central"
        title="Transformadores auxiliares"
        description="Elija el transformador para ver la hoja de vida de su aceite."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Transformadores auxiliares' }]}
      />
      {list.error ? (
        <Alert
          tone="error"
          title="No fue posible cargar los transformadores"
          action={
            <Button variant="secondary" onClick={list.reload}>
              Reintentar
            </Button>
          }
        >
          {list.error}
        </Alert>
      ) : null}
      {list.loading && !list.data ? <LoadingState label="Cargando transformadores…" /> : null}
      {list.data ? (
        <ul className={styles.grid3} aria-label="Transformadores auxiliares">
          {list.data.items.map((item) => (
            <li key={item.id}>
              <TransformerTile transformer={item} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export function TransformerPage() {
  const { transformerId = '' } = useParams()
  const detail = useResource(
    (signal) => transformersApi.get(transformerId, signal),
    `tx-${transformerId}`,
  )
  const samples = useResource(
    (signal) => transformersApi.samples(transformerId, signal),
    `tx-samples-${transformerId}`,
  )
  const name = detail.data?.name ?? 'Transformador'
  useDocumentTitle(name)

  const reload = () => {
    detail.reload()
    samples.reload()
  }

  const plate = (detail.data?.nameplate ?? []).filter((item) =>
    PLATE_KEYS.some((key) => item.etiqueta.toLowerCase().startsWith(key)),
  )

  return (
    <div className={styles.history}>
      <PageHeader
        eyebrow={
          detail.data
            ? `Unidad ${detail.data.unit_code.slice(1)} · transformador auxiliar`
            : undefined
        }
        title={name}
        icon={<TransformerIcon />}
        description="Hoja de vida del aceite. Siga los pasos: elija los años, lo que quiere consultar y el dato."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Transformadores auxiliares', to: '/transformadores' },
          { label: name },
        ]}
        actions={
          detail.data ? (
            <>
              <AddSampleButton detail={detail.data} onSaved={reload} />
              <ImportWorkbookButton transformerId={transformerId} name={name} onImported={reload} />
            </>
          ) : null
        }
      />
      {plate.length ? (
        <div className={styles.plateStrip} aria-label="Datos de placa">
          {plate.map((item) => (
            <span key={item.etiqueta} className={styles.plateChip}>
              {item.etiqueta}: <strong>{item.valor}</strong>
            </span>
          ))}
        </div>
      ) : null}
      {detail.error || samples.error ? (
        <Alert
          tone="error"
          title="No fue posible cargar la hoja de vida"
          action={
            <Button variant="secondary" onClick={reload}>
              Reintentar
            </Button>
          }
        >
          {detail.error ?? samples.error}
        </Alert>
      ) : null}
      {(detail.loading && !detail.data) || (samples.loading && !samples.data) ? (
        <LoadingState label="Cargando la hoja de vida…" />
      ) : null}
      {detail.data && samples.data ? (
        samples.data.items.length ? (
          <TransformerHistory
            detail={detail.data}
            samples={samples.data.items}
            onChanged={reload}
          />
        ) : (
          <EmptyState
            title="Sin historial cargado"
            description="Importe la hoja de vida en Excel (.xlsx) o añada una prueba digitando sus datos."
            badge="Sin registros"
          />
        )
      ) : null}
    </div>
  )
}
