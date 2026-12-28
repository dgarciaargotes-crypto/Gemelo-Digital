import type { DocumentItem } from '../types'

export type FileKind = 'pdf' | 'image' | 'word' | 'excel' | 'csv' | 'other'

export const KIND_LABELS: Record<FileKind, string> = {
  pdf: 'Documento PDF',
  image: 'Imagen',
  word: 'Documento de Word',
  excel: 'Hoja de cálculo de Excel',
  csv: 'Archivo CSV',
  other: 'Archivo',
}

/** Color de la insignia de cada tipo, como los iconos del explorador de Windows. */
export const KIND_COLORS: Record<FileKind, string> = {
  pdf: '#d62828',
  image: '#0050b6',
  word: '#185abd',
  excel: '#107c41',
  csv: '#00a54e',
  other: '#7f7f7f',
}

export function kindOf(document: DocumentItem): FileKind {
  const version = document.current_version
  const extension = version.extension.replace('.', '').toLowerCase()
  if (version.mime_type === 'application/pdf' || extension === 'pdf') return 'pdf'
  if (version.mime_type.startsWith('image/')) return 'image'
  if (extension === 'docx') return 'word'
  if (extension === 'xlsx') return 'excel'
  if (extension === 'csv') return 'csv'
  return 'other'
}

export function extensionOf(document: DocumentItem): string {
  return document.current_version.extension.replace('.', '').toUpperCase()
}

/**
 * Nombre visible en la carpeta: el que el usuario le dio (título) con la
 * extensión del archivo vigente, igual que `display_name` del backend.
 */
export function fileName(document: DocumentItem): string {
  const extension = `.${document.current_version.extension.replace('.', '')}`.toLowerCase()
  const title = document.title || document.current_version.original_filename
  return extension !== '.' && !title.toLowerCase().endsWith(extension)
    ? `${title}${extension}`
    : title
}

/** Nombre sin la extensión, para editarlo como en el explorador de Windows. */
export function splitName(document: DocumentItem): { stem: string; extension: string } {
  const name = fileName(document)
  const extension = `.${document.current_version.extension.replace('.', '')}`
  if (extension !== '.' && name.toLowerCase().endsWith(extension.toLowerCase())) {
    return { stem: name.slice(0, -extension.length), extension: name.slice(-extension.length) }
  }
  return { stem: name, extension: '' }
}

/** Caracteres que Windows no admite en un nombre de archivo. */
export const INVALID_NAME = /[\\/:*?"<>|]/

export type SortKey = 'name' | 'date' | 'size' | 'type'

export const SORT_LABELS: Record<SortKey, string> = {
  name: 'Nombre',
  date: 'Fecha de carga',
  size: 'Tamaño',
  type: 'Tipo',
}

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

export function sortDocuments(
  items: DocumentItem[],
  key: SortKey,
  ascending: boolean,
): DocumentItem[] {
  const sign = ascending ? 1 : -1
  return [...items].sort((a, b) => {
    let result = 0
    if (key === 'date') {
      result = a.current_version.uploaded_at.localeCompare(b.current_version.uploaded_at)
    } else if (key === 'size') {
      result = a.current_version.size_bytes - b.current_version.size_bytes
    } else if (key === 'type') {
      result = collator.compare(KIND_LABELS[kindOf(a)], KIND_LABELS[kindOf(b)])
    }
    if (result === 0) result = collator.compare(fileName(a), fileName(b))
    return result * sign
  })
}

/**
 * Archivos de un arrastre. Si se suelta una carpeta de Windows, se recorre
 * completa y se suben todos los archivos que contiene (también subcarpetas).
 */
export async function filesFromDrop(transfer: DataTransfer): Promise<File[]> {
  const entries = Array.from(transfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry))
  if (!entries.length) return Array.from(transfer.files)
  const files: File[] = []
  for (const entry of entries) await walk(entry, files)
  return files
}

async function walk(entry: FileSystemEntry, files: File[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File | null>((resolve) =>
      (entry as FileSystemFileEntry).file(resolve, () => resolve(null)),
    )
    if (file) files.push(file)
    return
  }
  if (!entry.isDirectory) return
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  // readEntries entrega los hijos por lotes: se llama hasta que no quede ninguno.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve) =>
      reader.readEntries(resolve, () => resolve([])),
    )
    if (!batch.length) break
    for (const child of batch) await walk(child, files)
  }
}

/** SHA-256 en hexadecimal, para no volver a subir un archivo idéntico. */
export async function sha256Hex(file: File): Promise<string | null> {
  // Los archivos muy grandes no se leen en memoria: el backend también rechaza duplicados.
  if (file.size > 256 * 1024 * 1024) return null
  try {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}
