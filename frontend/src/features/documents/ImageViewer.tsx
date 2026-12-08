import { useEffect, useRef, useState } from 'react'

import styles from './Documents.module.css'
import { FitPageIcon, RotateIcon, ZoomInIcon, ZoomOutIcon } from './ViewerIcons'

const STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]

/**
 * Visor de imágenes con la misma barra flotante del visor PDF. Solo cambia la
 * vista: el archivo original no se transforma ni se recomprime.
 */
export function ImageViewer({ url, title }: { url: string; title: string }) {
  const [fit, setFit] = useState(true)
  const [index, setIndex] = useState(4)
  const [rotation, setRotation] = useState(0)
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const scale = STEPS[index]

  function zoom(delta: number) {
    if (fit) {
      // Desde «ajustada» se parte del paso más cercano al tamaño visible.
      const node = stageRef.current
      if (node && natural) {
        const visible = Math.min(
          (node.clientWidth - 48) / natural.width,
          (node.clientHeight - 48) / natural.height,
        )
        const nearest = STEPS.reduce(
          (best, step, i) =>
            Math.abs(step - visible) < Math.abs(STEPS[best] - visible) ? i : best,
          0,
        )
        setIndex(Math.min(STEPS.length - 1, Math.max(0, nearest + delta)))
      }
      setFit(false)
      return
    }
    setIndex((value) => Math.min(STEPS.length - 1, Math.max(0, value + delta)))
  }

  // Ctrl + rueda acerca o aleja; la rueda sola desplaza.
  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      zoom(event.deltaY < 0 ? 1 : -1)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  })

  const turned = rotation % 180 !== 0
  const style =
    fit || !natural
      ? { transform: `rotate(${rotation}deg)` }
      : {
          width: natural.width * scale,
          height: natural.height * scale,
          maxWidth: 'none',
          transform: `rotate(${rotation}deg)`,
          margin: turned
            ? `${((natural.width - natural.height) * scale) / 2}px ${((natural.height - natural.width) * scale) / 2}px`
            : undefined,
        }

  return (
    <div className={styles.docShell}>
      <div ref={stageRef} className={styles.docStage} tabIndex={0} aria-label={`Vista de ${title}`}>
        <img
          className={fit ? styles.imageFit : styles.imageScaled}
          style={style}
          src={url}
          alt={title}
          onLoad={(event) =>
            setNatural({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
        />
      </div>
      <div className={styles.pill} role="toolbar" aria-label="Controles de la imagen">
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Reducir zoom"
          title="Reducir zoom (Ctrl + rueda)"
          disabled={!fit && index === 0}
          onClick={() => zoom(-1)}
        >
          <ZoomOutIcon />
        </button>
        <span className={styles.pillZoom} aria-live="polite">
          {fit ? 'Ajustada' : `${Math.round(scale * 100)} %`}
        </span>
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Aumentar zoom"
          title="Aumentar zoom (Ctrl + rueda)"
          disabled={!fit && index === STEPS.length - 1}
          onClick={() => zoom(1)}
        >
          <ZoomInIcon />
        </button>
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Ajustar a la ventana"
          title="Ajustar a la ventana"
          aria-pressed={fit}
          onClick={() => setFit(true)}
        >
          <FitPageIcon />
        </button>
        <span className={styles.pillSep} aria-hidden="true" />
        <button
          type="button"
          className={styles.pillButton}
          aria-label="Rotar 90°"
          title="Rotar 90°"
          onClick={() => setRotation((value) => (value + 90) % 360)}
        >
          <RotateIcon />
        </button>
      </div>
    </div>
  )
}
