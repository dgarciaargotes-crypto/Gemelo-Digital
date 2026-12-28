import { request } from '../assets/api'
import type {
  Classification,
  Evaluation,
  EvaluationList,
  EvaluationQuery,
  NewClassification,
  NewEvaluation,
  NewNormativeReference,
  NormativeReference,
  NormativeReferenceChanges,
  TimelineList,
  TimelineQuery,
  UnitTestCondition,
} from './types'

const API = '/api/v1'
const enc = encodeURIComponent

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) })
}

function patch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PATCH', body: JSON.stringify(body) })
}

export const evaluationsApi = {
  references: (signal?: AbortSignal) =>
    request<NormativeReference[]>(`${API}/normative-references`, {}, signal),
  createReference: (body: NewNormativeReference) =>
    post<NormativeReference>(`${API}/normative-references`, body),
  updateReference: (id: string, body: NormativeReferenceChanges) =>
    patch<NormativeReference>(`${API}/normative-references/${enc(id)}`, body),

  classifications: (signal?: AbortSignal) =>
    request<Classification[]>(`${API}/evaluation-classifications`, {}, signal),
  createClassification: (body: NewClassification) =>
    post<Classification>(`${API}/evaluation-classifications`, body),
  updateClassification: (
    id: string,
    body: { version: number; name?: string; status?: 'active' | 'inactive' },
  ) => patch<Classification>(`${API}/evaluation-classifications/${enc(id)}`, body),

  forExecution: (executionId: string, signal?: AbortSignal) =>
    request<Evaluation[]>(`${API}/test-executions/${enc(executionId)}/evaluations`, {}, signal),
  create: (executionId: string, body: NewEvaluation) =>
    post<Evaluation>(`${API}/test-executions/${enc(executionId)}/evaluations`, body),
  void: (id: string, reason: string, person: string) =>
    post<Evaluation>(`${API}/test-evaluations/${enc(id)}/void`, {
      reason,
      voided_by_name: person,
    }),
  correct: (id: string, reason: string, evaluation: NewEvaluation) =>
    post<Evaluation>(`${API}/test-evaluations/${enc(id)}/correct`, { reason, evaluation }),

  forAsset: (assetId: string, query: EvaluationQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (query.category) params.set('category', query.category)
    if (query.classification_id) params.set('classification_id', query.classification_id)
    if (query.source_kind) params.set('source_kind', query.source_kind)
    if (query.evaluator) params.set('evaluator', query.evaluator)
    if (query.date_from) params.set('date_from', query.date_from)
    if (query.date_to) params.set('date_to', query.date_to)
    if (query.include_voided) params.set('include_voided', 'true')
    params.set('page_size', '200')
    return request<EvaluationList>(
      `${API}/assets/${enc(assetId)}/test-evaluations?${params.toString()}`,
      {},
      signal,
    )
  },

  timeline: (assetId: string, query: TimelineQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (query.category) params.set('category', query.category)
    for (const kind of query.kinds ?? []) params.append('kind', kind)
    if (query.date_from) params.set('date_from', query.date_from)
    if (query.date_to) params.set('date_to', query.date_to)
    if (query.order) params.set('order', query.order)
    params.set('page_size', '500')
    return request<TimelineList>(
      `${API}/assets/${enc(assetId)}/test-timeline?${params.toString()}`,
      {},
      signal,
    )
  },
  /** Clasificación vigente de vibraciones y termografía de cada motor de la unidad. */
  unitConditions: (unitCode: string, signal?: AbortSignal) =>
    request<{ items: UnitTestCondition[] }>(
      `${API}/units/${enc(unitCode)}/test-conditions`,
      {},
      signal,
    ),
}
