import { format, parseISO } from 'date-fns'

/** DD-MM-YYYY, matching the format used throughout the requirement tables. */
export function fmtDate(value?: string | null, fallback = '—'): string {
  if (!value) return fallback
  try {
    return format(parseISO(value), 'dd-MM-yyyy')
  } catch {
    return value
  }
}

export function fmtDateTime(value?: string | null, fallback = '—'): string {
  if (!value) return fallback
  try {
    return format(parseISO(value), 'dd-MM-yyyy HH:mm')
  } catch {
    return value
  }
}

/** For <input type="date">, which needs an ISO yyyy-MM-dd value. */
export function toDateInput(value?: string | null): string {
  if (!value) return ''
  return value.slice(0, 10)
}

export function fmtCrore(value?: string | number | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = typeof value === 'string' ? parseFloat(value) : value
  if (Number.isNaN(n)) return '—'
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  })
}

export function fmtBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export const MEDIUM_LABELS: Record<string, string> = {
  PORTAL: 'Portal upload',
  EMAIL: 'Email',
  POST: 'Post',
  WHATSAPP: 'WhatsApp',
  HAND_DELIVERY: 'Hand delivery',
  COURIER: 'Courier',
  OTHER: 'Other',
}

export const MEDIUM_OPTIONS = Object.entries(MEDIUM_LABELS).map(
  ([value, label]) => ({ value, label }),
)

/** True for the files this viewer can draw, judged by name as much as type. */
export function isMapFile(fileName?: string | null, mime?: string | null) {
  return /\.(kmz|kml)$/i.test(fileName ?? '')
    || mime === 'application/vnd.google-earth.kmz'
    || mime === 'application/vnd.google-earth.kml+xml'
}
