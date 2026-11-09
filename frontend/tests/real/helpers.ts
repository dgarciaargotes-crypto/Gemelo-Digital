import { createHash } from 'node:crypto'

import type { APIRequestContext, Page } from '@playwright/test'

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

export async function uploadDocument(
  page: Page,
  file: { name: string; mimeType: string; buffer: Buffer },
  options: { category: string; title?: string },
): Promise<void> {
  await page.getByRole('button', { name: 'Cargar documento' }).click()
  await page.getByLabel(/Archivo original/).setInputFiles(file)
  await page.getByLabel('Categoría *').selectOption({ label: options.category })
  if (options.title) await page.getByLabel(/^Título/).fill(options.title)
  await page.getByRole('dialog').getByRole('button', { name: 'Cargar documento' }).click()
}

/** Cuenta píxeles oscuros: un lienzo vacío significa que el PDF no se dibujó. */
export function darkPixels(page: Page): Promise<number> {
  return page.getByRole('img', { name: /^Página/ }).evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let dark = 0
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] < 128) dark += 1
    }
    return dark
  })
}
