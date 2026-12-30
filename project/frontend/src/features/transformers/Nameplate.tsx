import { fmtNumber } from './format'
import styles from './Transformers.module.css'
import type { TransformerDetail } from './types'

type PlateItem = TransformerDetail['nameplate'][number]

/** Rótulo sin tildes ni signos raros, para reconocer cada dato de la placa. */
const plain = (label: string) =>
  label
    .normalize('NFD')
    .replace(/[^a-zA-Z ]/g, '')
    .toLowerCase()
    .trim()

/** Unidad entre paréntesis del rótulo de placa: «Potencia (MVA)» → «Potencia», «MVA». */
function splitUnit(label: string): { name: string; unit: string | null } {
  const match = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(label)
  // «Nº» se confunde con «No» en la letra de la aplicación.
  if (!match) return { name: label.replace(/^N[º°o\W]?\.?\s+/i, 'Número de '), unit: null }
  // «KV» en el libro: el símbolo del kilovoltio es «kV».
  const unit = match[2].trim().replace(/^kv$/i, 'kV')
  return { name: match[1], unit: /^[A-ZÁÉÍÓÚ][a-záéíóú]+$/.test(unit) ? unit.toLowerCase() : unit }
}

/** Nombre más claro para las abreviaturas del libro; el resto, tal cual. */
function displayName(label: string): string {
  const { name } = splitUnit(label)
  if (/^tipo de ref/.test(plain(label))) return 'Refrigeración'
  return name
}

/** Valor con coma decimal cuando el rótulo trae unidad; el número de serie, tal cual. */
function formatValue(item: PlateItem): { value: string; unit: string | null } {
  const { unit } = splitUnit(item.etiqueta)
  const raw = String(item.valor)
  const n = Number(raw.replace(',', '.'))
  return { value: unit && Number.isFinite(n) ? fmtNumber(n) : raw, unit }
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
  return (
    <span className={styles.npBrand}>
      {logo ? (
        <img className={styles.npLogo} src={logo} alt={brand} title={`Marca: ${brand}`} />
      ) : null}
      <span className={styles.npBrandName}>{brand}</span>
    </span>
  )
}

/** Un dato de la placa: rótulo arriba y cifra grande debajo. */
function Datum({ item, className }: { item: PlateItem; className?: string }) {
  const { value, unit } = formatValue(item)
  return (
    <div className={className}>
      <dt>{displayName(item.etiqueta)}</dt>
      <dd>
        {value}
        {unit ? <small> {unit}</small> : null}
      </dd>
    </div>
  )
}

const WINDING: Record<string, string> = { d: 'delta', y: 'estrella', z: 'zigzag' }

/**
 * Símbolo de dos devanados (dos círculos), con el dibujo de la conexión que dice la
 * placa: la primera letra es el lado de alta y la segunda el de baja («Dy1»: delta en
 * alta, estrella en baja). Si la conexión no se reconoce, solo los círculos.
 */
function WindingSymbol({ connection }: { connection: string | null }) {
  const match = connection ? /^\s*([DYZ])N?\s*([dyz])/i.exec(connection) : null
  const hv = match?.[1].toLowerCase()
  const lv = match?.[2].toLowerCase()
  const label = match
    ? `Transformador de dos devanados: ${WINDING[hv!]} en alta, ${WINDING[lv!]} en baja`
    : 'Transformador de dos devanados'
  const shape = (kind: string | undefined, cx: number) => {
    if (kind === 'd')
      return <path d={`M${cx} 31 L${cx + 8.5} 46 L${cx - 8.5} 46 Z`} className={styles.npWire} />
    if (kind === 'y')
      return (
        <path
          d={`M${cx} 40 V29 M${cx} 40 L${cx - 9} 45.5 M${cx} 40 L${cx + 9} 45.5`}
          className={styles.npWire}
        />
      )
    if (kind === 'z')
      return (
        <path d={`M${cx - 7} 32 H${cx + 7} L${cx - 7} 48 H${cx + 7}`} className={styles.npWire} />
      )
    return null
  }
  return (
    <svg className={styles.npSymbol} viewBox="0 0 120 80" role="img" aria-label={label}>
      <path d="M0 40 H24 M96 40 H120" className={styles.npLead} />
      <circle cx="46" cy="40" r="22" className={styles.npCoil} />
      <circle cx="74" cy="40" r="22" className={styles.npCoil} />
      {shape(hv, 40)}
      {shape(lv, 80)}
    </svg>
  )
}

/**
 * Placa de datos del transformador, transcrita de la hoja «Inicio» del libro, dibujada
 * como una placa metálica: marca y serie arriba, potencia y tensiones en grande con el
 * símbolo de los devanados, y los demás datos en una franja. Sin pie de fuente ni notas
 * del libro (pedido del usuario del 2026-12-30).
 */
export function Nameplate({ detail }: { detail: TransformerDetail }) {
  const items = detail.nameplate.filter((item) => item.valor !== null && item.valor !== '')
  const used = new Set<PlateItem>()
  const take = (test: RegExp) => {
    const found = items.find((item) => !used.has(item) && test.test(plain(item.etiqueta)))
    if (found) used.add(found)
    return found
  }
  const brand = take(/^marca/)
  const serial = take(/serie/)
  const power = take(/^potencia/)
  const hv = take(/(voltaje|tension) primari/)
  const lv = take(/(voltaje|tension) secundari/)
  const connection = take(/^conexi|grupo de conexi/)
  const rest = items.filter((item) => !used.has(item))
  const hero = power || hv || lv

  return (
    <section className={styles.nameplate} aria-labelledby="tx-nameplate">
      <header className={styles.npHead}>
        <div className={styles.npHeadText}>
          <h2 id="tx-nameplate" className={styles.npTitle}>
            Placa de datos
          </h2>
          {serial ? (
            <dl className={styles.npSerial}>
              <Datum item={serial} />
            </dl>
          ) : null}
        </div>
        {brand ? <BrandMark brand={String(brand.valor)} /> : null}
      </header>

      {items.length === 0 ? (
        <p className={styles.npEmpty}>Sin datos de placa: importe la hoja de vida en Excel.</p>
      ) : null}

      {hero ? (
        <dl className={styles.npHero}>
          {power ? <Datum item={power} className={styles.npPower} /> : null}
          {hv || lv ? (
            <div className={styles.npVoltages}>
              {hv ? <Datum item={hv} className={styles.npVoltage} /> : <span />}
              <WindingSymbol connection={connection ? String(connection.valor) : null} />
              {lv ? <Datum item={lv} className={styles.npVoltage} /> : <span />}
            </div>
          ) : null}
        </dl>
      ) : null}

      {connection || rest.length ? (
        <dl className={styles.npSpecs}>
          {connection ? <Datum item={connection} className={styles.npSpec} /> : null}
          {rest.map((item) => (
            <Datum key={item.etiqueta} item={item} className={styles.npSpec} />
          ))}
        </dl>
      ) : null}
    </section>
  )
}
