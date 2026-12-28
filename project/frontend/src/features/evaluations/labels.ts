import type { EvaluationSource, NormativeValidation, TimelineKind } from './types'

export const SOURCE_LABELS: Record<EvaluationSource, string> = {
  engineer: 'Evaluación del ingeniero',
  contractor_report: 'Condición declarada por el informe',
  rule: 'Condición calculada por regla',
}

export const SOURCE_HELP: Record<EvaluationSource, string> = {
  engineer: 'Juicio técnico de una persona de GECELCA sobre la prueba aprobada.',
  contractor_report:
    'Lo que declara el informe de la empresa que hizo la prueba, transcrito con cita del documento.',
  rule: 'Resultado de aplicar una regla aprobada. Aún no disponible.',
}

export const VALIDATION_LABELS: Record<NormativeValidation, string> = {
  referencia_pendiente: 'Referencia pendiente de validar',
  verificada: 'Verificada',
  aprobada_para_uso: 'Aprobada para uso',
  suspendida: 'Suspendida',
  obsoleta: 'Obsoleta',
}

export const TIMELINE_LABELS: Record<TimelineKind, string> = {
  test_executed: 'Prueba realizada',
  registered: 'Prueba registrada en la aplicación',
  revision_registered: 'Revisión de la prueba creada',
  submitted: 'Enviada a revisión',
  returned_to_draft: 'Devuelta a borrador',
  approved: 'Prueba aprobada',
  rejected: 'Prueba rechazada',
  superseded: 'Sustituida por una revisión',
  evaluation_registered: 'Evaluación técnica registrada',
  evaluation_voided: 'Evaluación técnica anulada',
}

/** Grupos de hechos para el filtro del historial cronológico. */
export const TIMELINE_GROUPS: { value: string; label: string; kinds: TimelineKind[] }[] = [
  { value: 'tests', label: 'Pruebas realizadas', kinds: ['test_executed'] },
  {
    value: 'states',
    label: 'Registro y estados de aprobación',
    kinds: [
      'registered',
      'revision_registered',
      'submitted',
      'returned_to_draft',
      'approved',
      'rejected',
      'superseded',
    ],
  },
  {
    value: 'evaluations',
    label: 'Evaluaciones técnicas',
    kinds: ['evaluation_registered', 'evaluation_voided'],
  },
]

export function referenceLabel(reference: {
  code: string
  edition: string | null
  year: number | null
}): string {
  const edition = reference.edition ?? (reference.year ? String(reference.year) : null)
  return edition ? `${reference.code} (${edition})` : `${reference.code} (edición sin registrar)`
}
