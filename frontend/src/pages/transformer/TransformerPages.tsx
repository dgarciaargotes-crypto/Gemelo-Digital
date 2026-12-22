import { Link, useParams } from 'react-router-dom'

import {
  DocumentIcon,
  TransformerIcon,
  TransformerIllustration,
} from '../../components/icons/Icons'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { LoadingState } from '../../components/ui/LoadingState'
import { PageHeader } from '../../components/ui/PageHeader'
import { useResource } from '../../features/assets/useResource'
import { documentsApi, transformerDocumentsBase } from '../../features/documents/api'
import { DocumentFolder } from '../../features/documents/folder/DocumentFolder'
import type { DocumentOwner } from '../../features/documents/folder/owner'
import { AddSampleButton } from '../../features/transformers/AddSampleWizard'
import { transformersApi } from '../../features/transformers/api'
import { fmtDay, fmtNumber } from '../../features/transformers/format'
import { ImportWorkbookButton } from '../../features/transformers/ImportWorkbookButton'
import { TransformerReportButton } from '../../features/transformers/ReportDialog'
import { TransformerHistory } from '../../features/transformers/TransformerHistory'
import styles from '../../features/transformers/Transformers.module.css'
import type { TransformerDetail, TransformerSummary } from '../../features/transformers/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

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
  const detail = useTransformer(transformerId)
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
              <TransformerReportButton detail={detail.data} samples={samples.data?.items ?? []} />
            </>
          ) : null
        }
      />
      {detail.data ? (
        <div className={styles.plateRow}>
          <Nameplate detail={detail.data} />
          <DocumentsCard transformerId={transformerId} />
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

/** Unidad entre paréntesis del rótulo de placa: «Potencia (MVA)» → «Potencia», «MVA». */
function splitUnit(label: string): { name: string; unit: string | null } {
  const match = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(label)
  // «Nº» se confunde con «No» en la letra de la aplicación.
  if (!match) return { name: label.replace(/^N[º°o]\.?\s+/i, 'Número de '), unit: null }
  // «KV» en el libro: el símbolo del kilovoltio es «kV».
  const unit = match[2].trim().replace(/^kv$/i, 'kV')
  return { name: match[1], unit: /^[A-ZÁÉÍÓÚ][a-záéíóú]+$/.test(unit) ? unit.toLowerCase() : unit }
}

/**
 * Logotipos de fabricante entregados por el usuario (assets/branding/README.md), por la
 * marca transcrita del libro. Se muestran sin modificar; otra marca va escrita.
 */
const BRAND_LOGOS: Record<string, string> = {
  MITSUBISHI: `${import.meta.env.BASE_URL}assets/branding/mitsubishi-logo-mitsubishi-icon-transparent-free-.png`,
}

function BrandMark({ brand }: { brand: string }) {
  const logo = BRAND_LOGOS[brand.trim().toUpperCase()]
  if (!logo) return <span className={styles.nameplateBrand}>{brand}</span>
  return (
    <span className={styles.nameplateLogoBox}>
      <img className={styles.nameplateLogo} src={logo} alt={brand} title={`Marca: ${brand}`} />
    </span>
  )
}

/**
 * Placa de datos del transformador, transcrita de la hoja «Inicio» del libro. Las
 * cifras con unidad se escriben con coma decimal; el número de serie, tal cual.
 */
function Nameplate({ detail }: { detail: TransformerDetail }) {
  const items = detail.nameplate.filter((item) => item.valor !== null && item.valor !== '')
  const brand = items.find((item) => item.etiqueta.toLowerCase() === 'marca')
  const rest = items.filter((item) => item !== brand)
  return (
    <section className={styles.nameplate} aria-labelledby="tx-nameplate">
      <header className={styles.nameplateHead}>
        <h2 id="tx-nameplate" className={styles.nameplateTitle}>
          Placa de datos
        </h2>
        {brand ? <BrandMark brand={String(brand.valor)} /> : null}
      </header>
      {rest.length ? (
        <dl className={styles.nameplateGrid}>
          {rest.map((item) => {
            const { name, unit } = splitUnit(item.etiqueta)
            const raw = String(item.valor)
            const n = Number(raw.replace(',', '.'))
            const value = unit && Number.isFinite(n) ? fmtNumber(n) : raw
            return (
              <div key={item.etiqueta} className={styles.nameplateItem}>
                <dt>{name}</dt>
                <dd>
                  {value}
                  {unit ? <small> {unit}</small> : null}
                </dd>
              </div>
            )
          })}
        </dl>
      ) : (
        <p className={styles.muted}>Sin datos de placa: importe la hoja de vida en Excel.</p>
      )}
      <p className={styles.nameplateNote}>Transcrita de la hoja «Inicio» del libro.</p>
    </section>
  )
}

/** Acceso a la carpeta de documentación, como en el menú de cada motor. */
function DocumentsCard({ transformerId }: { transformerId: string }) {
  const docs = useResource(
    (signal) => documentsApi.listAt(transformerDocumentsBase(transformerId), {}, signal),
    `tx-docs-${transformerId}`,
  )
  const total = docs.data?.total
  return (
    <Link className={styles.docsCard} to={`/transformadores/${transformerId}/documentacion`}>
      <DocumentIcon className={styles.docsIcon} aria-hidden="true" />
      <span className={styles.docsTitle}>Documentación</span>
      <span className={styles.docsText}>
        Planos, manuales, informes y fotos del transformador, guardados tal cual.
      </span>
      <span className={styles.docsCount}>
        {total === undefined
          ? 'Abriendo la carpeta…'
          : total === 0
            ? 'Carpeta vacía'
            : `${total} ${total === 1 ? 'archivo' : 'archivos'}`}
      </span>
      <span className={styles.docsAction} aria-hidden="true">
        Abrir la carpeta ›
      </span>
    </Link>
  )
}

function useTransformer(transformerId: string) {
  return useResource((signal) => transformersApi.get(transformerId, signal), `tx-${transformerId}`)
}

function transformerOwner(detail: TransformerDetail): DocumentOwner {
  return {
    apiBase: transformerDocumentsBase(detail.id),
    pagePath: `/transformadores/${detail.id}/documentacion`,
    name: detail.name,
    place: `Unidad ${detail.unit_code.slice(1)}`,
    noun: 'transformador',
    canUpload: true,
  }
}

/** Carpeta de documentación del transformador: la misma de los motores (FR-13). */
export function TransformerDocumentationPage() {
  const { transformerId = '' } = useParams()
  const detail = useTransformer(transformerId)
  const name = detail.data?.name ?? 'Transformador'
  useDocumentTitle(`Documentación · ${name}`)
  return (
    <div className={styles.history}>
      <PageHeader
        eyebrow="Documentación técnica"
        title={name}
        icon={<TransformerIcon />}
        description="Carpeta del transformador: arrastre aquí los archivos (o carpetas completas) y quedan guardados tal cual. Doble clic para abrir; puede tener varios archivos abiertos en pestañas."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Transformadores auxiliares', to: '/transformadores' },
          { label: name, to: `/transformadores/${transformerId}` },
          { label: 'Documentación' },
        ]}
      />
      {detail.error ? (
        <Alert tone="error" title="No fue posible cargar el transformador">
          {detail.error}
        </Alert>
      ) : null}
      {detail.loading && !detail.data ? <LoadingState label="Cargando la carpeta…" /> : null}
      {detail.data ? <DocumentFolder owner={transformerOwner(detail.data)} /> : null}
    </div>
  )
}
