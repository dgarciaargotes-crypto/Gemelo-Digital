/**
 * Extracción con IA externa (EXPERIMENTAL, pedido del usuario del 2026-12-27).
 *
 * La aplicación no llama a ninguna IA: genera un .txt con instrucciones para que el usuario lo
 * lleve, con los informes del laboratorio, a ChatGPT, Claude o Gemini, y después lee el .md que
 * esa IA devuelva. Lo leído es un BORRADOR (AGENTS 8): se revisa y se marca antes de guardar.
 * El formato es cerrado («EXTRACCION-TRAFOS v1») y solo admite las claves del catálogo.
 */
import type { Sample, TransformerDetail, TransformerParameter } from './types'

export const FORMAT_ID = 'EXTRACCION-TRAFOS v1'

const GROUP_TITLE: Record<string, string> = {
  fisicoquimico: 'Análisis dieléctrico y fisicoquímico',
  gases: 'Gases disueltos en el aceite (cromatografía, DGA)',
  furanos: 'Furanos (solo si el laboratorio los midió)',
}

/**
 * Nombres con los que suele aparecer cada dato en los informes. Solo equivalencias seguras; lo
 * que no es equivalente (p. ej. factor de disipación frente a factor de potencia) se advierte.
 */
const SYNONYMS: Record<string, string> = {
  rigidez: 'tensión de ruptura dieléctrica; dielectric breakdown voltage',
  agua: 'humedad; contenido de humedad; water content (Karl Fischer)',
  neutralizacion: 'acidez; número ácido; índice de acidez; acid number',
  gravedad: 'densidad relativa; specific gravity',
  tension_interfacial: 'interfacial tension; IFT',
  agua_papel: 'humedad en el papel; agua en la celulosa',
  fp100: 'power factor at 100 °C',
  fp25: 'power factor at 25 °C',
  h2: 'H2; hydrogen',
  co: 'CO; carbon monoxide',
  ch4: 'CH4; methane',
  c2h4: 'C2H4; ethylene',
  c2h6: 'C2H6; ethane',
  c2h2: 'C2H2; acetylene',
  furan_2fal: '2FAL; 2-furaldehyde; furfural',
  furan_5hmf: '5HMF; 5-hydroxymethyl-2-furaldehyde',
  furan_2fol: '2FOL; furfuryl alcohol',
  furan_2acf: '2ACF; 2-acetylfuran',
  furan_5mef: '5MEF; 5-methyl-2-furaldehyde',
}

/** Conversiones exactas que se permiten a la IA (unidad del informe → unidad de la aplicación). */
const EXACT_FACTORS: Record<string, string> = {
  tension_interfacial: 'dyn/cm = mN/m (mismo número)',
  agua: 'mg/kg = ppm (mismo número)',
  h2: 'µL/L = ppm (mismo número)',
  co: 'µL/L = ppm (mismo número)',
  ch4: 'µL/L = ppm (mismo número)',
  c2h4: 'µL/L = ppm (mismo número)',
  c2h6: 'µL/L = ppm (mismo número)',
  c2h2: 'µL/L = ppm (mismo número)',
  furan_2fal: 'µg/kg = ppb (mismo número); mg/kg × 1000 = ppb',
  furan_5hmf: 'µg/kg = ppb (mismo número); mg/kg × 1000 = ppb',
  furan_2fol: 'µg/kg = ppb (mismo número); mg/kg × 1000 = ppb',
  furan_2acf: 'µg/kg = ppb (mismo número); mg/kg × 1000 = ppb',
  furan_5mef: 'µg/kg = ppb (mismo número); mg/kg × 1000 = ppb',
}

const WARNINGS: Record<string, string> = {
  rigidez:
    'Anote en «observacion» el método y la separación de electrodos (p. ej. ASTM D1816, 2 mm).',
  fp100:
    'Si el informe da factor de disipación (tan δ) y no factor de potencia, NO lo convierta: deje «valor» vacío y póngalo en «valor_original»/«unidad_original» con una observación.',
  fp25: 'Igual que fp100: el factor de disipación (tan δ) no se convierte.',
}

export function inputParameters(detail: TransformerDetail): TransformerParameter[] {
  return detail.parameters.filter((p) => p.input)
}

function unitText(p: TransformerParameter): string {
  return p.unit ?? '(sin unidad: deje «unidad» vacía)'
}

/** Texto del .txt de instrucciones para un transformador. */
export function buildPrompt(detail: TransformerDetail, generatedOn: string): string {
  const params = inputParameters(detail)
  const unit = detail.unit_code ? `Unidad ${detail.unit_code.slice(1)}` : ''
  const groups = [...new Set(params.map((p) => p.group))]
  const catalog = groups
    .map((group) => {
      const lines = params
        .filter((p) => p.group === group)
        .map((p) => {
          const extra = [
            SYNONYMS[p.key] ? `   También aparece como: ${SYNONYMS[p.key]}.` : '',
            EXACT_FACTORS[p.key] ? `   Conversión exacta permitida: ${EXACT_FACTORS[p.key]}.` : '',
            WARNINGS[p.key] ? `   Atención: ${WARNINGS[p.key]}` : '',
          ].filter(Boolean)
          return [`- ${p.key} · ${p.label} · unidad: ${unitText(p)}`, ...extra].join('\n')
        })
      return `${GROUP_TITLE[group] ?? group}\n${lines.join('\n')}`
    })
    .join('\n\n')
  const order = params.map((p) => p.key).join(', ')

  return `INSTRUCCIONES PARA EXTRAER DATOS DE INFORMES DE ACEITE DE TRANSFORMADORES
Gemelo Digital · Central Termoguajira · formato ${FORMAT_ID}
Transformador: ${detail.name}${unit ? ` (${unit})` : ''}
Generado el ${generatedOn}

======================================================================
1. SU TAREA
======================================================================
Junto con este archivo recibirá uno o varios informes de laboratorio (PDF, imagen,
Word o Excel) del aceite aislante de un transformador: análisis dieléctrico y
fisicoquímico, cromatografía de gases disueltos (DGA) y, a veces, furanos.

Extraiga SOLO los datos de la sección 3, tal como aparecen en los informes, y
entréguelos como un archivo .md con el formato EXACTO de la sección 4. El usuario
subirá ese .md a la aplicación, que lo revisa antes de guardar.

======================================================================
2. REGLAS OBLIGATORIAS
======================================================================
1. Transcriba. No calcule, no estime, no complete, no redondee y no invente. Si un
   dato no aparece o no se lee con certeza, no lo incluya.
2. No emita diagnóstico, condición, interpretación ni recomendaciones.
3. Una «muestra» es una fecha de toma de muestra de un mismo transformador. Si un
   informe trae varias fechas o varios equipos, cree una muestra por cada fecha y
   equipo, y escriba en «equipo» cómo identifica el informe al transformador
   (nombre, TAG o número de serie).
4. Fecha: la de TOMA de la muestra (no la de emisión ni la de análisis), en formato
   AAAA-MM-DD. Si el informe no trae fecha de toma, use la que tenga y explíquelo en
   «observaciones» de la muestra.
5. Números con punto decimal y sin separador de miles: 1234.5 (no 1.234,5).
6. Valores bajo el límite de detección («< 1», «ND», «no detectado»): deje «valor»
   vacío y copie en «texto» lo que dice el informe (por ejemplo «< 1» o «ND»).
7. Unidades: use la unidad de la sección 3. Si el informe usa otra, conviértala SOLO
   con las conversiones exactas que allí se indican y copie en «valor_original» y
   «unidad_original» lo que dice el informe. Si no hay conversión exacta, deje
   «valor» vacío, copie el dato en «valor_original»/«unidad_original» y explíquelo
   en «observacion».
8. Escriba en «pagina» la página del informe donde leyó cada dato.
9. No incluya relaciones de Rogers ni de Dornenburg, total de furanos, DP del papel
   ni otros gases (O2, N2, CO2, TDCG): la aplicación calcula lo que necesita.
10. Use SOLO las claves de la sección 3, escritas exactamente igual.

======================================================================
3. DATOS QUE SE EXTRAEN (clave · nombre · unidad)
======================================================================
${catalog}

======================================================================
4. FORMATO DEL ARCHIVO .md (copie la estructura exactamente)
======================================================================
# ${FORMAT_ID}
- transformador: ${detail.name}
- generado_por: <nombre de la IA que hizo la extracción>
- informes: <nombre del archivo 1>; <nombre del archivo 2>

## Muestra 1
- fecha: AAAA-MM-DD
- equipo: <cómo identifica el informe al transformador>
- laboratorio: <nombre del laboratorio>
- informe: <número o referencia del informe>
- archivo: <nombre del archivo del informe>
- observaciones: <opcional>

| clave | valor | texto | unidad | valor_original | unidad_original | pagina | observacion |
|---|---|---|---|---|---|---|---|
| rigidez | 58.2 |  | kV |  |  | 2 | ASTM D1816, 2 mm |
| h2 |  | < 5 | ppm |  |  | 3 |  |

## Muestra 2
(misma estructura)

## Datos no extraídos
- <dato que vio en los informes y no incluyó, y por qué>

Notas del formato:
- Una fila por dato medido; omita los datos que el informe no trae.
- Orden sugerido de las filas: ${order}.
- El nombre del archivo debe terminar en .md (por ejemplo «extraccion-${slug(detail.name)}.md»).

======================================================================
5. SI NO PUEDE CREAR EL ARCHIVO .md
======================================================================
a) Si puede escribir texto pero no crear archivos: entregue el contenido completo
   del .md dentro de un único bloque de código (\`\`\`markdown … \`\`\`) y dígale al
   usuario: «Copie el bloque y péguelo en la aplicación (opción "Pegar el texto"),
   o guárdelo en un archivo con extensión .md y súbalo».
b) Si no puede leer los informes (PDF escaneado, imagen ilegible, archivo muy grande)
   o no puede generar el formato: dígalo claramente y recomiende usar otra
   inteligencia artificial que lea PDF e imágenes y cree archivos, por ejemplo
   ChatGPT, Claude o Gemini.
c) Si no logra entregar el .md de ninguna forma, entregue los datos en una tabla
   ordenada por muestra para digitarlos a mano, y escriba expresamente:
   «ESTOS DATOS DEBEN DIGITARSE MANUALMENTE EN LA APLICACIÓN (botón "Añadir prueba"
   del transformador)». Ordénelos como los pide la aplicación: primero fecha,
   laboratorio e informe; después ${order}. Incluya la unidad y la página de cada
   dato.

======================================================================
6. ANTES DE ENTREGAR, VERIFIQUE
======================================================================
- Cada muestra tiene fecha AAAA-MM-DD y su tabla con el encabezado exacto.
- Solo se usan claves de la sección 3; ningún dato fue calculado ni inventado.
- Cada valor tiene unidad y página; los «< X» y «ND» van en «texto».
- Los números usan punto decimal.
`
}

function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function promptFileName(detail: TransformerDetail): string {
  return `instrucciones-ia-${slug(detail.name)}.txt`
}

// ---------------------------------------------------------------- lectura del .md

export type RowStatus = 'ok' | 'unit' | 'invalid' | 'unknown' | 'computed' | 'empty'

export interface ExtractedRow {
  key: string
  label: string
  value: number | null
  text: string
  unit: string
  expectedUnit: string | null
  original: string
  page: string
  note: string
  status: RowStatus
  problem: string | null
}

export interface ExtractedSample {
  index: number
  title: string
  date: string
  equipment: string
  laboratory: string
  report: string
  file: string
  observations: string
  rows: ExtractedRow[]
  problems: string[]
  duplicate: boolean
}

export interface ExtractionResult {
  formatOk: boolean
  transformer: string
  generatedBy: string
  samples: ExtractedSample[]
  problems: string[]
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function cells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return inner.split('|').map((c) => c.trim())
}

/** Número del .md: punto decimal; se tolera coma decimal sola. Nunca se adivina un millar. */
export function parseNumber(raw: string): number | null | 'invalid' {
  const text = raw.trim().replace(/\s/g, '')
  if (!text || text === '-' || text === '—') return null
  if (text.includes('.') && text.includes(',')) return 'invalid'
  const value = Number(text.replace(',', '.'))
  return Number.isFinite(value) ? value : 'invalid'
}

function sameUnit(found: string, expected: string | null): boolean {
  const clean = (u: string) => normalize(u).replace(/[\s.]/g, '').replace('μ', 'µ')
  if (!expected) return !found.trim() || ['-', '—', 'adimensional'].includes(found.trim())
  return clean(found) === clean(expected)
}

/** Fecha AAAA-MM-DD válida y no futura. */
function validDate(date: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'La fecha no está en formato AAAA-MM-DD.'
  const [y, m, d] = date.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d)
    return 'La fecha no existe.'
  if (date > today) return 'La fecha es futura.'
  return null
}

const META_KEYS: Record<string, keyof ExtractedSample> = {
  fecha: 'date',
  equipo: 'equipment',
  laboratorio: 'laboratory',
  informe: 'report',
  archivo: 'file',
  observaciones: 'observations',
}

const COLUMN_ALIASES: Record<string, string> = {
  clave: 'clave',
  valor: 'valor',
  texto: 'texto',
  unidad: 'unidad',
  valor_original: 'valor_original',
  'valor original': 'valor_original',
  unidad_original: 'unidad_original',
  'unidad original': 'unidad_original',
  pagina: 'pagina',
  pag: 'pagina',
  'pag.': 'pagina',
  observacion: 'observacion',
  observaciones: 'observacion',
}

/** Lee el .md de la IA. No guarda nada: devuelve un borrador con los problemas encontrados. */
export function parseExtraction(
  markdown: string,
  detail: TransformerDetail,
  existing: Sample[],
  today: string,
): ExtractionResult {
  const params = new Map(detail.parameters.map((p) => [p.key, p]))
  const existingDates = new Set(existing.map((s) => s.sample_date.slice(0, 10)))
  // Si la IA lo entregó dentro de un bloque de código, se quitan las cercas.
  const lines = markdown.replace(/\r/g, '').split('\n')
  const result: ExtractionResult = {
    formatOk: lines.some((l) => normalize(l).includes(normalize(FORMAT_ID))),
    transformer: '',
    generatedBy: '',
    samples: [],
    problems: [],
  }
  let sample: ExtractedSample | null = null
  let header: string[] | null = null
  let inSamples = true

  const finish = () => {
    if (!sample) return
    const s: ExtractedSample = sample
    if (!s.date) s.problems.push('Falta la fecha de la muestra.')
    else {
      const bad = validDate(s.date, today)
      if (bad) s.problems.push(bad)
      if (existingDates.has(s.date)) s.duplicate = true
    }
    if (!s.rows.some((r) => r.status === 'ok'))
      s.problems.push('La muestra no tiene ningún valor que se pueda guardar.')
    result.samples.push(s)
    sample = null
  }

  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('```')) continue
    const heading = /^##\s+(.*)$/.exec(line)
    if (heading) {
      finish()
      header = null
      inSamples = /^muestra\b/.test(normalize(heading[1]))
      if (inSamples) {
        sample = {
          index: result.samples.length + 1,
          title: heading[1].trim(),
          date: '',
          equipment: '',
          laboratory: '',
          report: '',
          file: '',
          observations: '',
          rows: [],
          problems: [],
          duplicate: false,
        }
      }
      continue
    }
    const meta = /^[-*]\s*([^:]+):\s*(.*)$/.exec(line)
    if (meta && !line.startsWith('|')) {
      const key = normalize(meta[1])
      const value = meta[2].trim().replace(/^<.*>$/, '')
      if (sample && META_KEYS[key]) {
        ;(sample as unknown as Record<string, string>)[META_KEYS[key]] = value
      } else if (!sample && key === 'transformador') result.transformer = value
      else if (!sample && key === 'generado_por') result.generatedBy = value
      continue
    }
    if (!line.startsWith('|') || !sample || !inSamples) continue
    const row = cells(line)
    if (row.every((c) => /^:?-{2,}:?$/.test(c) || !c)) continue
    if (!header) {
      header = row.map((c) => COLUMN_ALIASES[normalize(c)] ?? normalize(c))
      if (!header.includes('clave') || !header.includes('valor')) {
        sample.problems.push('La tabla no tiene las columnas «clave» y «valor».')
        header = null
      }
      continue
    }
    const get = (name: string) => {
      const i = header!.indexOf(name)
      return i >= 0 ? (row[i] ?? '').trim() : ''
    }
    const key = get('clave').replace(/`/g, '')
    const param = params.get(key)
    const parsed = parseNumber(get('valor'))
    const text = get('texto')
    const unit = get('unidad')
    const originalValue = get('valor_original')
    const originalUnit = get('unidad_original')
    const extracted: ExtractedRow = {
      key,
      label: param?.label ?? key,
      value: typeof parsed === 'number' ? parsed : null,
      text,
      unit,
      expectedUnit: param?.unit ?? null,
      original: [originalValue, originalUnit].filter(Boolean).join(' '),
      page: get('pagina'),
      note: get('observacion'),
      status: 'ok',
      problem: null,
    }
    if (!param) {
      extracted.status = 'unknown'
      extracted.problem = 'Clave que no está en el catálogo: no se guarda.'
    } else if (!param.input) {
      extracted.status = 'computed'
      extracted.problem = 'La aplicación calcula este dato: no se guarda.'
    } else if (parsed === 'invalid') {
      extracted.status = 'invalid'
      extracted.problem = 'El valor no es un número válido (use punto decimal, sin miles).'
    } else if (parsed !== null && parsed < 0) {
      extracted.status = 'invalid'
      extracted.problem = 'El valor no puede ser negativo.'
    } else if (parsed === null && !text) {
      extracted.status = 'empty'
      extracted.problem = 'Sin valor: no se guarda.'
    } else if (parsed !== null && !sameUnit(unit, param.unit)) {
      extracted.status = 'unit'
      extracted.problem = `Unidad «${unit || 'vacía'}»; la aplicación usa «${param.unit ?? 'sin unidad'}». No se guarda.`
    }
    if (extracted.status === 'ok' && sample.rows.some((r) => r.key === key && r.status === 'ok')) {
      extracted.status = 'invalid'
      extracted.problem = 'Dato repetido en la misma muestra: se guarda solo el primero.'
    }
    sample.rows.push(extracted)
  }
  finish()
  if (!result.formatOk)
    result.problems.push(
      `El archivo no trae el encabezado «# ${FORMAT_ID}». Puede que la IA no haya seguido las instrucciones: revise con cuidado.`,
    )
  if (!result.samples.length)
    result.problems.push(
      'No se encontró ninguna muestra («## Muestra 1» con su tabla). Pida a la IA que siga el formato de la sección 4.',
    )
  return result
}

/** Una muestra se puede guardar si tiene fecha válida y al menos un valor correcto. */
export function canSave(sample: ExtractedSample): boolean {
  return (
    sample.rows.some((r) => r.status === 'ok') &&
    !sample.problems.some((p) => p.startsWith('Falta la fecha') || p.startsWith('La fecha'))
  )
}

/** Nota de cada valor guardado: página, observación y dato original del informe. */
export function rowNote(row: ExtractedRow): string | undefined {
  const parts = [
    row.page ? `pág. ${row.page}` : '',
    row.original ? `en el informe: ${row.original}` : '',
    row.note,
  ].filter(Boolean)
  return parts.length ? `Extraído con IA externa · ${parts.join(' · ')}`.slice(0, 2000) : undefined
}

export function sampleComment(sample: ExtractedSample, fileName: string, generatedBy: string) {
  const parts = [
    `Datos extraídos con IA externa${generatedBy ? ` (${generatedBy})` : ''} desde «${fileName}» y revisados en la aplicación antes de guardar (modo automático con IA).`,
    sample.equipment ? `Equipo en el informe: ${sample.equipment}.` : '',
    sample.file ? `Archivo del informe: ${sample.file}.` : '',
    sample.observations ? `Observaciones: ${sample.observations}` : '',
  ].filter(Boolean)
  return parts.join(' ').slice(0, 4000)
}
