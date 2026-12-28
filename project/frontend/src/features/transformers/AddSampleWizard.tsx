import { useEffect, useRef, useState, type FormEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { getErrorMessage } from '../../services/api'
import { AiExtractionDialog } from './AiExtractionButton'
import { transformersApi } from './api'
import { chendongDp, fmtDay, fmtNumber, parseInputNumber, unitLabel } from './format'
import styles from './Transformers.module.css'
import type { Sample, TransformerDetail, TransformerParameter } from './types'

interface Answer {
  raw: string
  text: string
  note: string
}

const EMPTY: Answer = { raw: '', text: '', note: '' }
const GROUP_TITLE: Record<string, string> = {
  fisicoquimico: 'Análisis dieléctrico y fisicoquímico',
  gases: 'Gases disueltos (cromatografía)',
  furanos: 'Análisis de furanos (opcional: solo si el laboratorio los midió)',
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * «Añadir prueba» (ADR-027): primero la fecha y el informe; después pregunta
 * cada dato de la hoja de vida, uno por uno (se puede omitir). Las relaciones
 * de Rogers y Dornenburg se calculan con los gases; no se emite diagnóstico.
 */
export function AddSampleButton({
  detail,
  samples,
  onSaved,
}: {
  detail: TransformerDetail
  samples: Sample[]
  onSaved: () => void
}) {
  // Primero se pregunta cómo llenar la prueba (pedido del usuario del 2026-12-27).
  const [mode, setMode] = useState<'closed' | 'choose' | 'manual' | 'ia'>('closed')
  const close = () => setMode('closed')
  const saved = () => {
    setMode('closed')
    onSaved()
  }
  return (
    <>
      <Button onClick={() => setMode('choose')}>Añadir prueba</Button>
      {mode === 'choose' ? (
        <Dialog
          open
          title="Añadir prueba"
          description={`${detail.name}: ¿cómo quiere llenar los datos del informe del laboratorio?`}
          onClose={close}
          footer={
            <Button variant="secondary" onClick={close}>
              Cancelar
            </Button>
          }
        >
          <div className={styles.modeChoices}>
            <button type="button" className={styles.modeChoice} onClick={() => setMode('manual')}>
              <span className={styles.modeChoiceTitle}>Manual</span>
              <span className={styles.bigChoiceHint}>
                La aplicación le pide cada dato, uno por uno, y usted lo digita desde el informe.
              </span>
            </button>
            <button type="button" className={styles.modeChoice} onClick={() => setMode('ia')}>
              <span className={styles.modeChoiceTitle}>Automático con IA</span>
              <span className={styles.bigChoiceHint}>
                Lleve los informes a ChatGPT, Claude o Gemini con unas instrucciones; suba lo que le
                devuelva y revíselo antes de guardar. Sirve para varias muestras a la vez.
              </span>
            </button>
          </div>
        </Dialog>
      ) : null}
      {mode === 'manual' ? (
        <AddSampleWizard detail={detail} onClose={close} onSaved={saved} />
      ) : null}
      {mode === 'ia' ? (
        <AiExtractionDialog detail={detail} samples={samples} onClose={close} onSaved={saved} />
      ) : null}
    </>
  )
}

function AddSampleWizard({
  detail,
  onClose,
  onSaved,
}: {
  detail: TransformerDetail
  onClose: () => void
  onSaved: () => void
}) {
  const inputs = detail.parameters.filter((p) => p.input)
  const ratios = detail.parameters.filter((p) => p.ratio)
  // -1: datos generales; 0..n-1: un dato por paso; n: revisión.
  const [step, setStep] = useState(-1)
  const [general, setGeneral] = useState({ date: '', laboratory: '', report: '', comment: '' })
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  useEffect(() => {
    field.current?.focus()
  }, [step])

  const current: TransformerParameter | undefined = inputs[step]
  const answer = current ? (answers[current.key] ?? EMPTY) : EMPTY
  const setAnswer = (patch: Partial<Answer>) =>
    current && setAnswers((prev) => ({ ...prev, [current.key]: { ...answer, ...patch } }))

  const filled = inputs.filter((p) => {
    const a = answers[p.key]
    return a && (a.raw.trim() || a.text.trim())
  })
  const numberOf = (key: string) => parseInputNumber(answers[key]?.raw ?? '')

  function next(event?: FormEvent) {
    event?.preventDefault()
    setError(null)
    if (step === -1) {
      if (!general.date) return setError('Indique la fecha de toma de la muestra.')
      if (general.date > today()) return setError('La fecha no puede ser futura.')
    } else if (current) {
      if (answer.raw.trim()) {
        const value = parseInputNumber(answer.raw)
        if (value === null) return setError('Escriba un número (use coma o punto decimal).')
        if (value < 0) return setError('El valor no puede ser negativo.')
      }
    }
    setStep((s) => s + 1)
  }

  function skip() {
    if (!current) return
    setAnswers((prev) => ({ ...prev, [current.key]: EMPTY }))
    setError(null)
    setStep((s) => s + 1)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await transformersApi.createSample(detail.id, {
        sample_date: general.date,
        laboratory: general.laboratory || undefined,
        report_ref: general.report || undefined,
        comment: general.comment || undefined,
        values: filled.map((p) => ({
          parameter: p.key,
          value: numberOf(p.key),
          text: answers[p.key].text.trim() || undefined,
          note: answers[p.key].note.trim() || undefined,
        })),
      })
      onSaved()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const total = inputs.length
  const isReview = step >= total
  const progress = step < 0 ? 0 : Math.min(step, total)

  let footer
  if (isReview) {
    footer = (
      <>
        <Button variant="secondary" onClick={() => setStep(total - 1)} disabled={busy}>
          Atrás
        </Button>
        <Button onClick={() => void save()} disabled={busy || filled.length === 0}>
          {busy ? 'Guardando…' : 'Guardar prueba'}
        </Button>
      </>
    )
  } else {
    footer = (
      <>
        {step >= 0 ? (
          <Button variant="secondary" onClick={() => setStep((s) => s - 1)}>
            Atrás
          </Button>
        ) : null}
        {current ? (
          <Button variant="ghost" onClick={skip}>
            No se midió · omitir
          </Button>
        ) : null}
        <Button type="submit" form="tx-wizard">
          {step === total - 1 ? 'Revisar' : 'Siguiente'}
        </Button>
      </>
    )
  }

  return (
    <Dialog
      open
      title={`Añadir prueba · ${detail.name}`}
      description={
        isReview
          ? 'Revise los datos antes de guardarlos.'
          : step < 0
            ? 'Paso 1: datos de la muestra.'
            : `Dato ${step + 1} de ${total}`
      }
      onClose={onClose}
      footer={footer}
    >
      <div className={styles.progress} aria-hidden="true">
        <span style={{ width: `${(progress / total) * 100}%` }} />
      </div>
      {error ? (
        <Alert tone="error" title="Revise el dato">
          {error}
        </Alert>
      ) : null}
      {step < 0 ? (
        <form id="tx-wizard" className={styles.form} onSubmit={next}>
          <label className={styles.label}>
            Fecha de toma de la muestra *
            <input
              ref={field}
              type="date"
              required
              max={today()}
              value={general.date}
              onChange={(e) => setGeneral({ ...general, date: e.target.value })}
            />
          </label>
          <label className={styles.label}>
            Laboratorio (opcional)
            <input
              value={general.laboratory}
              maxLength={120}
              placeholder="p. ej. CIDET"
              onChange={(e) => setGeneral({ ...general, laboratory: e.target.value })}
            />
          </label>
          <label className={styles.label}>
            Informe o número de reporte (opcional)
            <input
              value={general.report}
              maxLength={200}
              onChange={(e) => setGeneral({ ...general, report: e.target.value })}
            />
          </label>
          <label className={styles.label}>
            Comentario (opcional)
            <textarea
              rows={3}
              maxLength={4000}
              value={general.comment}
              onChange={(e) => setGeneral({ ...general, comment: e.target.value })}
            />
          </label>
        </form>
      ) : current ? (
        <form id="tx-wizard" className={styles.form} onSubmit={next}>
          <p className={styles.groupTitle}>{GROUP_TITLE[current.group] ?? current.group}</p>
          <label className={styles.question}>
            <span>
              ¿Cuál fue el valor de <strong>{current.label}</strong>
              {current.unit ? ` (${current.unit})` : ''}?
            </span>
            <input
              ref={field}
              inputMode="decimal"
              autoComplete="off"
              value={answer.raw}
              placeholder="Escriba el número"
              onChange={(e) => setAnswer({ raw: e.target.value })}
            />
          </label>
          <label className={styles.label}>
            Resultado tal como lo escribe el informe (opcional; p. ej. «&lt;0,02» o «&gt;1960»)
            <input
              value={answer.text}
              maxLength={300}
              onChange={(e) => setAnswer({ text: e.target.value })}
            />
          </label>
          <label className={styles.label}>
            Nota (opcional; p. ej. método o lecturas)
            <input
              value={answer.note}
              maxLength={2000}
              onChange={(e) => setAnswer({ note: e.target.value })}
            />
          </label>
        </form>
      ) : (
        <div className={styles.review}>
          <p>
            <strong>{fmtDay(general.date)}</strong>
            {general.laboratory ? ` · ${general.laboratory}` : ''}
            {general.report ? ` · ${general.report}` : ''}
          </p>
          {filled.length === 0 ? (
            <p className={styles.muted}>No registró ningún dato. Vuelva atrás para completarlos.</p>
          ) : (
            <table className={styles.table}>
              <tbody>
                {filled.map((p) => {
                  const a = answers[p.key]
                  const n = numberOf(p.key)
                  return (
                    <tr key={p.key}>
                      <th scope="row">{unitLabel(p)}</th>
                      <td className={styles.num}>
                        {a.text.trim() || (n !== null ? fmtNumber(n) : '—')}
                      </td>
                      <td className={styles.noteCell}>{a.note}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {ratios.some(
            (p) => p.ratio && numberOf(p.ratio[0]) !== null && numberOf(p.ratio[1]) !== null,
          ) ? (
            <>
              <p className={styles.groupTitle}>Relaciones que se calcularán</p>
              <ul className={styles.comments}>
                {ratios.map((p) => {
                  if (!p.ratio) return null
                  const a = numberOf(p.ratio[0])
                  const b = numberOf(p.ratio[1])
                  if (a === null || b === null) return null
                  return (
                    <li key={p.key}>
                      {p.group === 'rogers' ? 'Rogers' : 'Dornenburg'} {p.label}:{' '}
                      {b === 0 ? 'no calculable (denominador 0)' : fmtNumber(a / b)}
                    </li>
                  )
                })}
              </ul>
              <p className={styles.muted}>
                La aplicación no emite diagnóstico de Rogers ni de Dornenburg: no hay una regla
                aprobada.
              </p>
            </>
          ) : null}
          {numberOf('furan_2fal') !== null ? (
            <>
              <p className={styles.groupTitle}>Furanos: lo que se calculará</p>
              <ul className={styles.comments}>
                <li>
                  DP estimado del papel (ecuación de Chendong):{' '}
                  {chendongDp(numberOf('furan_2fal') ?? 0) ?? 'no calculable (2-FAL igual a 0)'}
                </li>
              </ul>
              <p className={styles.muted}>
                Es una estimación, no un diagnóstico. Vale para papel kraft común y deja de valer si
                el aceite se cambió o se regeneró.
              </p>
            </>
          ) : null}
        </div>
      )}
    </Dialog>
  )
}
