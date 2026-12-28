import { createHash } from 'node:crypto'

import { expect, type APIRequestContext, type Page } from '@playwright/test'

const API = 'http://127.0.0.1:8766/api/v1'

export function sha256(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex')
}

/** PDF sintético mínimo y válido, con texto extraíble en cada página. */
export function syntheticPdf(pages: string[]): Buffer {
  const objects: string[] = []
  const kids = pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ')
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  pages.forEach((text, index) => {
    const pageId = 4 + index * 2
    const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageId + 1} 0 R ` +
      '/Resources << /Font << /F1 3 0 R >> >> >>'
    objects[pageId + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })

  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = body.length
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xref = body.length
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id += 1) {
    body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

/**
 * Informe consolidado sintético de U1 con un solo motor asignable.
 * Reproduce la estructura mínima que lee el extractor determinista: portada
 * con «INF-OGE … U1» y página «8.1. RESULTADOS MOTOR …» con placa y fecha.
 */
export function syntheticElectricalReport(date = '6/10/2026'): Buffer {
  const pages: { text: string; x: number; y: number; size: number }[][] = [
    [{ text: 'INF-OGE 18063 MOT U1-TGUAJIRA U1.', x: 24, y: 30, size: 8 }],
    [
      { text: '8.1. RESULTADOS MOTOR PULVERIZADOR DE CARBON A - U1', x: 24, y: 30, size: 8 },
      { text: 'FABRICANTE:', x: 24, y: 122, size: 6 },
      { text: 'MITSUBISHI', x: 95, y: 122, size: 6 },
      { text: 'FECHA DE PRUEBAS OFF-LINE', x: 235, y: 48, size: 6 },
      { text: date, x: 356, y: 48, size: 6 },
    ],
  ]
  const objects: string[] = []
  const kids = pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ')
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  pages.forEach((lines, index) => {
    const pageId = 4 + index * 2
    const stream = lines
      .map(({ text, x, y, size }) => `BT /F1 ${size} Tf ${x} ${792 - y} Td (${text}) Tj ET`)
      .join('\n')
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageId + 1} 0 R ` +
      '/Resources << /Font << /F1 3 0 R >> >> >>'
    objects[pageId + 1] =
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`
  })

  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = body.length
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xref = body.length
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id += 1) {
    body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

let sequence = 0

export async function createMotor(request: APIRequestContext, name: string): Promise<string> {
  sequence += 1
  const response = await request.post(`${API}/assets`, {
    data: { unit_code: 'U2', name: `${name} ${Date.now()}-${sequence}` },
  })
  const body = (await response.json()) as { id: string }
  return body.id
}

export async function retireMotor(request: APIRequestContext, id: string): Promise<void> {
  await request.post(`${API}/assets/${id}/retire`, {
    data: { version: 1, reason: 'Motivo sintético de prueba' },
  })
}

/** Sube un archivo a la carpeta del motor, sin formularios (rediseño 2026-11-16). */
export async function uploadDocument(
  page: Page,
  file: { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
  await page.getByTestId('document-folder').locator('input[type=file]').setInputFiles(file)
  await expect(page.getByText(/archivos subidos/)).toBeVisible({ timeout: 30_000 })
}

/** Abre un archivo de la carpeta con doble clic, como en el explorador de Windows. */
export async function openInFolder(page: Page, name: string): Promise<void> {
  await page.getByRole('option', { name, exact: true }).dblclick()
}

/** Cuenta píxeles oscuros: un lienzo vacío significa que el PDF no se dibujó. */
export function darkPixels(page: Page): Promise<number> {
  return page.getByRole('img', { name: /^Página 1 / }).evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let dark = 0
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] < 128) dark += 1
    }
    return dark
  })
}

/**
 * JPEG SINTÉTICO con la estructura de bloques observada en una HIKMICRO
 * (HDRI, HMID, HIPT y marca final). Modelo y serie son de DEMOSTRACIÓN.
 */
export function syntheticRadiometricJpeg(): Buffer {
  const segment = (marker: number, payload: Buffer) => {
    const head = Buffer.alloc(4)
    head[0] = 0xff
    head[1] = marker
    head.writeUInt16BE(payload.length + 2, 2)
    return Buffer.concat([head, payload])
  }
  const sof = segment(0xc0, Buffer.from([8, 0, 48, 0, 64, 1, 1, 0x11, 0]))
  const sos = segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0]))
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    sof,
    sos,
    Buffer.from([0x12, 0x34, 0xff, 0xd9]),
  ])
  const hdri = Buffer.alloc(4 + 16 + 24 + 96)
  hdri.write('HDRI', 0, 'latin1')
  hdri.writeUInt32LE(8, 12)
  hdri.writeUInt32LE(6, 16)
  const model = 'DEMO-SINTETICO-01'
  const hmid = Buffer.from(
    `HMID|${'\0'.repeat(23)}${model}${'\0'.repeat(30)}${model}DEMO123\0`,
    'latin1',
  )
  const hipt = Buffer.alloc(164)
  hipt.write('HIPT', 0, 'latin1')
  hipt.writeFloatLE(0.95, 40)
  hipt.writeFloatLE(120, 128)
  hipt.writeFloatLE(20, 132)
  return Buffer.concat([
    jpeg,
    hdri,
    hmid,
    hipt,
    Buffer.from(' V9.9.9build 260101 RADIOMETRICIMAGE', 'latin1'),
  ])
}
