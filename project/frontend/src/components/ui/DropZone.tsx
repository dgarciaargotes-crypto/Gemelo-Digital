import { useId, useRef, useState, type DragEvent } from 'react'

import { cx } from '../../utils/cx'
import styles from './DropZone.module.css'

interface DropZoneProps {
  /** Recibe los archivos soltados o elegidos en el explorador. */
  onFiles: (files: File[]) => void
  accept?: string
  multiple?: boolean
  title?: string
  hint?: string
  disabled?: boolean
}

/**
 * Zona de arrastrar y soltar con alternativa accesible: un botón abre el
 * explorador de archivos del sistema (teclado y lectores de pantalla).
 */
export function DropZone({
  onFiles,
  accept,
  multiple = true,
  title = 'Arrastre aquí los archivos',
  hint,
  disabled = false,
}: DropZoneProps) {
  const [active, setActive] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const depth = useRef(0)

  function hasFiles(event: DragEvent) {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files')
  }

  function enter(event: DragEvent<HTMLDivElement>) {
    if (disabled || !hasFiles(event)) return
    event.preventDefault()
    depth.current += 1
    setActive(true)
  }

  function leave(event: DragEvent<HTMLDivElement>) {
    if (disabled) return
    event.preventDefault()
    depth.current = Math.max(0, depth.current - 1)
    if (depth.current === 0) setActive(false)
  }

  function over(event: DragEvent<HTMLDivElement>) {
    if (disabled || !hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (disabled) return
    event.preventDefault()
    depth.current = 0
    setActive(false)
    const files = Array.from(event.dataTransfer.files ?? [])
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <div
      className={cx(
        styles.zone,
        active ? styles.active : undefined,
        disabled ? styles.disabled : undefined,
      )}
      onDragEnter={enter}
      onDragLeave={leave}
      onDragOver={over}
      onDrop={drop}
      data-testid="dropzone"
    >
      <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </svg>
      <p className={styles.title}>{active ? 'Suelte para adjuntar' : title}</p>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      <button
        type="button"
        className={styles.browse}
        onClick={() => input.current?.click()}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
      >
        Seleccionar desde el equipo
      </button>
      <input
        ref={input}
        className="visually-hidden"
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </div>
  )
}
