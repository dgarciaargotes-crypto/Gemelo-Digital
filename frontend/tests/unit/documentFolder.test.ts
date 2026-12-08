import { describe, expect, it } from 'vitest'

import { kindOf, sortDocuments } from '../../src/features/documents/folder/fileKinds'
import type { DocumentItem } from '../../src/features/documents/types'

function doc(id: string, filename: string, mime: string, size: number, uploadedAt: string): DocumentItem {
  const extension = `.${filename.split('.').pop()}`
  const version = {
    id: `v-${id}`,
    version_number: 1,
    original_filename: filename,
    mime_type: mime,
    extension,
    size_bytes: size,
    sha256: id.padEnd(64, '0'),
    uploaded_by: 'local',
    uploaded_at: uploadedAt,
    notes: null,
  }
  return {
    id,
    asset_id: 'm-1',
    category: 'other',
    title: filename,
    document_date: null,
    status: 'active',
    created_by: 'local',
    created_at: uploadedAt,
    updated_at: uploadedAt,
    current_version: version,
    versions: [version],
  }
}

const items = [
  doc('a', 'Plano 10.pdf', 'application/pdf', 300, '2026-11-02T10:00:00Z'),
  doc('b', 'plano 2.pdf', 'application/pdf', 100, '2026-11-03T10:00:00Z'),
  doc('c', 'Foto.jpg', 'image/jpeg', 200, '2026-11-01T10:00:00Z'),
  doc(
    'd',
    'Histórico.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    50,
    '2026-11-04T10:00:00Z',
  ),
]

describe('carpeta de documentación', () => {
  it('reconoce el tipo de cada archivo', () => {
    expect(items.map(kindOf)).toEqual(['pdf', 'pdf', 'image', 'excel'])
  })

  it('ordena por nombre como el explorador (números naturales, sin distinguir mayúsculas)', () => {
    expect(sortDocuments(items, 'name', true).map((item) => item.id)).toEqual(['c', 'd', 'b', 'a'])
  })

  it('ordena por fecha de carga y por tamaño', () => {
    expect(sortDocuments(items, 'date', false).map((item) => item.id)).toEqual(['d', 'b', 'a', 'c'])
    expect(sortDocuments(items, 'size', true).map((item) => item.id)).toEqual(['d', 'b', 'c', 'a'])
  })
})
