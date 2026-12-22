import type { ReactNode, SVGProps } from 'react'

import { motorKind, type MotorKind } from './motorKind'

type Props = SVGProps<SVGSVGElement>

/*
 * Dibujo del equipo acoplado a cada motor (bomba, ventilador o pulverizador) para los
 * recuadros de la página de la unidad. Pedido del usuario del 2026-12-22: más detalle
 * que el icono simple, pero solo el equipo acoplado, sin el motor. Es decorativo: el
 * nombre del motor dice qué es; no es un plano. Trazo y relleno en el color del texto
 * (currentColor), así toma el color del estado del recuadro.
 */

const BODY = { fill: 'currentColor', fillOpacity: 0.14 } as const
const THIN = { strokeWidth: 1.4 } as const

function Frame({ children, ...props }: Props & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  )
}

/** Bomba centrífuga: voluta con rodete, descarga hacia arriba, succión y patas. */
function Pump() {
  return (
    <>
      <path d="M3 34h9" strokeWidth="3.4" />
      <rect x="10" y="29" width="9" height="10" rx="1.5" {...BODY} />
      <path d="M40 19V7h11v20" {...BODY} />
      <path d="M37.5 6.5h16" strokeWidth="2.8" />
      <circle cx="36" cy="35" r="15" {...BODY} />
      <circle cx="36" cy="35" r="8.5" {...THIN} />
      {[0, 72, 144, 216, 288].map((angle) => (
        <path key={angle} d="M36 35q3 -1.4 4 -6" transform={`rotate(${angle} 36 35)`} {...THIN} />
      ))}
      <circle cx="36" cy="35" r="2" fill="currentColor" stroke="none" />
      <path d="M51 31h5M51 39h5M57 29v12" />
      <path d="M28 48l-2 8M44 48l2 8M21 57h30" />
    </>
  )
}

/** Ventilador centrífugo: caja en espiral con la salida hacia arriba y rodete de álabes. */
function Fan() {
  const blades = Array.from({ length: 10 }, (_, index) => index * 36)
  return (
    <>
      <path d="M33 5V21A15 15 0 0 0 18 36A17 17 0 0 0 52 36V5Z" {...BODY} />
      <path d="M30.5 5h24" strokeWidth="2.8" />
      <circle cx="33" cy="36" r="10" {...THIN} />
      {blades.map((angle) => (
        <path
          key={angle}
          d="M33 30q2 -1.8 2.4 -4.4"
          transform={`rotate(${angle} 33 36)`}
          {...THIN}
        />
      ))}
      <circle cx="33" cy="36" r="2.6" fill="currentColor" stroke="none" />
      <path d="M24 50l-2 7M45 50l2 7M17 57h37" />
    </>
  )
}

/** Pulverizador de carbón: molino de bolas (tambor con corona dentada, muñones y bolas). */
function Pulverizer() {
  const balls: [number, number, number][] = [
    [30, 42, 3],
    [37, 42.6, 3],
    [44, 42, 3],
    [33.5, 36.2, 2.6],
    [40.5, 36.2, 2.6],
  ]
  return (
    <>
      <path d="M13 27l-6 3v8l6 3M51 27l6 3v8l-6 3" />
      <path d="M7 38v19M57 38v19M4 57h56" />
      <rect x="13" y="17" width="38" height="33" rx="5" {...BODY} />
      <rect x="18" y="12" width="6" height="43" rx="1.5" {...BODY} />
      <g fill="currentColor" stroke="none">
        {balls.map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
    </>
  )
}

/** Motor sin equipo conocido: carcasa con aletas, caja de bornes, eje y patas. */
function Motor() {
  return (
    <>
      <rect x="9" y="22" width="38" height="26" rx="3" {...BODY} />
      <path d="M13 28h30M13 33h30M13 38h30M13 43h30" {...THIN} />
      <rect x="22" y="14" width="13" height="8" rx="1.5" {...BODY} />
      <path d="M47 35h10" strokeWidth="3.4" />
      <path d="M14 48v8M42 48v8M8 57h40" />
    </>
  )
}

const DRAWINGS: Record<MotorKind, () => ReactNode> = {
  bomba: Pump,
  ventilador: Fan,
  pulverizador: Pulverizer,
  motor: Motor,
}

// Desplazamiento que lleva el centro de cada dibujo al centro del círculo (32, 32),
// medido con getBBox en el navegador (pedido del usuario del 2026-12-22).
const CENTERING: Record<MotorKind, string> = {
  bomba: 'translate(2 0.25)',
  ventilador: 'translate(-3.75 1)',
  pulverizador: 'translate(0 -2.5)',
  motor: 'translate(-0.5 -3.5)',
}

/** Equipo acoplado al motor, deducido de la familia registrada o del nombre. */
export function CoupledEquipmentIllustration({
  name,
  family,
  ...props
}: Props & { name: string; family?: string | null }) {
  const kind = motorKind(name, family)
  const Drawing = DRAWINGS[kind]
  return (
    <Frame data-kind={kind} {...props}>
      <g transform={CENTERING[kind]}>
        <Drawing />
      </g>
    </Frame>
  )
}
