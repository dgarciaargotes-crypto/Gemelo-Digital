import type { AssistantFocus } from './api'

/** Pregunta de análisis para lo que el usuario está viendo (motor o unidad). */
export function focusPrompt(
  focus: AssistantFocus | null,
): { label: string; prompt: string } | null {
  if (focus?.asset_id) {
    return {
      label: 'Analizar este motor',
      prompt:
        'Analiza en detalle el motor que estoy viendo: condición declarada en cada campaña, ' +
        'evolución de cada ensayo frente al histórico, resultados atípicos, contradicciones del ' +
        'informe y qué dicen las normas disponibles. Termina con una conclusión y recomendaciones.',
    }
  }
  if (focus?.unit_code) {
    return {
      label: 'Analizar esta unidad',
      prompt:
        'Analiza la unidad que estoy viendo: estado general de sus motores en la campaña más ' +
        'reciente, equipos en precaución o severo, los que empeoran frente a campañas anteriores y ' +
        'resultados atípicos, con apoyo en las normas. Termina con prioridades.',
    }
  }
  return null
}
