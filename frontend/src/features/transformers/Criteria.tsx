import type { ReactNode } from 'react'

import styles from './Transformers.module.css'
import type { CriteriaItem, TransformerDetail } from './types'

export type CriteriaKind = 'aceite' | 'gases'

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/**
 * Fila de criterios de cada dato, por el nombre que usa la hoja «Inicio» del libro
 * («Contenído de hidrógeno», «Factor de potencia a 100ºC»…). Con límite de palabra
 * para no confundir «metano» con «etano».
 */
const MATCH: Record<string, RegExp> = {
  rigidez: /rigidez/,
  agua: /contenido de agua/,
  neutralizacion: /neutralizacion/,
  gravedad: /gravedad/,
  tension_interfacial: /tension/,
  agua_papel: /papel/,
  indice_calidad: /calidad/,
  fp100: /100/,
  fp25: /\b25/,
  h2: /hidrogeno/,
  co: /monoxido/,
  ch4: /\bmetano/,
  c2h4: /etileno/,
  c2h6: /\betano/,
  c2h2: /acetileno/,
}

const kindOf = (item: CriteriaItem): CriteriaKind =>
  normalize(item.grupo).includes('cromatograf') ? 'gases' : 'aceite'

/**
 * Nombre corto de la fila: sin el «Contenido de» que repite la hoja en cada gas
 * («Contenído de hidrógeno» → «Hidrógeno»). El nombre del libro queda en el `title`.
 */
function shortName(parametro: string): string {
  // «100ºC»: el ordinal º del libro se escribe como grado.
  const rest = parametro.replace(/^conten[ií]do de\s+/i, '').replace(/\s*[º°]\s*C\b/, '\u00a0°C')
  return rest.charAt(0).toUpperCase() + rest.slice(1)
}

const OPS: Record<string, string> = { '>=': '≥', '<=': '≤', '<': '<', '>': '>' }

/**
 * Lectura sencilla del rango transcrito, sin cambiar sus cifras: «>=30» → «≥ 30»,
 * «[ 25 , 30 )» → «≥ 25» «y < 30», «101 - 700» → «101–700». La coma es el
 * separador decimal en todos los casos (el libro mezcla «0.05» y «0,10»).
 * Devuelve trozos que no se parten; la tabla puede saltar de renglón entre ellos.
 */
function readableRange(rango: string): string[] {
  const text = rango.trim().replace(/(\d)\.(\d)/g, '$1,$2')
  // Intervalo: «[ 25 , 30 )». Los extremos se separan con « , » (con espacios),
  // para no confundirlos con la coma decimal de «0,05».
  const interval = /^([[(])\s*(.+?)\s+,\s+(.+?)\s*([\])])$/.exec(text)
  if (interval) {
    const [, open, low, high, close] = interval
    return [`${open === '[' ? '≥' : '>'} ${low}`, `y ${close === ']' ? '≤' : '<'} ${high}`]
  }
  const op = /^(>=|<=|<|>)\s*(.+)$/.exec(text)
  if (op) return [`${OPS[op[1]]} ${op[2]}`]
  const span = /^(.+?)\s*-\s*(.+)$/.exec(text)
  if (span) return [`${span[1]}–${span[2]}`]
  return [text]
}

/** Tabla de criterios de un grupo, tal como los transcribe la hoja «Inicio». */
function CriteriaTable({ items, highlight }: { items: CriteriaItem[]; highlight?: string }) {
  const levels = items[0]?.niveles.map((n) => n.nombre) ?? []
  const pattern = highlight ? MATCH[highlight] : undefined
  // Las filas sin ningún rango no ocupan la tabla: se nombran debajo.
  const rows = items.filter((item) => item.niveles.some((n) => n.rango))
  const empty = items.filter((item) => !item.niveles.some((n) => n.rango))
  return (
    <div className={styles.criteriaGroup}>
      <div className={styles.tableWrap}>
        <table className={`${styles.table} ${styles.criteriaTable}`}>
          <caption className={styles.criteriaCaption}>{items[0]?.grupo}</caption>
          <thead>
            <tr>
              <th scope="col">Dato</th>
              {levels.map((level) => (
                <th key={level} scope="col">
                  {level}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => {
              const current = Boolean(pattern?.test(normalize(item.parametro)))
              return (
                <tr
                  key={item.parametro}
                  className={current ? styles.criteriaCurrent : undefined}
                  aria-current={current ? 'true' : undefined}
                >
                  <th scope="row" title={item.parametro}>
                    {shortName(item.parametro)}
                  </th>
                  {item.niveles.map((n) => (
                    <td
                      key={n.nombre}
                      title={n.rango ? `En el libro: ${n.rango}` : 'Sin rango en el libro'}
                      className={n.rango ? undefined : styles.criteriaEmpty}
                    >
                      {n.rango
                        ? readableRange(n.rango).map((part, i) => (
                            <span key={i} className={styles.criteriaPart}>
                              {i ? ' ' : ''}
                              {part}
                            </span>
                          ))
                        : '—'}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {empty.length ? (
        <p className={styles.criteriaNote}>
          Sin rangos en el libro: {empty.map((item) => shortName(item.parametro)).join(', ')}.
        </p>
      ) : null}
    </div>
  )
}

/**
 * Criterios de aceptación del libro, a la vista junto a la consulta (opcional).
 * Se muestran como referencia: la aplicación no los usa para calificar (regla 48).
 */
export function CriteriaPanel({
  detail,
  kinds,
  highlight,
  onHide,
}: {
  detail: TransformerDetail
  kinds: CriteriaKind[]
  /** Dato elegido: su fila se resalta. */
  highlight?: string
  /** Botón «Ocultar» en la cabecera de la ventana. */
  onHide?: () => void
}) {
  const tables = kinds
    .map((kind) => detail.criteria.filter((c) => kindOf(c) === kind))
    .filter((items) => items.length)
  return (
    <section className={styles.criteriaPanel} aria-label="Criterios de aceptación">
      <header className={styles.criteriaHead}>
        <h3 className={styles.criteriaTitle}>Criterios de aceptación</h3>
        {onHide ? (
          <button type="button" className={styles.smallButton} onClick={onHide}>
            Ocultar
          </button>
        ) : null}
      </header>
      {tables.length ? (
        tables.map((items) => (
          <CriteriaTable key={items[0].grupo} items={items} highlight={highlight} />
        ))
      ) : (
        <p className={styles.muted}>
          Sin criterios: importe la hoja de vida en Excel (hoja «Inicio»).
        </p>
      )}
      <p className={styles.muted}>
        Transcritos de la hoja «Inicio» del libro. No citan norma ni edición: son una referencia y
        la aplicación no los usa para calificar las muestras.
      </p>
    </section>
  )
}

/**
 * Consulta con la ventana de criterios flotando a su lado: se queda fija en la
 * pantalla al bajar por la página. En pantallas angostas va encima.
 */
export function CriteriaLayout({
  panel,
  children,
}: {
  /** Ventana de criterios, o `null` si está oculta. */
  panel: ReactNode
  children: ReactNode
}) {
  if (!panel) return <>{children}</>
  return (
    <div className={styles.criteriaLayout}>
      <div className={styles.criteriaMain}>{children}</div>
      <aside className={styles.criteriaFloat}>{panel}</aside>
    </div>
  )
}

export { CriteriaTable }
