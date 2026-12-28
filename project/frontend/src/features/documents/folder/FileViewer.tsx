import { Suspense, lazy } from 'react'

import { documentsApi } from '../api'
import { ImageViewer } from '../ImageViewer'
import type { DocumentItem } from '../types'
import { fileName, kindOf } from './fileKinds'
import styles from './Folder.module.css'

// Los visores pesados solo se descargan cuando se abre un archivo de ese tipo.
const PdfViewer = lazy(() =>
  import('../PdfViewer').then((module) => ({ default: module.PdfViewer })),
)
const OfficePreview = lazy(() =>
  import('./OfficePreview').then((module) => ({ default: module.OfficePreview })),
)

/** Muestra el archivo según su tipo: PDF, imagen, Word, Excel o CSV. */
export function FileViewer({ document }: { document: DocumentItem }) {
  const version = document.current_version
  const kind = kindOf(document)
  const name = fileName(document)
  const inline = documentsApi.contentUrl(document.id, version.version_number, 'inline')
  const fallback = <p className={styles.previewMessage}>Abriendo archivo…</p>

  if (kind === 'pdf') {
    return (
      <Suspense fallback={fallback}>
        <PdfViewer key={document.id} url={inline} title={name} />
      </Suspense>
    )
  }
  if (kind === 'image') return <ImageViewer key={document.id} url={inline} title={name} />
  if (kind === 'word' || kind === 'excel' || kind === 'csv') {
    return (
      <Suspense fallback={fallback}>
        <OfficePreview key={document.id} url={inline} kind={kind} />
      </Suspense>
    )
  }
  return (
    <p className={styles.previewMessage}>
      Este tipo de archivo no tiene vista previa. Puede descargarlo para abrirlo en su equipo.
    </p>
  )
}
