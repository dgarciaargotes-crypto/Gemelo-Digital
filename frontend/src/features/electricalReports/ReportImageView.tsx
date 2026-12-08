import { useEffect, useRef, useState } from 'react'

import { CloseIcon } from '../../components/icons/Icons'
import { electricalReportsApi } from './api'
import styles from './ElectricalReports.module.css'
import type { ReportImage } from './types'

/**
 * Espectros, fasores y tabla del analizador MCEGold. En el PDF vienen como mapa
 * de bits (no como datos), así que se muestran como imagen con zoom.
 */
export function ReportImageView({ resultId, image }: { resultId: string; image: ReportImage }) {
  const [open, setOpen] = useState(false)
  const src = electricalReportsApi.imageUrl(resultId, image.clave)
  return (
    <figure className={styles.imageCard}>
      <button
        type="button"
        className={styles.imageButton}
        onClick={() => setOpen(true)}
        aria-label={`Ampliar ${image.titulo}`}
      >
        <img src={src} alt={image.titulo} loading="lazy" />
      </button>
      <figcaption>
        {image.titulo} · pág. {image.pagina}{' '}
        <span className={styles.muted}>(clic para ampliar)</span>
      </figcaption>
      {open ? <Lightbox src={src} title={image.titulo} onClose={() => setOpen(false)} /> : null}
    </figure>
  )
}

function Lightbox({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === '+') setScale((s) => Math.min(s * 1.25, 8))
      if (event.key === '-') setScale((s) => Math.max(s / 1.25, 1))
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <header className={styles.modalHeader}>
          <h3>{title}</h3>
          <div className={styles.zoomButtons}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setScale((s) => Math.max(s / 1.25, 1))}
              aria-label="Alejar"
            >
              −
            </button>
            <span>{Math.round(scale * 100)} %</span>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setScale((s) => Math.min(s * 1.25, 8))}
              aria-label="Acercar"
            >
              +
            </button>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                setScale(1)
                setOffset({ x: 0, y: 0 })
              }}
            >
              Restablecer
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={onClose}
              aria-label="Cerrar"
            >
              <CloseIcon />
            </button>
          </div>
        </header>
        <div
          className={styles.zoomArea}
          onWheel={(event) => {
            const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15
            setScale((s) => Math.min(Math.max(s * factor, 1), 8))
          }}
          onPointerDown={(event) => {
            drag.current = { x: event.clientX - offset.x, y: event.clientY - offset.y }
            ;(event.target as HTMLElement).setPointerCapture?.(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (drag.current)
              setOffset({ x: event.clientX - drag.current.x, y: event.clientY - drag.current.y })
          }}
          onPointerUp={() => {
            drag.current = null
          }}
        >
          <img
            src={src}
            alt={title}
            draggable={false}
            style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
          />
        </div>
        <p className={styles.chartNote}>
          Rueda del ratón o botones para acercar; arrastre para desplazarse.
        </p>
      </div>
    </div>
  )
}
