import { useState, type ReactNode } from 'react'

import { CRITERIA_MATCH, levelName, normalize, readableRange } from './bookLevel'
import styles from './Transformers.module.css'
import type { CriteriaItem, TransformerDetail } from './types'

export type CriteriaKind = 'aceite' | 'gases'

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

const matches = (item: CriteriaItem, key?: string) =>
  Boolean(key && CRITERIA_MATCH[key]?.test(normalize(item.parametro)))

/**
 * Tabla de criterios de un grupo, tal como los transcribe la hoja «Inicio».
 * Con `only`, solo la fila del dato elegido (`highlight`).
 */
function CriteriaTable({
  items,
  highlight,
  only = false,
}: {
  items: CriteriaItem[]
  highlight?: string
  only?: boolean
}) {
  const levels = items[0]?.niveles.map((n) => levelName(n.nombre)) ?? []
  const pattern = highlight ? CRITERIA_MATCH[highlight] : undefined
  const shown = only ? items.filter((item) => matches(item, highlight)) : items
  // Las filas sin ningún rango no ocupan la tabla: se nombran debajo.
  const rows = shown.filter((item) => item.niveles.some((n) => n.rango))
  const empty = shown.filter((item) => !item.niveles.some((n) => n.rango))
  if (only && !rows.length) {
    return (
      <p className={styles.criteriaNote}>
        {empty.length
          ? `El libro no declara rangos para ${shortName(empty[0].parametro).toLowerCase()}.`
          : 'El libro no trae criterio para este dato.'}
      </p>
    )
  }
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
  collapsed = false,
  onToggle,
}: {
  detail: TransformerDetail
  kinds: CriteriaKind[]
  /** Dato elegido: por omisión solo se muestra su fila (pedido del usuario del 2026-12-22). */
  highlight?: string
  /** Ventana recogida: solo el título y «Mostrar». */
  collapsed?: boolean
  /**
   * Botón «Ocultar»/«Mostrar» en la cabecera. Pedido del usuario del 2026-12-26: es el mismo
   * botón en el mismo lugar; al ocultar se queda el título de la ventana.
   */
  onToggle?: () => void
}) {
  const [complete, setComplete] = useState(false)
  const only = Boolean(highlight) && !complete
  const tables = kinds
    .map((kind) => detail.criteria.filter((c) => kindOf(c) === kind))
    .filter((items) => items.length)
    // Solo el dato elegido: la tabla de su grupo (la otra no aporta nada).
    .filter((items) => !only || items.some((item) => matches(item, highlight)))
  return (
    <section className={styles.criteriaPanel} aria-label="Criterios de aceptación">
      <header className={styles.criteriaHead}>
        <h3 className={styles.criteriaTitle}>Criterios de aceptación</h3>
        {onToggle ? (
          <button
            type="button"
            className={styles.smallButton}
            aria-expanded={!collapsed}
            onClick={onToggle}
          >
            {collapsed ? 'Mostrar' : 'Ocultar'}
          </button>
        ) : null}
      </header>
      {collapsed ? null : (
        <CriteriaBody
          detail={detail}
          tables={tables}
          highlight={highlight}
          only={only}
          complete={complete}
          onComplete={() => setComplete((value) => !value)}
        />
      )}
    </section>
  )
}

function CriteriaBody({
  detail,
  tables,
  highlight,
  only,
  complete,
  onComplete,
}: {
  detail: TransformerDetail
  tables: TransformerDetail['criteria'][]
  highlight?: string
  only: boolean
  complete: boolean
  onComplete: () => void
}) {
  return (
    <>
      {tables.length ? (
        tables.map((items) => (
          <CriteriaTable key={items[0].grupo} items={items} highlight={highlight} only={only} />
        ))
      ) : detail.criteria.length && only ? (
        <p className={styles.criteriaNote}>El libro no trae criterio para este dato.</p>
      ) : (
        <p className={styles.muted}>
          Sin criterios: importe la hoja de vida en Excel (hoja «Inicio»).
        </p>
      )}
      {highlight ? (
        <button
          type="button"
          className={styles.criteriaMore}
          aria-pressed={complete}
          onClick={onComplete}
        >
          {complete ? 'Ver solo el dato elegido' : 'Ver la tabla completa'}
        </button>
      ) : null}
      <p className={styles.muted}>
        Transcritos de la hoja «Inicio» del libro, sin norma ni edición citadas. Con ellos se
        colorea el nivel de los últimos datos; no son un diagnóstico.
      </p>
    </>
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
