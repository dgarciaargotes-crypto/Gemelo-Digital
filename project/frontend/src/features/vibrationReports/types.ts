/** Informes de vibraciones («Informe básico» del software de vibraciones). */

/** Color con que el software pinta la celda; la aplicación no lo calcula. */
export type SoftwareAlarm = 'verde' | 'amarillo' | 'naranja' | 'rojo'

export interface VibrationPoint {
  /** «1H», «2V»… */
  codigo: string
  /** 1 y 2: motor; 3 y 4: equipo accionado. */
  punto: number
  direccion: 'H' | 'V' | 'A'
  descripcion: string
  parametro: string
  /** ISO con zona horaria. */
  fecha_hora: string | null
  /** Valor −2, valor −1 y última lectura. */
  valores: (number | null)[]
  alarmas: (SoftwareAlarm | null)[]
  unidad: string
  variacion_pct: number | null
}

export interface VibrationResult {
  id: string
  report_id: string
  report_base: string
  report_date: string | null
  source: 'pdf' | 'demo'
  machine_name: string
  page: number | null
  measured_at: string | null
  data: { puntos: VibrationPoint[]; espectros?: Record<string, VibrationSpectrum>; demo?: boolean }
  /** Puntos con espectro; los espectros solo llegan en el detalle de la lectura. */
  spectra: string[]
}

/** Espectro de un punto: amplitudes cada `paso_hz` desde `inicio_hz`. */
export interface VibrationSpectrum {
  magnitud: string
  unidad: string
  inicio_hz: number
  paso_hz: number
  amplitudes: number[]
}

export interface VibrationResultList {
  items: VibrationResult[]
  total: number
}

/** Placa y hallazgos del informe eléctrico más reciente del motor. */
export interface VibrationContext {
  placa: {
    potencia: number | null
    potencia_unidad: string | null
    rpm: number | null
    polos: number | null
    frecuencia_hz: number | null
    tension_v: number | null
    fabricante: string | null
  } | null
  fuente: {
    result_id: string
    report_id: string
    informe: string
    fecha_prueba: string | null
  } | null
  hallazgos: { clave: string; nombre: string; condicion: string | null }[]
  frecuencias: { clave: string; nombre: string; hz: number }[]
  norma: { referencia: string; estado: 'sin_criterio' | string; motivo: string }
  cimentacion: 'rigida' | 'flexible' | null
}
