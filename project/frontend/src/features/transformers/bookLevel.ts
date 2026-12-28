import type { CriteriaItem } from './types'

/**
 * Nivel del criterio del libro (hoja «Inicio») en que cae un valor. Decisión del
 * usuario del 2026-12-22, que modifica la regla 48: los últimos datos y el informe
 * en PowerPoint señalan el nivel con color —verde el primero («Aceptable»,
 * «Satisfactorio»), rojo el último («Inaceptable», «Desc. excesiva») y naranja los
 * intermedios—, siempre con el nombre del nivel escrito. Es la misma regla que
 * `backend/app/reports/transformer.py`. No es un diagnóstico: si el valor no cae en
 * ningún rango (el libro deja huecos: «<100» y «101 - 700») o cae en dos, se dice así
 * y no se elige nivel (regla 46).
 */

export type LevelTone = 'verde' | 'naranja' | 'rojo'

export interface BookLevel {
  /** «Aceptable (≥ 30)», o por qué no hay nivel. */
  text: string
  /** Nombre del nivel del libro, si cae en uno. */
  name: string | null
  tone: LevelTone | null
}

export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/**
 * Fila de criterios de cada dato, por el nombre que usa la hoja «Inicio» del libro
 * («Contenído de hidrógeno», «Factor de potencia a 100ºC»…). Con límite de palabra
 * para no confundir «metano» con «etano».
 */
export const CRITERIA_MATCH: Record<string, RegExp> = {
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

export function criterionFor(key: string, criteria: CriteriaItem[]): CriteriaItem | null {
  const pattern = CRITERIA_MATCH[key]
  if (!pattern) return null
  return criteria.find((item) => pattern.test(normalize(item.parametro))) ?? null
}

interface Range {
  low: number | null
  lowClosed: boolean
  high: number | null
  highClosed: boolean
}

const toNumber = (text: string) => {
  const value = Number(text.trim().replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

/**
 * Rango tal como lo escribe el libro: «>=30», «[ 25 , 30 )», «101 - 700», «<0,84».
 * La coma y el punto son separador decimal; los extremos de un intervalo se separan
 * con « , » (con espacios). Un texto que no se entiende devuelve `null`.
 */
/**
 * Nombre del nivel para leer: el libro abrevia dos niveles de los gases («Alta desc.»,
 * «Desc. excesiva»); se escriben completos a pedido del usuario (2026-12-22). El texto
 * del libro se conserva tal cual en los datos. Igual que `level_name` del backend.
 */
const LEVEL_NAMES: Record<string, string> = {
  'alta desc.': 'Alta descomposición',
  'desc. excesiva': 'Descomposición excesiva',
}

export const levelName = (name: string) => LEVEL_NAMES[normalize(name).trim()] ?? name

export function parseRange(text: string | null): Range | null {
  if (!text) return null
  const raw = text.trim()
  const interval = /^([[(])\s*(.+?)\s+,\s+(.+?)\s*([\])])$/.exec(raw)
  if (interval) {
    const low = toNumber(interval[2])
    const high = toNumber(interval[3])
    if (low === null || high === null) return null
    return { low, lowClosed: interval[1] === '[', high, highClosed: interval[4] === ']' }
  }
  const op = /^(>=|<=|<|>)\s*(.+)$/.exec(raw)
  if (op) {
    const value = toNumber(op[2])
    if (value === null) return null
    return op[1].startsWith('>')
      ? { low: value, lowClosed: op[1] === '>=', high: null, highClosed: false }
      : { low: null, lowClosed: false, high: value, highClosed: op[1] === '<=' }
  }
  const span = /^(.+?)\s+-\s+(.+)$/.exec(raw)
  if (span) {
    const low = toNumber(span[1])
    const high = toNumber(span[2])
    if (low === null || high === null) return null
    return { low, lowClosed: true, high, highClosed: true }
  }
  return null
}

function contains(range: Range, value: number): boolean {
  if (range.low !== null && (value < range.low || (value === range.low && !range.lowClosed)))
    return false
  return !(
    range.high !== null &&
    (value > range.high || (value === range.high && !range.highClosed))
  )
}

const OPS: Record<string, string> = { '>=': '≥', '<=': '≤', '<': '<', '>': '>' }

/**
 * Lectura sencilla del rango, sin cambiar sus cifras: «>=30» → «≥ 30»,
 * «[ 25 , 30 )» → «≥ 25» «y < 30», «101 - 700» → «101–700». Devuelve trozos que no
 * se parten; una tabla puede saltar de renglón entre ellos.
 */
export function readableRange(rango: string): string[] {
  const text = rango.trim().replace(/(\d)\.(\d)/g, '$1,$2')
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

const none = (text: string): BookLevel => ({ text, name: null, tone: null })

/** Nivel del libro de un valor numérico. */
export function bookLevel(criterion: CriteriaItem | null, value: number): BookLevel {
  if (!criterion) return none('Sin criterio en el libro')
  const every = criterion.niveles
  const levels = every.filter((n) => n.rango)
  if (!levels.length) return none('El libro no declara rango')
  const hits: number[] = []
  for (const level of levels) {
    const range = parseRange(level.rango)
    if (!range) return none(`No se entiende el rango del libro «${level.rango}»`)
    if (contains(range, value)) hits.push(every.indexOf(level))
  }
  if (!hits.length) return none('No cae en ningún rango del libro')
  if (hits.length > 1) {
    return none(
      `Cae en dos rangos del libro (${hits.map((i) => levelName(every[i].nombre)).join(' y ')})`,
    )
  }
  const index = hits[0]
  const worst = Math.max(...levels.map((level) => every.indexOf(level)))
  const level = every[index]
  return {
    text: `${levelName(level.nombre)} (${readableRange(level.rango ?? '').join(' ')})`,
    name: levelName(level.nombre),
    tone: index === 0 ? 'verde' : index === worst ? 'rojo' : 'naranja',
  }
}

/**
 * Nivel de un resultado informado como cota («<1», «<0,02»): solo si toda la cota
 * cae en un mismo nivel (de 0 al límite, o del límite hacia arriba). Si no, no se elige.
 */
export function boundLevel(criterion: CriteriaItem | null, bound: string): BookLevel | null {
  const match = /^\s*(<=|<|>=|>)\s*(.+)$/.exec(bound)
  const limit = match ? toNumber(match[2]) : null
  if (!match || limit === null) return null
  // «<25» no incluye el 25: se mira un pelo por debajo (y «>» un pelo por encima).
  const nudge = match[1].length === 1 ? Math.max(Math.abs(limit) * 1e-9, 1e-12) : 0
  const ends = match[1].startsWith('<')
    ? [0, limit - nudge]
    : [limit + nudge, Math.max(limit * 1000, limit + 1e6)]
  const [a, b] = ends.map((v) => bookLevel(criterion, v))
  if (!a.tone || a.text !== b.text) return none('Cota: el libro no permite ubicarla en un nivel')
  return a
}
