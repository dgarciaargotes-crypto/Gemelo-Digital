import { useId, type ReactNode, type SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function IconBase({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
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

export function HomeIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </IconBase>
  )
}

export function UnitIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="8" width="16" height="9" rx="2" />
      <path d="M8 8V5h8v3M8 17v3h8v-3M2 11v3M22 11v3" />
    </IconBase>
  )
}

export function InventoryIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 7.5 12 4l8 3.5v9L12 20l-8-3.5z" />
      <path d="m4 7.5 8 3.5 8-3.5M12 11v9" />
    </IconBase>
  )
}

export function DocumentIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </IconBase>
  )
}

/** Libro con marcador: normas técnicas. */
export function NormativeIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
      <path d="M9 7h6M9 10.5h6" />
    </IconBase>
  )
}

export function SettingsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="8" cy="18" r="2" />
    </IconBase>
  )
}

export function MenuIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </IconBase>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </IconBase>
  )
}

export function SunIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
    </IconBase>
  )
}

export function MoonIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
    </IconBase>
  )
}

export function MonitorIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </IconBase>
  )
}

export function RefreshIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M20 11a8 8 0 0 0-14.6-4.6L3 9" />
      <path d="M3 4v5h5" />
      <path d="M4 13a8 8 0 0 0 14.6 4.6L21 15" />
      <path d="M21 20v-5h-5" />
    </IconBase>
  )
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 12h16M14 6l6 6-6 6" />
    </IconBase>
  )
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M20 12H4M10 6l-6 6 6 6" />
    </IconBase>
  )
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m9 5 7 7-7 7" />
    </IconBase>
  )
}

export function SearchIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </IconBase>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m4 12.5 5 5L20 6.5" />
    </IconBase>
  )
}

export function InfoIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </IconBase>
  )
}

export function AlertIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </IconBase>
  )
}

export function ExternalLinkIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M14 4h6v6M20 4l-9 9" />
      <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
    </IconBase>
  )
}

export function SparkIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15a2 2 0 0 0-1.2-1.2L3.5 12 9 10.2A2 2 0 0 0 10.2 9z" />
      <path d="M19 3v3M17.5 4.5h3" />
    </IconBase>
  )
}

export function SendIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 12 20 4l-6 16-3-7z" />
      <path d="m11 13 9-9" />
    </IconBase>
  )
}

export function StopIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
    </IconBase>
  )
}

export function ExpandIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </IconBase>
  )
}

export function CollapseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7" />
    </IconBase>
  )
}

// --- Equipos accionados por los motores --------------------------------------------

/** Bomba centrífuga: voluta, rodete, descarga tangencial y base. */
export function PumpIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="10" cy="13" r="6" />
      <circle cx="10" cy="13" r="2" />
      <path d="M10 7h7.5V4H21v6h-3.5" />
      <path d="M4 21h12M7 19v2M13 19v2" />
    </IconBase>
  )
}

/** Ventilador: carcasa con tres aspas. */
export function FanIcon(props: IconProps) {
  const blade = 'M12 10.4c-.6-2.6.2-5.6 2.8-6.3 1.8-.5 2.8 1.2 1.7 2.8-1 1.5-2.6 2.6-3.6 4.1'
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="1.6" />
      <path d={blade} />
      <path d={blade} transform="rotate(120 12 12)" />
      <path d={blade} transform="rotate(240 12 12)" />
    </IconBase>
  )
}

/** Pulverizador de carbón: molino de bolas (tambor sobre apoyos con las bolas que muelen). */
export function PulverizerIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3" y="3.5" width="18" height="12.5" rx="3" />
      <path d="M.8 9.75H3M21 9.75h2.2M7 16v4.5M17 16v4.5M4.5 21h15" />
      <g fill="currentColor" stroke="none">
        <circle cx="7.8" cy="12.2" r="2.1" />
        <circle cx="12.4" cy="12.4" r="2.1" />
        <circle cx="16.6" cy="11.9" r="1.8" />
        <circle cx="10.2" cy="8.2" r="1.7" />
      </g>
    </IconBase>
  )
}

/** Motor eléctrico genérico: carcasa con aletas, eje y patas. */
export function MotorIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3" y="7" width="13" height="10" rx="2" />
      <path d="M7 7v10M10.5 7v10M16 12h5M5 17v3h9v-3" />
    </IconBase>
  )
}

/** Modelo 3D: cubo en perspectiva. */
export function CubeIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z" />
      <path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" />
    </IconBase>
  )
}

/** Transformador: dos devanados sobre un núcleo, con bornes arriba. */
export function TransformerIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M7 7V4M12 7V3M17 7V4" />
      <path d="M7.5 10.5a2 2 0 1 1 0 4a2 2 0 1 1 0 4" />
      <path d="M16.5 10.5a2 2 0 1 0 0 4a2 2 0 1 0 0 4" />
      <path d="M12 9.5v9" />
    </IconBase>
  )
}

/**
 * Base de los dibujos grandes de los recuadros: líneas gruesas y redondeadas en el color del
 * texto (currentColor), con pocas piezas para que se reconozcan de un vistazo. Decorativos.
 */
function LineIllustration({
  viewBox,
  children,
  ...props
}: IconProps & { viewBox: string; children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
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

/**
 * Transformador de potencia (pedido del usuario del 2026-12-26: estilo de líneas, con algo
 * de detalle): tres aisladores con faldones y borne, tanque conservador con su tubería,
 * cuba con radiadores corrugados a los lados, señal de riesgo eléctrico, base y ruedas.
 */
export function TransformerIllustration(props: IconProps) {
  return (
    <LineIllustration viewBox="0 0 104 104" {...props}>
      {/* Tanque conservador con mirilla de nivel y tubería a la tapa */}
      <rect x="66" y="8" width="30" height="12" rx="6" />
      <path d="M72 14h6" strokeWidth="2.2" />
      <path d="M88 20v18" />
      {/* Aisladores: borne, tres faldones y el cuello sobre la tapa */}
      {[24, 42, 60].map((x) => (
        <g key={`ais-${x}`}>
          <circle cx={x} cy="7" r="2.2" strokeWidth="2.2" />
          <path d={`M${x} 9.5v3.5`} />
          {[13, 19, 25].map((y) => (
            <path key={y} d={`M${x - 3.5} ${y}h7l2.5 6h-12z`} />
          ))}
          <path d={`M${x - 3} 31v7M${x + 3} 31v7`} />
        </g>
      ))}
      {/* Tapa y base */}
      <rect x="10" y="38" width="84" height="9" rx="4.5" />
      <rect x="10" y="82" width="84" height="9" rx="4.5" />
      {/* Cuba: bordes y radiadores corrugados a cada lado */}
      <path d="M17 47v35M87 47v35M33 47v35M71 47v35" />
      <path d="M22 51v27M27.5 51v27M76.5 51v27M82 51v27" strokeWidth="2.2" />
      {/* Señal de riesgo eléctrico y placa de datos */}
      <path d="M52 50.5 62 67.5h-20z" />
      <path d="m53.3 55.5-3 5.2h3.9l-3 5.2" strokeWidth="2.4" />
      <rect x="44" y="71" width="16" height="7" rx="1.5" strokeWidth="2.2" />
      {/* Ruedas */}
      <circle cx="24" cy="96" r="4" />
      <circle cx="80" cy="96" r="4" />
    </LineIllustration>
  )
}

/**
 * Motor de media tensión visto de lado, en el mismo estilo de líneas y con la forma del motor
 * del logo de la app: caja de bornes con prensaestopas, cáncamo, carcasa con aletas, tapa del
 * ventilador con rejilla, escudo con rodamiento, eje con chaveta y patas con pernos sobre la
 * base. Decorativo; no es un plano.
 */
export function MvMotorIllustration(props: IconProps) {
  return (
    <LineIllustration viewBox="0 0 120 100" {...props}>
      {/* Caja de bornes con tapa, prensaestopas y cable */}
      <rect x="45" y="16" width="24" height="14" rx="2.5" />
      <path d="M45 21h24" strokeWidth="2.2" />
      <path d="M45 22.5h-4v5h4M41 25h-6" strokeWidth="2.2" />
      {/* Cáncamo de izaje */}
      <circle cx="80" cy="21" r="3.6" strokeWidth="2.4" />
      <path d="M80 24.6V30" />
      {/* Tapa del ventilador con rejilla */}
      <rect x="11" y="38" width="15" height="30" rx="4.5" />
      <path d="M16 44v18M21 44v18" strokeWidth="2.2" />
      {/* Carcasa con aletas de enfriamiento */}
      <rect x="26" y="30" width="60" height="45" rx="7" />
      <path d="M37 38v29M46.5 38v29M56 38v29M65.5 38v29M75 38v29" />
      {/* Escudo, rodamiento y eje con chaveta */}
      <rect x="86" y="40" width="8" height="25" rx="2.5" />
      <path d="M94 46.5h3v12h-3" strokeWidth="2.2" />
      <rect x="97" y="48" width="16" height="9" rx="2.5" />
      <path d="M102 51.5h7" strokeWidth="2.2" />
      {/* Patas con pernos y base con anclajes */}
      <path d="M31 75v7h16v-7M65 75v7h16v-7" />
      <circle cx="39" cy="78.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="73" cy="78.5" r="1.4" fill="currentColor" stroke="none" />
      <rect x="18" y="82" width="76" height="9" rx="4.5" />
      <circle cx="24.5" cy="86.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="87.5" cy="86.5" r="1.4" fill="currentColor" stroke="none" />
    </LineIllustration>
  )
}

// --- Categorías de pruebas ------------------------------------------------------------

/** Contorno de un engranaje de `teeth` dientes, con los dientes algo más angostos arriba. */
function gearPath(cx: number, cy: number, rIn: number, rOut: number, teeth: number): string {
  const step = (2 * Math.PI) / teeth
  const at = (r: number, a: number) =>
    `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`
  let d = ''
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step - Math.PI / 2
    const base = step * 0.27
    const top = step * 0.17
    d += `${i === 0 ? 'M' : 'A'}${i === 0 ? '' : `${rIn} ${rIn} 0 0 1 `}${at(rIn, a - base)}`
    d += `L${at(rOut, a - top)}L${at(rOut, a + top)}L${at(rIn, a + base)}`
  }
  return `${d}A${rIn} ${rIn} 0 0 1 ${at(rIn, -Math.PI / 2 - step * 0.27)}Z`
}

const TEST_GEAR = gearPath(38, 50, 27, 36, 8)
/** Verde GECELCA (regla 45) para el aro y el símbolo de la prueba. */
const TEST_ACCENT = { color: 'var(--brand-green, #00a54e)' }

/**
 * Base de los iconos de las categorías de pruebas (pedido del usuario del 2026-12-26): un
 * engranaje en el color del texto, tapado a la derecha por un aro verde abierto abajo, y
 * dentro del aro el símbolo de la prueba (`children`, en verde). Decorativo.
 */
function TestCategoryArt({ children, ...props }: IconProps & { children: ReactNode }) {
  const id = `tc${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        {/* El aro tapa la mitad derecha del engranaje: ahí queda el fondo de la tarjeta. */}
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="#fff" />
          <circle cx="60" cy="52" r="31.5" fill="#000" />
        </mask>
      </defs>
      <path
        d={TEST_GEAR}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
        mask={`url(#${id})`}
      />
      <g
        style={TEST_ACCENT}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {/* Aro abierto abajo a la derecha */}
        <path d="M79.8 71.8A28 28 0 1 1 87 59.2" strokeWidth="4" />
        {children}
      </g>
    </svg>
  )
}

/** Pruebas eléctricas: rayo dentro del aro. */
export function ElectricalTestArt(props: IconProps) {
  return (
    <TestCategoryArt {...props}>
      <path d="M64.5 34 50 55h9.5L55.5 70l15-22H61z" fill="currentColor" strokeWidth="2.5" />
    </TestCategoryArt>
  )
}

/** Pruebas de vibraciones: onda de vibración y sus ejes dentro del aro. */
export function VibrationTestArt(props: IconProps) {
  return (
    <TestCategoryArt {...props}>
      <path d="M41 52h5l3.5-9 5 21 5-28 5 24 3.5-12 2 4H79" strokeWidth="3.6" />
      <path d="M44 66h32" strokeWidth="2.4" strokeDasharray="1 4.5" />
    </TestCategoryArt>
  )
}

/** Pruebas termográficas: termómetro con escala y ondas de calor dentro del aro. */
export function ThermalTestArt(props: IconProps) {
  return (
    <TestCategoryArt {...props}>
      <path d="M56 56.5V35a4 4 0 0 1 8 0v21.5a8 8 0 1 1-8 0z" strokeWidth="3.4" />
      <circle cx="60" cy="63" r="4.2" fill="currentColor" stroke="none" />
      <path d="M60 59V42" strokeWidth="3.4" />
      <path d="M68 38h4M68 44h4M68 50h4" strokeWidth="2.4" />
      <path d="M47 40c-2 2.5 2 4.5 0 7s2 4.5 0 7" strokeWidth="2.4" />
    </TestCategoryArt>
  )
}

// --- Opciones del motor -----------------------------------------------------------------

/** Fondo de la tarjeta: las piezas «de papel» se rellenan con él para recortar sobre el azul. */
const CARD_SURFACE = { fill: 'var(--color-surface, #ffffff)' }

/**
 * Base de los dibujos de las opciones del motor (pedido del usuario del 2026-12-26), de la
 * misma familia que los de las categorías de pruebas: formas rellenas en el color del texto
 * y detalles en verde GECELCA. Decorativos.
 */
function OptionArt({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      fill="none"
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

/** Documentación del motor: carpeta abierta con una hoja escrita asomando. */
export function DocumentationArt(props: IconProps) {
  return (
    <OptionArt {...props}>
      {/* Fondo de la carpeta con su pestaña */}
      <path
        d="M12 26a5 5 0 0 1 5-5h19l7 7h40a5 5 0 0 1 5 5v44H12z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
      />
      {/* Hoja con renglones */}
      <rect
        x="34"
        y="12"
        width="40"
        height="48"
        rx="4"
        style={{ ...CARD_SURFACE, ...TEST_ACCENT }}
        stroke="currentColor"
        strokeWidth="3.6"
      />
      <path
        d="M42 23h24M42 31h24M42 39h15"
        style={TEST_ACCENT}
        stroke="currentColor"
        strokeWidth="3.6"
      />
      {/* Tapa de la carpeta, separada de la hoja por el fondo de la tarjeta */}
      <path
        d="M8 46a4 4 0 0 1 4-4h76a4 4 0 0 1 4 4l-4.5 34a5 5 0 0 1-5 4.3H17.5a5 5 0 0 1-5-4.3z"
        fill="currentColor"
        style={{ stroke: 'var(--color-surface, #ffffff)' }}
        strokeWidth="3"
      />
      <path
        d="M40 62h20"
        style={CARD_SURFACE}
        stroke="var(--color-surface, #ffffff)"
        strokeWidth="4"
      />
    </OptionArt>
  )
}

/** Modelo 3D: cubo en perspectiva con la cara de arriba en verde. */
export function Model3dArt(props: IconProps) {
  const edge = { stroke: 'var(--color-surface, #ffffff)' }
  return (
    <OptionArt {...props}>
      <path
        d="M50 12 84 30 50 48 16 30z"
        style={{ ...TEST_ACCENT, ...edge }}
        fill="currentColor"
        strokeWidth="3"
      />
      <path d="M16 30 50 48v40L16 70z" style={edge} fill="currentColor" strokeWidth="3" />
      <path
        d="M84 30 50 48v40l34-18z"
        style={edge}
        fill="currentColor"
        fillOpacity="0.72"
        strokeWidth="3"
      />
    </OptionArt>
  )
}

// --- Menú lateral --------------------------------------------------------------------

/** Unidad de generación: edificio con chimenea y el número de la unidad, grande para leerse. */
export function PlantIcon({ number, ...props }: IconProps & { number: string }) {
  return (
    <IconBase {...props}>
      <path d="M15.5 7V2.5h3V7" />
      <rect x="2.5" y="7" width="19" height="14.5" rx="2" />
      <text
        x="12"
        y="19.2"
        textAnchor="middle"
        fontSize="12"
        fontWeight="800"
        fill="currentColor"
        stroke="none"
        fontFamily="Urbanist, sans-serif"
      >
        {number}
      </text>
    </IconBase>
  )
}

/** Carpeta: la documentación del motor es una carpeta (FR-13). */
export function FolderIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
      <path d="M3 10h18" />
    </IconBase>
  )
}

/**
 * Tuerca (engranaje de ocho dientes): configuración. El dibujo anterior, con rayos
 * sueltos, parecía un timón (pedido del usuario del 2026-12-30).
 */
export function GearIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M19.07 9.81 21.39 10v4l-2.32.19-.52 1.26 1.5 1.77-2.83 2.83-1.77-1.5-1.26.52L14 21.39h-4l-.19-2.32-1.26-.52-1.77 1.5-2.83-2.83 1.5-1.77-.52-1.26L2.61 14v-4l2.32-.19.52-1.26-1.5-1.77 2.83-2.83 1.77 1.5 1.26-.52L10 2.61h4l.19 2.32 1.26.52 1.77-1.5 2.83 2.83-1.5 1.77z" />
      <circle cx="12" cy="12" r="3.2" />
    </IconBase>
  )
}

/** Ocultar el menú (dos flechas hacia la izquierda). */
export function SidebarCollapseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />
    </IconBase>
  )
}

/** Mostrar el menú (dos flechas hacia la derecha). */
export function SidebarExpandIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 17 5-5-5-5M13 17l5-5-5-5" />
    </IconBase>
  )
}
