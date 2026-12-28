import { describe, expect, it } from 'vitest'

import {
  buildPrompt,
  canSave,
  FORMAT_ID,
  parseExtraction,
  parseNumber,
  rowNote,
} from '../../src/features/transformers/aiExtraction'
import type { Sample, TransformerDetail } from '../../src/features/transformers/types'

// Datos sintéticos de DEMOSTRACIÓN (no son de planta).
const param = (key: string, unit: string | null, group = 'gases', input = true) => ({
  key,
  label: key,
  unit,
  group: group as TransformerDetail['parameters'][number]['group'],
  tab: key,
  kind: 'number' as const,
  input,
  ratio: null,
})

const DETAIL: TransformerDetail = {
  id: 'tx-demo',
  code: 'TX-DEMO',
  name: 'Transformador DEMO',
  unit_code: 'U1',
  nameplate: [],
  sample_count: 0,
  first_date: null,
  last_date: null,
  criteria: [],
  active_import: null,
  parameters: [
    param('rigidez', 'kV', 'fisicoquimico'),
    param('indice_calidad', null, 'fisicoquimico'),
    param('h2', 'ppm'),
    param('ch4', 'ppm'),
    param('furan_2fal', 'ppb', 'furanos'),
    param('rogers_ch4_h2', null, 'rogers', false),
  ],
}

const EXISTING = [{ sample_date: '2024-05-10' }] as Sample[]

const MD = `\`\`\`markdown
# ${FORMAT_ID}
- transformador: Transformador DEMO
- generado_por: IA de prueba

## Muestra 1
- fecha: 2025-03-14
- equipo: TX-DEMO
- laboratorio: Laboratorio DEMO
- informe: INF-001
- archivo: informe.pdf

| clave | valor | texto | unidad | valor_original | unidad_original | pagina | observacion |
|---|---|---|---|---|---|---|---|
| rigidez | 58.2 |  | kV |  |  | 2 | ASTM D1816 |
| h2 |  | < 5 | ppm |  |  | 3 |  |
| ch4 | 1.234,5 |  | ppm |  |  | 3 |  |
| furan_2fal | 0.31 |  | mg/kg |  |  | 4 |  |
| rogers_ch4_h2 | 0.5 |  |  |  |  | 3 |  |
| co2 | 900 |  | ppm |  |  | 3 |  |
| indice_calidad | 1500 |  |  |  |  | 2 |  |

## Muestra 2
- fecha: 2024-05-10

| clave | valor | unidad |
|---|---|---|
| rigidez | 60 | kV |

## Muestra 3
- fecha: 14/03/2025

| clave | valor | unidad |
|---|---|---|
| rigidez | 61 | kV |

## Datos no extraídos
- | rigidez | 99 | kV |
\`\`\``

describe('extracción con IA externa: instrucciones', () => {
  it('el .txt trae el transformador, solo las claves digitables y el plan B', () => {
    const text = buildPrompt(DETAIL, '27 dic 2026')
    expect(text).toContain('Transformador: Transformador DEMO (Unidad 1)')
    expect(text).toContain(`# ${FORMAT_ID}`)
    expect(text).toContain('- rigidez · rigidez · unidad: kV')
    expect(text).toContain('- furan_2fal · furan_2fal · unidad: ppb')
    expect(text).not.toContain('- rogers_ch4_h2')
    expect(text).toContain('ChatGPT, Claude o Gemini')
    expect(text).toContain('ESTOS DATOS DEBEN DIGITARSE MANUALMENTE EN LA APLICACIÓN')
  })
})

describe('extracción con IA externa: lectura del .md', () => {
  const result = parseExtraction(MD, DETAIL, EXISTING, '2026-12-27')

  it('reconoce el formato, las muestras y sus datos generales', () => {
    expect(result.formatOk).toBe(true)
    expect(result.generatedBy).toBe('IA de prueba')
    expect(result.samples).toHaveLength(3)
    const [first] = result.samples
    expect(first.date).toBe('2025-03-14')
    expect(first.laboratory).toBe('Laboratorio DEMO')
    expect(first.report).toBe('INF-001')
  })

  it('solo deja guardar los valores correctos, con su unidad y sin calcular nada', () => {
    const rows = Object.fromEntries(result.samples[0].rows.map((r) => [r.key, r]))
    expect(rows.rigidez).toMatchObject({ status: 'ok', value: 58.2 })
    expect(rows.h2).toMatchObject({ status: 'ok', value: null, text: '< 5' })
    expect(rows.ch4.status).toBe('invalid')
    expect(rows.furan_2fal.status).toBe('unit')
    expect(rows.rogers_ch4_h2.status).toBe('computed')
    expect(rows.co2.status).toBe('unknown')
    expect(rows.indice_calidad).toMatchObject({ status: 'ok', value: 1500 })
    expect(rowNote(rows.rigidez)).toBe('Extraído con IA externa · pág. 2 · ASTM D1816')
  })

  it('avisa fechas repetidas o mal escritas y no lee secciones que no son muestras', () => {
    expect(result.samples[1].duplicate).toBe(true)
    expect(canSave(result.samples[1])).toBe(true)
    expect(result.samples[2].problems).toContain('La fecha no está en formato AAAA-MM-DD.')
    expect(canSave(result.samples[2])).toBe(false)
    expect(result.samples.flatMap((s) => s.rows).filter((r) => r.value === 99)).toHaveLength(0)
  })

  it('sin el formato pedido, lo dice', () => {
    const bad = parseExtraction('Hola, aquí están los datos.', DETAIL, [], '2026-12-27')
    expect(bad.formatOk).toBe(false)
    expect(bad.samples).toHaveLength(0)
    expect(bad.problems).toHaveLength(2)
  })

  it('lee números con punto o coma decimal, nunca con miles ambiguos', () => {
    expect(parseNumber('12.5')).toBe(12.5)
    expect(parseNumber('12,5')).toBe(12.5)
    expect(parseNumber('1.234,5')).toBe('invalid')
    expect(parseNumber('')).toBeNull()
  })
})
