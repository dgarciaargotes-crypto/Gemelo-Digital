import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type {
  Classification,
  Evaluation,
  NormativeReference,
  TimelineEvent,
} from '../../src/features/evaluations/types'
import { makeAsset, mockApi, renderApp } from './test-utils'

// Datos sintéticos de DEMOSTRACIÓN: no describen ningún motor, informe ni norma real.
const MOTOR = makeAsset({ id: 'm-1', name: 'Motor DEMO 1' })
const TYPE = {
  id: 't-1',
  code: 'DEMO_IR',
  name: 'Prueba DEMO',
  category: 'electrical' as const,
  modality: 'offline' as const,
}
const OBSERVATION: Classification = {
  id: 'c-1',
  code: 'OBSERVACION',
  name: 'Observación',
  description: 'Clasificación DEMO.',
  severity_order: 20,
  is_condition: true,
  status: 'active',
  row_version: 1,
}

function makeEvaluation(overrides: Partial<Evaluation> = {}): Evaluation {
  return {
    id: 'e-1',
    execution_id: 'x-1',
    asset_id: MOTOR.id,
    execution: {
      id: 'x-1',
      test_type: TYPE,
      executed_at: '2026-10-01T15:00:00Z',
      modality: 'offline',
      status: 'approved',
      revision_number: 1,
    },
    source_kind: 'engineer',
    classification: OBSERVATION,
    result: 'Resultado DEMO de la evaluación.',
    findings: 'Hallazgo DEMO.',
    observations: null,
    justification: 'Justificación DEMO.',
    recommendations: 'Recomendación DEMO.',
    evaluator_name: 'Ingeniera DEMO',
    evaluator_role: null,
    evaluated_at: '2026-10-02T15:00:00Z',
    reported_by_organization: null,
    source_document: null,
    source_locator: null,
    references: [
      {
        reference_id: 'r-1',
        organization: 'DEMO',
        code: 'DEMO-REF-1',
        title: 'Referencia DEMO',
        edition: null,
        year: null,
        validation_status: 'referencia_pendiente',
        clause: 'Tabla DEMO 3',
        note: null,
      },
    ],
    status: 'active',
    void_reason: null,
    voided_by_name: null,
    voided_at: null,
    replaces_id: null,
    replaced_by_id: null,
    created_by: 'demo-local',
    created_at: '2026-10-02T15:00:00Z',
    ...overrides,
  }
}

function makeEvent(overrides: Partial<TimelineEvent>): TimelineEvent {
  return {
    id: 'executed-x-1',
    occurred_at: '2026-10-01T15:00:00Z',
    kind: 'test_executed',
    execution_id: 'x-1',
    evaluation_id: null,
    test_type: TYPE,
    modality: 'offline',
    execution_status: 'approved',
    revision_number: 1,
    actor_name: 'Técnico DEMO',
    summary: null,
    classification: null,
    source_kind: null,
    details: null,
    ...overrides,
  }
}

describe('Historial técnico del motor', () => {
  it('ofrece todas las pruebas, las evaluaciones y el historial desde el menú de pruebas', async () => {
    mockApi({ assets: [MOTOR] })
    renderApp('/motores/m-1/pruebas')

    const nav = await screen.findByRole('navigation', { name: 'Historial técnico del motor' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/motores/m-1/pruebas/todas',
      '/motores/m-1/pruebas/evaluaciones',
      '/motores/m-1/pruebas/historial',
    ])
    // Las tres categorías del recorrido principal se conservan.
    const categories = screen.getByRole('navigation', { name: 'Categorías de pruebas' })
    expect(within(categories).getAllByRole('link')).toHaveLength(3)
  })

  it('«Todas las pruebas» filtra por tipo, categoría, fecha, estado y responsable', async () => {
    const fetchMock = mockApi({ assets: [MOTOR] })
    const user = userEvent.setup()
    renderApp('/motores/m-1/pruebas/todas')

    await screen.findByRole('heading', { level: 1, name: 'Motor DEMO 1' })
    for (const label of [
      /^Categoría/,
      /^Tipo de prueba/,
      /^Modalidad/,
      /^Estado/,
      /^Desde/,
      /^Hasta/,
      /^Responsable/,
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    await user.type(screen.getByLabelText(/^Responsable/), 'Ana')
    await user.type(screen.getByLabelText(/^Desde/), '2026-10-01')
    await screen.findByText('Sin pruebas registradas')
    const urls = fetchMock.mock.calls.map(([input]) => String(input))
    const filtered = urls.find(
      (url) => url.includes('responsible=Ana') && url.includes('date_from='),
    )
    expect(filtered).toBeDefined()
  })

  it('muestra cada evaluación con sus conceptos separados y su referencia normativa', async () => {
    mockApi({
      assets: [MOTOR],
      evaluations: [makeEvaluation()],
      classifications: [OBSERVATION],
    })
    renderApp('/motores/m-1/pruebas/evaluaciones')

    const list = await screen.findByRole('list', { name: 'Evaluaciones técnicas del motor' })
    const card = within(list).getAllByRole('listitem')[0]
    expect(within(card).getByText('Evaluación del ingeniero')).toBeInTheDocument()
    // La clasificación va escrita: el color nunca es el único indicio.
    expect(within(card).getByText('Observación')).toBeInTheDocument()
    for (const label of ['Resultado', 'Hallazgos', 'Justificación', 'Recomendaciones']) {
      expect(within(card).getByText(label)).toBeInTheDocument()
    }
    expect(within(card).getByText('Resultado DEMO de la evaluación.')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Prueba DEMO' })).toHaveAttribute(
      'href',
      '/inventario/m-1/pruebas/x-1',
    )
    // Una referencia sin edición se dice sin edición y sin validar.
    expect(within(card).getByText('DEMO-REF-1 (edición sin registrar)')).toBeInTheDocument()
    expect(within(card).getByText(/Tabla DEMO 3/)).toBeInTheDocument()
    expect(within(card).getByText(/Referencia pendiente de validar/)).toBeInTheDocument()
  })

  it('distingue la condición de un informe y conserva las evaluaciones anuladas', async () => {
    mockApi({
      assets: [MOTOR],
      evaluations: [
        makeEvaluation({
          id: 'e-2',
          source_kind: 'contractor_report',
          reported_by_organization: 'Contratista DEMO',
          classification: null,
          references: [],
          status: 'voided',
          void_reason: 'Motivo DEMO.',
          voided_by_name: 'Ing. DEMO',
          voided_at: '2026-10-03T15:00:00Z',
        }),
      ],
    })
    renderApp('/motores/m-1/pruebas/evaluaciones')

    const list = await screen.findByRole('list', { name: 'Evaluaciones técnicas del motor' })
    const card = within(list).getAllByRole('listitem')[0]
    expect(within(card).getByText('Condición declarada por el informe')).toBeInTheDocument()
    expect(within(card).getByText(/Informe de Contratista DEMO/)).toBeInTheDocument()
    expect(within(card).getByText('Sin clasificación')).toBeInTheDocument()
    expect(within(card).getByText('Anulada')).toBeInTheDocument()
    expect(within(card).getByText(/Motivo: Motivo DEMO\./)).toBeInTheDocument()
  })

  it('no inventa evaluaciones cuando no hay ninguna', async () => {
    mockApi({ assets: [MOTOR] })
    renderApp('/motores/m-1/pruebas/evaluaciones')
    expect(
      await screen.findByRole('heading', { name: 'Sin evaluaciones técnicas' }),
    ).toBeInTheDocument()
  })

  it('ordena el historial por día y enlaza cada hecho con su prueba', async () => {
    mockApi({
      assets: [MOTOR],
      timeline: [
        makeEvent({
          id: 'evaluation-e-1',
          occurred_at: '2026-10-02T15:00:00Z',
          kind: 'evaluation_registered',
          evaluation_id: 'e-1',
          actor_name: 'Ingeniera DEMO',
          summary: 'Resultado DEMO de la evaluación.',
          classification: OBSERVATION,
          source_kind: 'engineer',
        }),
        makeEvent({
          id: 'audit-2',
          occurred_at: '2026-10-01T18:00:00Z',
          kind: 'approved',
          actor_name: 'Revisor DEMO',
          details: { self_review: true },
        }),
        makeEvent({}),
      ],
    })
    const user = userEvent.setup()
    renderApp('/motores/m-1/pruebas/historial')

    expect(await screen.findByText('Evaluación técnica registrada')).toBeInTheDocument()
    expect(screen.getByText('Prueba aprobada')).toBeInTheDocument()
    expect(screen.getByText('Prueba realizada')).toBeInTheDocument()
    // Dos días distintos, cada uno con su encabezado.
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2)
    expect(screen.getByText(/Revisor DEMO · Autorrevisión/)).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: 'Prueba DEMO' })) {
      expect(link).toHaveAttribute('href', '/inventario/m-1/pruebas/x-1')
    }

    await user.selectOptions(screen.getByLabelText(/^Tipo de hecho/), 'evaluations')
    expect(await screen.findByText('Evaluación técnica registrada')).toBeInTheDocument()
    expect(screen.queryByText('Prueba realizada')).not.toBeInTheDocument()
  })
})

describe('Normas y clasificaciones', () => {
  const REFERENCE: NormativeReference = {
    id: 'r-1',
    organization: 'DEMO',
    code: 'DEMO-REF-1',
    title: 'Referencia DEMO',
    edition: null,
    year: null,
    test_category: 'electrical',
    scope: null,
    applicable_clause: null,
    source_document: null,
    validation_status: 'referencia_pendiente',
    validation_note: null,
    validated_by: null,
    validated_at: null,
    status: 'active',
    row_version: 1,
    created_at: '2026-10-01T15:00:00Z',
    updated_at: '2026-10-01T15:00:00Z',
  }

  it('muestra lo que falta de cada referencia en lugar de completarlo', async () => {
    mockApi({ references: [REFERENCE], classifications: [OBSERVATION] })
    renderApp('/configuracion/normas')

    const table = await screen.findByRole('table', { name: 'Referencias normativas' })
    const row = within(table).getByRole('row', { name: /DEMO-REF-1/ })
    expect(within(row).getByText('Sin registrar')).toBeInTheDocument()
    expect(within(row).getByText('Alcance sin registrar')).toBeInTheDocument()
    expect(within(row).getByText('Referencia pendiente de validar')).toBeInTheDocument()
    expect(
      screen.getByText('El catálogo no contiene límites ni criterios de aceptación'),
    ).toBeInTheDocument()

    const classifications = screen.getByRole('table', { name: 'Clasificaciones de evaluación' })
    expect(within(classifications).getByText('OBSERVACION')).toBeInTheDocument()
  })

  it('se abre desde Configuración', async () => {
    mockApi()
    renderApp('/configuracion')
    expect(
      await screen.findByRole('link', { name: 'Normas y clasificaciones de evaluación' }),
    ).toHaveAttribute('href', '/configuracion/normas')
  })
})
