import { useState } from 'react'

import styles from './Documents.module.css'

const STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]

/**
 * Visor de imágenes con zoom. Solo cambia la vista: el archivo original no se
 * transforma ni se recomprime.
 */
export function ImageViewer({ url, title }: { url: string; title: string }) {
  const [fit, setFit] = useState(true)
  const [index, setIndex] = useState(3)
  const scale = STEPS[index]

  function zoom(delta: number) {
    setFit(false)
    setIndex((value) => Math.min(STEPS.length - 1, Math.max(0, value + delta)))
  }

  return (
    <div className={styles.viewer}>
      <div className={styles.toolbar} role="toolbar" aria-label="Controles de la imagen">
        <div className={styles.toolGroup}>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Reducir zoom"
            disabled={!fit && index === 0}
            onClick={() => zoom(-1)}
          >
            −
          </button>
          <span className={styles.toolLabel} aria-live="polite">
            {fit ? 'Ajustada' : `${Math.round(scale * 100)} %`}
          </span>
          <button
            type="button"
            className={styles.toolButton}
            aria-label="Aumentar zoom"
            disabled={!fit && index === STEPS.length - 1}
            onClick={() => zoom(1)}
          >
            +
          </button>
          <button
            type="button"
            className={styles.toolButton}
            aria-pressed={fit}
            onClick={() => setFit(true)}
          >
            Ajustar
          </button>
          <button
            type="button"
            className={styles.toolButton}
            onClick={() => {
              setFit(false)
              setIndex(3)
            }}
          >
            100 %
          </button>
        </div>
      </div>
      <div className={styles.stage} tabIndex={0} aria-label={`Vista de ${title}`}>
        <img
          className={fit ? styles.image : styles.imageScaled}
          style={fit ? undefined : { width: `${scale * 100}%` }}
          src={url}
          alt={title}
        />
      </div>
    </div>
  )
}
