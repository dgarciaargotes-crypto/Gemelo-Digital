import { useState, type ChangeEvent } from 'react'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { getErrorMessage } from '../../services/api'
import {
  buildPrompt,
  canSave,
  parseExtraction,
  promptFileName,
  rowNote,
  sampleComment,
  type ExtractedRow,
  type ExtractionResult,
} from './aiExtraction'
import { transformersApi } from './api'
import { fmtDay, fmtNumber } from './format'
import styles from './Transformers.module.css'
import type { Sample, TransformerDetail } from './types'

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

const STATUS_LABEL: Record<ExtractedRow['status'], string> = {
  ok: 'Se guarda',
  unit: 'Unidad distinta',
  invalid: 'Revisar',
  unknown: 'Dato desconocido',
  computed: 'Lo calcula la app',
  empty: 'Sin valor',
}

/**
 * «Automático con IA» (función en prueba, ADR-027 §12): instrucciones en .txt para ChatGPT, Claude
 * o Gemini y lectura del .md que devuelvan. Nada se guarda sin la revisión y la marca del usuario
 * (AGENTS 8). Se abre desde «Añadir prueba».
 */
export function AiExtractionDialog({
  detail,
  samples,
  onClose,
  onSaved,
}: {
  detail: TransformerDetail
  samples: Sample[]
  onClose: () => void
  onSaved: () => void
}) {
  const [result, setResult] = useState<ExtractionResult | null>(null)
  const [fileName, setFileName] = useState('')
  const [pasted, setPasted] = useState('')
  const [chosen, setChosen] = useState<Set<number>>(new Set())
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0)

  const prompt = () => buildPrompt(detail, fmtDay(today()))

  function read(text: string, name: string) {
    setError(null)
    const parsed = parseExtraction(text, detail, samples, today())
    setResult(parsed)
    setFileName(name)
    // Se marcan solas las muestras completas que no repiten una fecha ya registrada.
    setChosen(new Set(parsed.samples.filter((s) => canSave(s) && !s.duplicate).map((s) => s.index)))
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 2_000_000) return setError('El archivo pesa más de 2 MB: no parece un .md.')
    read(await file.text(), file.name)
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt())
      setCopied(true)
    } catch {
      setError('No se pudo copiar. Use «Descargar instrucciones (.txt)».')
    }
  }

  async function save() {
    if (!result) return
    setBusy(true)
    setError(null)
    let done = 0
    try {
      for (const sample of result.samples) {
        if (!chosen.has(sample.index) || !canSave(sample)) continue
        await transformersApi.createSample(detail.id, {
          sample_date: sample.date,
          laboratory: sample.laboratory.slice(0, 120) || undefined,
          report_ref: sample.report.slice(0, 200) || undefined,
          comment: sampleComment(sample, fileName, result.generatedBy),
          values: sample.rows
            .filter((r) => r.status === 'ok')
            .map((r) => ({
              parameter: r.key,
              value: r.value,
              text: r.value === null ? r.text.slice(0, 300) : undefined,
              note: rowNote(r),
            })),
        })
        done += 1
        setSaved(done)
      }
      onSaved()
    } catch (err) {
      setError(
        `${done ? `Se guardaron ${done} muestras; ` : ''}falló la siguiente: ${getErrorMessage(err)}`,
      )
    } finally {
      setBusy(false)
    }
  }

  const toSave = result ? result.samples.filter((s) => chosen.has(s.index) && canSave(s)) : []

  return (
    <Dialog
      open
      size="wide"
      title="Añadir prueba · automático con IA"
      description={`${detail.name}: lleve los informes del laboratorio a una inteligencia artificial y suba aquí lo que le devuelva.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cerrar
          </Button>
          {result ? (
            <Button onClick={() => void save()} disabled={busy || toSave.length === 0}>
              {busy
                ? `Guardando… (${saved}/${toSave.length})`
                : `Guardar ${toSave.length} ${toSave.length === 1 ? 'muestra' : 'muestras'}`}
            </Button>
          ) : null}
        </>
      }
    >
      <Alert tone="info" title="Antes de empezar">
        Los informes se envían a un servicio externo de IA: hágalo solo si la política de GECELCA lo
        permite. Lo que devuelva la IA es un borrador: revise cada valor contra el informe antes de
        guardar.
      </Alert>

      <ol className={styles.aiSteps}>
        <li>
          <h3 className={styles.aiStepTitle}>1. Descargue las instrucciones</h3>
          <p>
            Un archivo .txt que le dice a la IA qué datos sacar, en qué unidades y cómo devolverlos.
          </p>
          <div className={styles.aiActions}>
            <Button onClick={() => download(prompt(), promptFileName(detail))}>
              Descargar instrucciones (.txt)
            </Button>
            <Button variant="secondary" onClick={() => void copyPrompt()}>
              {copied ? 'Copiadas' : 'Copiar las instrucciones'}
            </Button>
          </div>
        </li>
        <li>
          <h3 className={styles.aiStepTitle}>2. Llévelas a la IA con los informes</h3>
          <p>
            Abra ChatGPT, Claude o Gemini, adjunte el .txt y los informes del laboratorio (PDF,
            imagen o Excel) y escriba: <strong>«Sigue las instrucciones del archivo .txt»</strong>.
            La IA debe devolver un archivo <strong>.md</strong>. Si no puede, las instrucciones le
            piden el texto para pegarlo aquí o, como último recurso, una tabla para digitarla con
            «Añadir prueba».
          </p>
        </li>
        <li>
          <h3 className={styles.aiStepTitle}>3. Suba el .md que le devolvió la IA</h3>
          <div className={styles.aiActions}>
            <label className={styles.aiFile}>
              Elegir el archivo .md
              <input
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                onChange={(e) => void onFile(e)}
              />
            </label>
          </div>
          <details className={styles.aiPaste}>
            <summary>O pegue el texto que le dio la IA</summary>
            <textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              rows={8}
              aria-label="Texto de la IA"
              placeholder={'# EXTRACCION-TRAFOS v1\n…'}
            />
            <Button
              variant="secondary"
              onClick={() => read(pasted, 'texto pegado')}
              disabled={!pasted.trim()}
            >
              Revisar el texto pegado
            </Button>
          </details>
        </li>
      </ol>

      {error ? (
        <Alert tone="error" title="Revise">
          {error}
        </Alert>
      ) : null}

      {result ? (
        <section className={styles.aiReview} aria-label="Revisión de lo extraído">
          <h3 className={styles.aiStepTitle}>
            Revise y marque las muestras que se guardan ({fileName})
          </h3>
          {result.transformer && result.transformer !== detail.name ? (
            <p className={styles.aiNotice}>
              El archivo dice «{result.transformer}» y usted está en «{detail.name}». Confirme que
              los informes son de este transformador.
            </p>
          ) : null}
          {result.problems.map((p) => (
            <p key={p} className={styles.aiNotice}>
              {p}
            </p>
          ))}
          {result.samples.map((sample) => {
            const ok = canSave(sample)
            const rows = sample.rows
            return (
              <article key={sample.index} className={styles.aiSample}>
                <header className={styles.aiSampleHead}>
                  <label className={styles.aiCheck}>
                    <input
                      type="checkbox"
                      checked={chosen.has(sample.index) && ok}
                      disabled={!ok || busy}
                      onChange={(e) =>
                        setChosen((prev) => {
                          const next = new Set(prev)
                          if (e.target.checked) next.add(sample.index)
                          else next.delete(sample.index)
                          return next
                        })
                      }
                    />
                    <span>
                      <strong>
                        {sample.title} · {sample.date ? fmtDay(sample.date) : 'sin fecha'}
                      </strong>
                      {' · '}
                      {rows.filter((r) => r.status === 'ok').length} de {rows.length} datos se
                      guardan
                    </span>
                  </label>
                  <span className={styles.aiMeta}>
                    {[
                      sample.laboratory && `Laboratorio: ${sample.laboratory}`,
                      sample.report && `Informe: ${sample.report}`,
                      sample.equipment && `Equipo: ${sample.equipment}`,
                      sample.file && `Archivo: ${sample.file}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </header>
                {sample.duplicate ? (
                  <p className={styles.aiNotice}>
                    Ya hay una muestra del {fmtDay(sample.date)} en la hoja de vida. Márquela solo
                    si es otra muestra distinta.
                  </p>
                ) : null}
                {sample.problems.map((p) => (
                  <p key={p} className={styles.aiNotice}>
                    {p}
                  </p>
                ))}
                <div className={styles.aiTableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Dato</th>
                        <th>Valor</th>
                        <th>Unidad</th>
                        <th>En el informe</th>
                        <th>Pág.</th>
                        <th>Observación</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr
                          key={`${r.key}-${i}`}
                          className={r.status === 'ok' ? undefined : styles.aiRowOff}
                        >
                          <th scope="row">{r.label}</th>
                          <td>{r.value !== null ? fmtNumber(r.value) : r.text || '—'}</td>
                          <td>{r.unit || '—'}</td>
                          <td>{r.original || '—'}</td>
                          <td>{r.page || '—'}</td>
                          <td>{r.note || '—'}</td>
                          <td>
                            <span
                              className={r.status === 'ok' ? styles.aiOk : styles.aiWarn}
                              title={r.problem ?? undefined}
                            >
                              {STATUS_LABEL[r.status]}
                            </span>
                            {r.problem ? (
                              <small className={styles.aiProblem}>{r.problem}</small>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
            )
          })}
        </section>
      ) : null}
    </Dialog>
  )
}
