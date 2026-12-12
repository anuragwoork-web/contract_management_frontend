/**
 * The checks the server makes, made here first.
 *
 * These mirror `Email`, `Mobile` and `Km` in app/schemas/project.py, and the
 * messages are deliberately the same words. Catching it here saves a round
 * trip and keeps the message beside the box rather than in a toast; the
 * server still checks everything, because a browser is not a gatekeeper.
 *
 * All three treat empty as "not filled in yet", which is not an error —
 * almost nothing on the contract form is mandatory.
 */

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/
const MOBILE_SHAPE_RE = /^\+?[\d\s\-().]+$/

function blank(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === ''
}

/** Returns the problem with this email address, or null if there is none. */
export function emailProblem(value: unknown): string | null {
  if (blank(value)) return null
  return EMAIL_RE.test(String(value).trim())
    ? null
    : 'Not a valid email address. It should look like name@company.com'
}

/** Returns the problem with this mobile number, or null if there is none. */
export function mobileProblem(value: unknown): string | null {
  if (blank(value)) return null
  const text = String(value).trim()
  if (!MOBILE_SHAPE_RE.test(text)) {
    return 'Not a valid mobile number. Enter digits only, '
      + 'for example 9876543210 or +91 9876543210'
  }
  const digits = text.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) {
    return `Not a valid mobile number. It has ${digits.length} `
      + `digit${digits.length === 1 ? '' : 's'}; a mobile number has 10, `
      + 'or up to 15 with a country code'
  }
  return null
}

/** Returns the problem with this kilometre value, or null if there is none. */
export function kmProblem(value: unknown): string | null {
  if (blank(value)) return null
  const text = String(value).trim()
  const km = Number(text)
  if (!Number.isFinite(km)) {
    return `'${text}' is not a number. Chainage is in kilometres, `
      + 'for example 12.500'
  }
  if (km < 0) return 'Chainage cannot be negative'
  return null
}
