import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { getErrorMessage } from '../../services/api'
import { transformersApi } from './api'
import { fmtDay } from './format'
import styles from './Transformers.module.css'
import type { TransformerComment } from './types'

/** Fecha de hoy en la zona horaria del equipo (aaaa-mm-dd), para el campo de fecha. */
function today(): string {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function initials(author: string): string {
  const parts = author.split(/[\s._@-]+/).filter(Boolean)
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || '?'
  )
}

const ORIGIN: Record<TransformerComment['source'], string> = {
  app: 'Escrito en la aplicación',
  muestra: 'Nota de una prueba digitada',
}

/**
 * Comentarios de un tema de la hoja de vida, como en YouTube: arriba el cuadro
 * para escribir (con su fecha) y debajo la lista, del más reciente al más
 * antiguo. Los comentarios del Excel llegan copiados como comentarios normales.
 */
export function CommentsSection({
  transformerId,
  topic,
}: {
  transformerId: string
  /** Hoja del libro («Rigidez dieléctrica», «Relación de Rogers»…). */
  topic: string
}) {
  const ids = useId()
  const [items, setItems] = useState<TransformerComment[] | null>(null)
  const [date, setDate] = useState(today)
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Comentario que espera la confirmación para eliminarse. */
  const [toDelete, setToDelete] = useState<TransformerComment | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const response = await transformersApi.comments(transformerId, signal)
        setItems(response.items.filter((c) => c.topic === topic))
      } catch (err) {
        if (!signal?.aborted) {
          setItems([])
          setError(getErrorMessage(err))
        }
      }
    },
    [transformerId, topic],
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim() || !date) return
    setSaving(true)
    setError(null)
    try {
      await transformersApi.createComment(transformerId, {
        topic,
        comment_date: date,
        body: body.trim(),
      })
      setBody('')
      setDate(today())
      await load()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    setError(null)
    try {
      await transformersApi.deleteComment(toDelete.id)
      setToDelete(null)
      await load()
    } catch (err) {
      setToDelete(null)
      setError(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className={styles.commentsBox} aria-labelledby={`${ids}-title`}>
      <h3 id={`${ids}-title`} className={styles.commentsTitle}>
        Comentarios{items ? ` (${items.length})` : ''}
      </h3>

      <form className={styles.commentForm} onSubmit={submit}>
        <span className={styles.avatar} aria-hidden="true">
          ✎
        </span>
        <div className={styles.commentFields}>
          <label className={styles.commentDate}>
            Fecha del comentario
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="visually-hidden" htmlFor={`${ids}-body`}>
            Comentario
          </label>
          <textarea
            id={`${ids}-body`}
            className={styles.commentInput}
            placeholder="Escriba un comentario…"
            rows={3}
            maxLength={4000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className={styles.commentActions}>
            <Button variant="secondary" disabled={!body || saving} onClick={() => setBody('')}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!body.trim() || !date || saving}>
              {saving ? 'Guardando…' : 'Comentar'}
            </Button>
          </div>
        </div>
      </form>

      {error ? (
        <Alert tone="error" title="No se pudo completar la acción">
          {error}
        </Alert>
      ) : null}

      {items === null ? (
        <p className={styles.muted}>Cargando comentarios…</p>
      ) : items.length === 0 ? (
        <p className={styles.muted}>Todavía no hay comentarios. Escriba el primero.</p>
      ) : (
        <ol className={styles.commentList}>
          {items.map((c) => (
            <li key={c.id} className={styles.commentItem}>
              <span className={styles.avatar} aria-hidden="true">
                {initials(c.author)}
              </span>
              <div className={styles.commentContent}>
                <p className={styles.commentHead}>
                  <strong>{c.author}</strong>
                  <span>{c.comment_date ? fmtDay(c.comment_date) : 'Sin fecha'}</span>
                  <span className={styles.commentOrigin}>
                    {ORIGIN[c.source]}
                    {c.parameter ? ` · ${c.parameter}` : ''}
                    {c.source_ref ? ` · ${c.source_ref}` : ''}
                  </span>
                </p>
                <p className={styles.commentBody}>{c.body}</p>
                {c.deletable ? (
                  <button
                    type="button"
                    className={styles.linkDanger}
                    onClick={() => setToDelete(c)}
                  >
                    Eliminar
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}

      <Dialog
        open={toDelete !== null}
        title="¿Eliminar este comentario?"
        description="El comentario se quitará de la lista. Esta acción no se puede deshacer."
        onClose={() => (deleting ? undefined : setToDelete(null))}
        footer={
          <>
            <Button variant="secondary" disabled={deleting} onClick={() => setToDelete(null)}>
              No, conservarlo
            </Button>
            <Button disabled={deleting} onClick={() => void confirmDelete()}>
              {deleting ? 'Eliminando…' : 'Sí, eliminar'}
            </Button>
          </>
        }
      >
        {toDelete ? (
          <blockquote className={styles.deleteQuote}>
            <p className={styles.commentHead}>
              <strong>{toDelete.author}</strong>
              <span>{toDelete.comment_date ? fmtDay(toDelete.comment_date) : 'Sin fecha'}</span>
            </p>
            <p className={styles.commentBody}>{toDelete.body}</p>
          </blockquote>
        ) : null}
      </Dialog>
    </section>
  )
}
