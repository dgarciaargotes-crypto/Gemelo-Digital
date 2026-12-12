export type MotorKind = 'bomba' | 'ventilador' | 'pulverizador' | 'motor'

const KIND_LABEL: Record<MotorKind, string> = {
  bomba: 'Bomba',
  ventilador: 'Ventilador',
  pulverizador: 'Pulverizador de carbón',
  motor: 'Motor',
}

function plain(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Equipo que acciona el motor, deducido de la familia registrada o, si falta, del nombre.
 * Solo elige el icono: no es un dato del motor ni se guarda.
 */
export function motorKind(name: string, family?: string | null): MotorKind {
  const text = `${plain(family)} ${plain(name)}`
  if (/\bbomba/.test(text)) return 'bomba'
  if (/\bventilador/.test(text)) return 'ventilador'
  if (/\b(pulverizador|molino)/.test(text)) return 'pulverizador'
  return 'motor'
}

export function motorKindLabel(kind: MotorKind): string {
  return KIND_LABEL[kind]
}
