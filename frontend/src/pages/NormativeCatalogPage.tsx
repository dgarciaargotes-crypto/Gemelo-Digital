import { useState, type FormEvent } from 'react'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { Dialog } from '../components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { StatusPill } from '../components/ui/StatusPill'
import { useResource } from '../features/assets/useResource'
import { evaluationsApi } from '../features/evaluations/api'
import { ConditionPill } from '../features/evaluations/ConditionPill'
import { VALIDATION_LABELS } from '../features/evaluations/labels'
import type {
  Classification,
  NormativeReference,
  NormativeValidation,
} from '../features/evaluations/types'
import { CATEGORY_LABELS } from '../features/tests/labels'
import styles from '../features/tests/Tests.module.css'
import type { TestCategory } from '../features/tests/types'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { getErrorMessage } from '../services/api'
import { LoadingState } from '../components/ui/LoadingState'

function NewReferenceDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [organization, setOrganization] = useState('')
  const [code, setCode] = useState('')
  const [title, setTitle] = useState('')
  const [edition, setEdition] = useState('')
  const [year, setYear] = useState('')
  const [category, setCategory] = useState<TestCategory | ''>('')
  const [scope, setScope] = useState('')
  const [clause, setClause] = useState('')
  const [source, setSource] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (organization.trim().length < 2 || !code.trim() || title.trim().length < 2) {
      setError('Indique el organismo, el código y el título.')
      return
    }
    if (year && !/^\d{4}$/.test(year)) {
      setError('Escriba el año con cuatro dígitos.')
      return
    }
    setSaving(true)
    try {
      await evaluationsApi.createReference({
        organization: organization.trim(),
        code: code.trim(),
        title: title.trim(),
        edition: edition.trim() || null,
        year: year ? Number(year) : null,
        test_category: category || null,
        scope: scope.trim() || null,
        applicable_clause: clause.trim() || null,
        source_document: source.trim() || null,
      })
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Registrar referencia normativa"
      description="Se registra como pendiente de validar. No escriba cláusulas ni alcances que no haya consultado en el documento."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se registró la referencia">
              {error}
            </Alert>
          </div>
        ) : null}
        <TextField
          label="Organismo"
          hint="Por ejemplo: IEC, IEEE, ISO."
          required
          value={organization}
          onChange={(event) => setOrganization(event.target.value)}
        />
        <TextField
          label="Código"
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        <TextField
          className={styles.full}
          label="Título"
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextField
          label="Edición"
          value={edition}
          onChange={(event) => setEdition(event.target.value)}
        />
        <TextField
          label="Año"
          inputMode="numeric"
          value={year}
          onChange={(event) => setYear(event.target.value)}
        />
        <SelectField
          className={styles.full}
          label="Tipo de prueba"
          value={category}
          onChange={(event) => setCategory(event.target.value as TestCategory | '')}
        >
          <option value="">General</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          className={styles.full}
          label="Alcance"
          rows={2}
          value={scope}
          onChange={(event) => setScope(event.target.value)}
        />
        <TextAreaField
          className={styles.full}
          label="Cláusula o tabla aplicable"
          rows={2}
          value={clause}
          onChange={(event) => setClause(event.target.value)}
        />
        <TextField
          className={styles.full}
          label="Fuente documental"
          hint="Dirección oficial o documento donde se consultó."
          value={source}
          onChange={(event) => setSource(event.target.value)}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Registrar referencia'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function ValidationDialog({
  reference,
  onClose,
  onSaved,
}: {
  reference: NormativeReference
  onClose: () => void
  onSaved: () => void
}) {
  const [status, setStatus] = useState<NormativeValidation>(reference.validation_status)
  const [person, setPerson] = useState(reference.validated_by ?? '')
  const [note, setNote] = useState(reference.validation_note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const needsPerson = status === 'verificada' || status === 'aprobada_para_uso'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (needsPerson && person.trim().length < 2) {
      setError('Indique quién verificó o aprobó la referencia.')
      return
    }
    setSaving(true)
    try {
      await evaluationsApi.updateReference(reference.id, {
        version: reference.row_version,
        validation_status: status,
        validated_by: person.trim() || null,
        validation_note: note.trim() || null,
      })
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Validación de ${reference.code}`}
      description="El estado indica si la referencia fue revisada por el responsable técnico. Una referencia suspendida u obsoleta no se puede citar en evaluaciones nuevas."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se guardó el estado">
              {error}
            </Alert>
          </div>
        ) : null}
        <SelectField
          className={styles.full}
          label="Estado de validación técnica"
          value={status}
          onChange={(event) => setStatus(event.target.value as NormativeValidation)}
        >
          {Object.entries(VALIDATION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextField
          className={styles.full}
          label="Validado por"
          required={needsPerson}
          value={person}
          onChange={(event) => setPerson(event.target.value)}
        />
        <TextAreaField
          className={styles.full}
          label="Nota de validación"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar estado'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function NewClassificationDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [order, setOrder] = useState('50')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!code.trim() || name.trim().length < 2) {
      setError('Indique el código y el nombre.')
      return
    }
    setSaving(true)
    try {
      await evaluationsApi.createClassification({
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || null,
        severity_order: Number(order) || 0,
      })
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Crear clasificación"
      description="Las clasificaciones las asigna una persona al evaluar una prueba. La aplicación no las calcula."
    >
      <form className={styles.formGrid} onSubmit={submit} noValidate>
        {error ? (
          <div className={styles.full}>
            <Alert tone="error" title="No se creó la clasificación">
              {error}
            </Alert>
          </div>
        ) : null}
        <TextField
          label="Código"
          hint="Letras sin tilde, números o guion bajo."
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        <TextField
          label="Nombre"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <TextAreaField
          className={styles.full}
          label="Descripción"
          rows={2}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <TextField
          label="Orden"
          hint="Solo ordena la lista, de menor a mayor."
          inputMode="numeric"
          value={order}
          onChange={(event) => setOrder(event.target.value)}
        />
        <div className={`${styles.full} ${styles.rowActions}`}>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Crear clasificación'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export function NormativeCatalogPage() {
  useDocumentTitle('Normas y clasificaciones')
  const [version, setVersion] = useState(0)
  const [category, setCategory] = useState<TestCategory | ''>('')
  const [creatingReference, setCreatingReference] = useState(false)
  const [creatingClassification, setCreatingClassification] = useState(false)
  const [validating, setValidating] = useState<NormativeReference | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const references = useResource(
    (signal) => evaluationsApi.references(signal),
    `references|${version}`,
  )
  const classifications = useResource(
    (signal) => evaluationsApi.classifications(signal),
    `classifications|${version}`,
  )
  const refresh = () => setVersion((value) => value + 1)
  const shown = (references.data ?? []).filter(
    (item) => !category || item.test_category === category,
  )

  async function toggleClassification(item: Classification) {
    setActionError(null)
    try {
      await evaluationsApi.updateClassification(item.id, {
        version: item.row_version,
        status: item.status === 'active' ? 'inactive' : 'active',
      })
      refresh()
    } catch (caught) {
      setActionError(getErrorMessage(caught))
    }
  }

  return (
    <div className={styles.stack}>
      <PageHeader
        eyebrow="Configuración"
        title="Normas y clasificaciones"
        description="Catálogo de referencias normativas que se citan en las evaluaciones y clasificaciones que puede asignar el ingeniero."
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Configuración', to: '/configuracion' },
          { label: 'Normas y clasificaciones' },
        ]}
      />
      <Alert tone="info" title="El catálogo no contiene límites ni criterios de aceptación">
        Cada referencia registra organismo, código, título, edición, alcance y estado de validación.
        Las referencias cargadas al inicio están pendientes de validar por el responsable técnico;
        varias no tienen edición registrada.
      </Alert>
      {actionError ? (
        <Alert tone="error" title="No se completó la acción">
          {actionError}
        </Alert>
      ) : null}

      <Panel
        title="Referencias normativas"
        description="Normas y documentos técnicos de referencia."
        action={<Button onClick={() => setCreatingReference(true)}>Registrar referencia</Button>}
      >
        <div className={styles.toolbar}>
          <SelectField
            label="Tipo de prueba"
            value={category}
            onChange={(event) => setCategory(event.target.value as TestCategory | '')}
          >
            <option value="">Todos</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        </div>
        {references.error ? (
          <Alert tone="error" title="No fue posible cargar las referencias">
            {references.error}
          </Alert>
        ) : null}
        {references.data && shown.length === 0 ? (
          <p className={styles.muted}>No hay referencias registradas con ese filtro.</p>
        ) : null}
        {shown.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className="visually-hidden">Referencias normativas</caption>
              <thead>
                <tr>
                  <th scope="col">Referencia</th>
                  <th scope="col">Edición</th>
                  <th scope="col">Tipo de prueba</th>
                  <th scope="col">Alcance y fuente</th>
                  <th scope="col">Validación técnica</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.code}</strong>
                      <div className={styles.muted}>
                        {item.organization} · {item.title}
                      </div>
                    </td>
                    <td>
                      {item.edition ?? <span className={styles.muted}>Sin registrar</span>}
                      {item.year && String(item.year) !== item.edition ? ` (${item.year})` : ''}
                    </td>
                    <td>{item.test_category ? CATEGORY_LABELS[item.test_category] : 'General'}</td>
                    <td>
                      {item.scope ?? <span className={styles.muted}>Alcance sin registrar</span>}
                      {item.applicable_clause ? (
                        <div>Cláusula: {item.applicable_clause}</div>
                      ) : null}
                      {item.source_document ? (
                        <div className={styles.muted} style={{ overflowWrap: 'anywhere' }}>
                          {item.source_document}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <StatusPill
                        tone={
                          item.validation_status === 'aprobada_para_uso'
                            ? 'success'
                            : item.validation_status === 'verificada'
                              ? 'info'
                              : 'neutral'
                        }
                      >
                        {VALIDATION_LABELS[item.validation_status]}
                      </StatusPill>
                      {item.validated_by ? (
                        <div className={styles.muted}>Por {item.validated_by}</div>
                      ) : null}
                      {item.validation_note ? (
                        <div className={styles.muted}>{item.validation_note}</div>
                      ) : null}
                    </td>
                    <td>
                      <Button variant="secondary" onClick={() => setValidating(item)}>
                        Validación
                        <span className="visually-hidden"> de {item.code}</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {references.loading && !references.data ? (
          <LoadingState label="Cargando referencias…" />
        ) : null}
      </Panel>

      <Panel
        title="Clasificaciones de evaluación"
        description="Opciones que el ingeniero puede asignar al evaluar una prueba. Las iniciales son los niveles del informe de pruebas eléctricas."
        action={
          <Button onClick={() => setCreatingClassification(true)}>Crear clasificación</Button>
        }
      >
        {classifications.error ? (
          <Alert tone="error" title="No fue posible cargar las clasificaciones">
            {classifications.error}
          </Alert>
        ) : null}
        {classifications.data && classifications.data.length === 0 ? (
          <p className={styles.muted}>No hay clasificaciones configuradas.</p>
        ) : null}
        {classifications.data?.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className="visually-hidden">Clasificaciones de evaluación</caption>
              <thead>
                <tr>
                  <th scope="col">Clasificación</th>
                  <th scope="col">Código</th>
                  <th scope="col">Descripción</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {classifications.data.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <ConditionPill classification={item} />
                    </td>
                    <td className={styles.key}>{item.code}</td>
                    <td>{item.description ?? '—'}</td>
                    <td>{item.status === 'active' ? 'Activa' : 'Inactiva'}</td>
                    <td>
                      <Button variant="ghost" onClick={() => toggleClassification(item)}>
                        {item.status === 'active' ? 'Desactivar' : 'Activar'}
                        <span className="visually-hidden"> {item.name}</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      {creatingReference ? (
        <NewReferenceDialog open onClose={() => setCreatingReference(false)} onSaved={refresh} />
      ) : null}
      {creatingClassification ? (
        <NewClassificationDialog
          open
          onClose={() => setCreatingClassification(false)}
          onSaved={refresh}
        />
      ) : null}
      {validating ? (
        <ValidationDialog
          key={validating.id}
          reference={validating}
          onClose={() => setValidating(null)}
          onSaved={refresh}
        />
      ) : null}
    </div>
  )
}
