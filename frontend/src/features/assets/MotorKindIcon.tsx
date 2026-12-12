import type { SVGProps } from 'react'

import { FanIcon, MotorIcon, PulverizerIcon, PumpIcon } from '../../components/icons/Icons'
import { motorKind } from './motorKind'

const ICONS = {
  bomba: PumpIcon,
  ventilador: FanIcon,
  pulverizador: PulverizerIcon,
  motor: MotorIcon,
} as const

/** Icono del equipo accionado. Decorativo: el nombre del motor ya dice qué es. */
export function MotorKindIcon({
  name,
  family,
  ...props
}: SVGProps<SVGSVGElement> & { name: string; family?: string | null }) {
  const kind = motorKind(name, family)
  const Icon = ICONS[kind]
  return <Icon data-kind={kind} {...props} />
}
