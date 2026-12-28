export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

export function formatLongDate(value: Date = new Date()): string {
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(value)
}

export function formatUnitTitle(code: string): string {
  return `Unidad ${code.replace(/^U/i, '')}`
}
