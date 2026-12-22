import type { ReactNode, SVGProps } from 'react'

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
 * Transformador de potencia en detalle, para recuadros grandes: cuba con
 * radiadores a los lados, tanque conservador arriba, tres aisladores de alta y
 * tres de baja tensión, y la base. Trazo en el color del texto (currentColor).
 */
export function TransformerIllustration(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {/* Tanque conservador y su tubería a la cuba */}
      <rect x="70" y="6" width="38" height="12" rx="6" />
      <path d="M78 18v10" />
      {/* Aisladores de alta tensión (con faldones) */}
      {[34, 48, 62].map((x) => (
        <g key={`at-${x}`}>
          <path d={`M${x} 30V12`} />
          <path d={`M${x - 5} 26h10M${x - 4} 21h8M${x - 3} 16h6`} />
          <circle cx={x} cy={10} r="2" />
        </g>
      ))}
      {/* Aisladores de baja tensión */}
      {[86, 94, 102].map((x) => (
        <g key={`bt-${x}`}>
          <path d={`M${x} 30v-6`} />
          <path d={`M${x - 3} 27h6`} />
        </g>
      ))}
      {/* Cuba */}
      <rect x="26" y="30" width="84" height="46" rx="3" />
      <path d="M26 38h84" />
      {/* Placa de datos */}
      <rect x="58" y="50" width="20" height="13" rx="1.5" />
      <path d="M61 55h14M61 59h10" />
      {/* Radiadores (aletas de enfriamiento) a la izquierda */}
      <path d="M26 42h-6M26 70h-6" />
      {[6, 10, 14, 18].map((x) => (
        <rect key={`r-${x}`} x={x - 1.5} y="40" width="3" height="32" rx="1.5" />
      ))}
      {/* Aletas en la cara frontal */}
      {[34, 40, 46, 88, 94, 100].map((x) => (
        <path key={`f-${x}`} d={`M${x} 44v26`} />
      ))}
      {/* Base y ruedas */}
      <path d="M22 80h92" />
      <circle cx="36" cy="86" r="4" />
      <circle cx="100" cy="86" r="4" />
    </svg>
  )
}

/**
 * Motor de media tensión visto de lado, con detalle: carcasa con aletas, caja de bornes con
 * prensaestopas, cáncamo, tapa del ventilador con rejilla, escudo y rodamiento, eje con
 * chaveta, placa de datos y patas sobre la base. Decorativo; no es un plano.
 */
export function MvMotorIllustration(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 160 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {/* Caja de bornes con tapa atornillada y prensaestopas del cable */}
      <rect x="60" y="10" width="30" height="18" rx="2" />
      <path d="M60 15h30" />
      <circle cx="64" cy="21.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="86" cy="21.5" r="1" fill="currentColor" stroke="none" />
      <path d="M90 17h5v7h-5M95 20.5h6" />
      {/* Cáncamo de izaje */}
      <circle cx="104" cy="19" r="4" />
      <path d="M104 23v5" />
      {/* Carcasa */}
      <rect x="38" y="28" width="76" height="46" rx="6" />
      {/* Aletas de enfriamiento (a lo largo del eje), sin pasar por la placa */}
      {[35, 41, 47, 53, 59, 65].map((y) => (
        <g key={`a-${y}`}>
          <path d={`M43 ${y}h20`} />
          <path d={`M89 ${y}h20`} />
        </g>
      ))}
      <path d="M67 35h18M67 65h18" />
      {/* Placa de datos */}
      <rect x="67" y="42" width="18" height="16" rx="1.5" />
      <path d="M70 47h12M70 51h12M70 55h8" />
      {/* Tapa del ventilador con rejilla (lado libre) */}
      <path d="M38 33h-12a8 8 0 0 0-8 8v20a8 8 0 0 0 8 8h12" />
      {[24, 29, 34].map((x) => (
        <path key={`g-${x}`} d={`M${x} 40v22`} />
      ))}
      {/* Escudo, alojamiento del rodamiento y eje con chaveta (lado acople) */}
      <rect x="114" y="34" width="7" height="34" rx="2" />
      <rect x="121" y="44" width="7" height="14" rx="2" />
      <rect x="128" y="47" width="22" height="8" rx="1.5" />
      <path d="M136 47v-2.5h8V47" />
      {/* Patas con pernos y base */}
      <path d="M46 74v8h16v-8M90 74v8h16v-8" />
      <circle cx="54" cy="78" r="1.6" />
      <circle cx="98" cy="78" r="1.6" />
      <path d="M30 86h100" />
    </svg>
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

/** Engranaje: configuración. */
export function GearIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.6M12 18.9v2.6M21.5 12h-2.6M5.1 12H2.5M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8M18.7 18.7l-1.8-1.8M7.1 7.1 5.3 5.3" />
      <circle cx="12" cy="12" r="6.9" />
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
