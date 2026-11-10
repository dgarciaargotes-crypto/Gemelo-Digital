import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { StatusPill } from '../../components/ui/StatusPill'
import { request } from '../assets/api'
import { useResource } from '../assets/useResource'
import { attributesApi } from '../attributes/api'
import { SOURCE_LABELS } from '../attributes/labels'
import { CATEGORY_LABELS, STATUS_LABELS, STATUS_TONES, formatDateTimeShort } from '../tests/labels'
import type { ExecutionStatus, TestCategory } from '../tests/types'
import styles from './Documents.module.css'

interface UsageBase {
  execution_id: string
  test_type: string
  category: TestCategory
  executed_at: string
  status: ExecutionStatus
  revision_number: number
}

interface DocumentTestUsages {
  evidence: (UsageBase & { role: string; evidence_status: string })[]
  measurements: (UsageBase & {
    parameter_code: string
    parameter_name: string
    raw_value: string
    unit: string | null
    phase: string | null
    measurement_point: string | null
    source_locator: string | null
    origin: string
    measurement_status: string
  })[]
  series: (UsageBase & {
    parameter_name: string
    point_count: number
    source_locator: string | null
    series_status: string
  })[]
}

const VERIFICATION: Record<string, string> = {
  pending: 'Pendiente de verificación',
  verified: 'Verificado',
  rejected: 'Rechazado',
}

/**
 * Información técnica tomada de un documento, organizada en tablas: datos de la
 * ficha técnica que lo citan como fuente y resultados de pruebas transcritos de él.
 * Los valores se registran con su fuente; la extracción automática (FR-08) solo
 * generará borradores para revisión.
 */
export function DocumentDataView({ assetId, documentId }: { assetId: string; documentId: string }) {
  const attributes = useResource((signal) => attributesApi.list(assetId, signal), `a|${assetId}`)
  const usages = useResource(
    (signal) =>
      request<DocumentTestUsages>(
        `/api/v1/documents/${encodeURIComponent(documentId)}/test-usages`,
        {},
        signal,
      ),
    `u|${documentId}`,
  )
  const [showAll, setShowAll] = useState(false)
  const cited = (attributes.data?.items ?? []).filter(
    (item) => item.current?.source_document?.id === documentId,
  )
  const measurements = (usages.data?.measurements ?? []).filter(
    (item) => showAll || item.measurement_status === 'active',
  )

  return (
    <div className={styles.dataView}>
      {attributes.error || usages.error ? (
        <Alert tone="error" title="No fue posible cargar los datos del documento">
          {attributes.error ?? usages.error}
        </Alert>
      ) : null}

      <Panel
        title="Datos técnicos tomados de este documento"
        description="Valores de la ficha técnica del motor que citan este documento como fuente."
        action={
          <Link className={styles.textAction} to={`/motores/${assetId}/documentacion`}>
            Registrar datos en la ficha técnica
          </Link>
        }
      >
        {cited.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th scope="col">Dato</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Fuente</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {cited.map(({ definition, current }) => (
                  <tr key={definition.id}>
                    <th scope="row">{definition.label}</th>
                    <td>
                      <strong>{String(current?.value ?? '')}</strong> {definition.unit ?? ''}
                      {current?.original_value ? (
                        <div className={styles.meta}>
                          Original: {current.original_value} {current.original_unit ?? ''}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {current ? SOURCE_LABELS[current.source_type] : ''}
                      <div className={styles.meta}>{current?.source_reference}</div>
                    </td>
                    <td>{current ? VERIFICATION[current.verification_status] : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.meta}>
            Ningún dato de la ficha técnica cita todavía este documento. Al registrar un dato de
            placa o técnico, elija este documento como fuente para que aparezca aquí.
          </p>
        )}
      </Panel>

      <Panel
        title="Resultados de pruebas tomados de este documento"
        description="Mediciones y series transcritas de este documento, y pruebas que lo citan como evidencia."
        action={
          usages.data?.measurements.some((item) => item.measurement_status !== 'active') ? (
            <Button variant="ghost" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Ocultar anuladas' : 'Mostrar anuladas'}
            </Button>
          ) : undefined
        }
      >
        {measurements.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th scope="col">Prueba</th>
                  <th scope="col">Parámetro</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Ubicación en el documento</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((item, index) => (
                  <tr key={`${item.execution_id}-${item.parameter_code}-${index}`}>
                    <td>
                      <Link
                        className={styles.textAction}
                        to={`/inventario/${assetId}/pruebas/${item.execution_id}`}
                      >
                        {item.test_type}
                      </Link>
                      <div className={styles.meta}>{formatDateTimeShort(item.executed_at)}</div>
                    </td>
                    <td>
                      {item.parameter_name}
                      <div className={styles.meta}>
                        {[item.phase && `Fase ${item.phase}`, item.measurement_point]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </td>
                    <td>
                      <strong>{item.raw_value}</strong>{' '}
                      {item.unit && item.unit !== '1' ? item.unit : ''}
                    </td>
                    <td>{item.source_locator ?? '—'}</td>
                    <td>
                      <StatusPill tone={STATUS_TONES[item.status]}>
                        {STATUS_LABELS[item.status]}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.meta}>No hay mediciones transcritas de este documento.</p>
        )}

        {usages.data?.series.length ? (
          <ul className={styles.usageList}>
            {usages.data.series.map((item, index) => (
              <li key={`s-${index}`}>
                Serie «{item.parameter_name}» ({item.point_count} puntos) en{' '}
                <Link
                  className={styles.textAction}
                  to={`/inventario/${assetId}/pruebas/${item.execution_id}`}
                >
                  {item.test_type}
                </Link>
                {item.source_locator ? ` · ${item.source_locator}` : ''}
              </li>
            ))}
          </ul>
        ) : null}

        {usages.data?.evidence.length ? (
          <>
            <h3 className={styles.subheading}>Citado como evidencia en</h3>
            <ul className={styles.usageList}>
              {usages.data.evidence.map((item, index) => (
                <li key={`e-${index}`}>
                  <Link
                    className={styles.textAction}
                    to={`/inventario/${assetId}/pruebas/${item.execution_id}`}
                  >
                    {item.test_type}
                  </Link>{' '}
                  · {CATEGORY_LABELS[item.category]} · {formatDateTimeShort(item.executed_at)} ·{' '}
                  {STATUS_LABELS[item.status]}
                  {item.evidence_status !== 'active' ? ' · evidencia retirada' : ''}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Panel>
    </div>
  )
}
