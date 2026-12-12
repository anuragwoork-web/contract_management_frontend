/**
 * Turning an API rejection into something a person can act on.
 *
 * FastAPI answers a bad payload with a list of problems, each carrying the
 * path to the field it is about — ["body", "authority_email"], or
 * ["body", "chainages", 1, "start_km"]. We used to throw the messages away
 * and keep only the text, which is how "Input should be a valid decimal"
 * ended up on screen with eighty fields to guess between.
 *
 * Here that path becomes the label printed on the form, and the errors come
 * back keyed by field so the form can mark the boxes themselves.
 */

/** One problem, tied to the field it belongs to. */
export interface FieldProblem {
  /** Dotted path, e.g. "authority_email" or "chainages.1.start_km". */
  field: string
  /** What the form calls it. */
  label: string
  /** The message, with pydantic's framing removed. */
  message: string
}

export class ApiError extends Error {
  /** field -> message, ready to merge into a form's error state. */
  fields: Record<string, string>
  problems: FieldProblem[]
  status?: number

  constructor(message: string, problems: FieldProblem[] = [], status?: number) {
    super(message)
    this.name = 'ApiError'
    this.problems = problems
    this.status = status
    this.fields = Object.fromEntries(problems.map((p) => [p.field, p.message]))
  }
}

/**
 * What the forms call each field. Only the ones whose name would not survive
 * being un-snake-cased need an entry — the rest are handled below.
 */
const FIELD_LABELS: Record<string, string> = {
  name_detail: 'Name of project in detail',
  abbreviated_title: 'Abbreviated title',
  project_code: 'Project code',
  sector_id: 'Sector',
  contractor_id: 'Contractor',
  start_km: 'Starting Chainage (Km)',
  end_km: 'End Chainage (Km)',
  length_km: 'Length of the project (Km)',
  agency_rep_name: 'Authorized Representative',
  agency_rep_mobile: 'Mobile of Authorized Representative',
  agency_rep_email: 'Email of Authorized Representative',
  agency_address: 'Address of agency',
  zonal_railway: 'Zonal Railway / Division / Metro',
  authority_name: 'Name of Authority',
  authority_designation: 'Designation of Authority',
  authority_mobile: 'Mobile of Authority',
  authority_email: 'Email of Authority',
  sub_authority_name: 'Name of Sub Authority',
  sub_authority_designation: 'Designation of Sub Authority',
  sub_authority_mobile: 'Mobile of Sub Authority',
  sub_authority_email: 'Email of Sub Authority',
  st_officer_designation: 'Designation of S&T Officer',
  st_officer_mobile: 'Mobile of S&T Officer',
  st_officer_email: 'Email ID of S&T Officer',
  electrical_officer_designation: 'Designation of Electrical Officer',
  electrical_officer_mobile: 'Mobile of Electrical Officer',
  electrical_officer_email: 'Email ID of Electrical Officer',
  project_incharge_name: 'Name of Project Incharge',
  project_incharge_mobile: 'Mobile of Project Incharge',
  project_incharge_email: 'Email ID of Project Incharge',
  pmc_team_leader_name: 'Name of Team Leader of PMC',
  pmc_team_leader_mobile: 'Mobile of Team Leader of PMC',
  pmc_team_leader_email: 'Email ID of Team Leader of PMC',
  design_consultant_name: 'Name of Design Consultant',
  design_consultant_mobile: 'Mobile of Design Consultant',
  design_consultant_email: 'Email ID of Design Consultant',
  contract_type: 'Type of contract',
  contract_cost_crore: 'Contract cost (Cr)',
  loa_date: 'Date of LOA',
  agreement_date: 'Date of agreement',
  cmc_start_date: 'CMC start date',
  appointed_date: 'Appointed date',
  fmi1_days: 'FMI-1 (10% financial progress)',
  fmi2_days: 'FMI-2 (35% financial progress)',
  fmi3_days: 'FMI-3 (70% financial progress)',
  fmi4_days: 'Completion period',
  extended_completion_date: 'Extended completion date',
  provisional_completion_date: 'Provisional completion date',
  completion_certificate_date: 'Completion certificate date',
  authorized_rep_mobile: 'Mobile of Authorized Representative',
  full_name: 'Full name',
  username: 'Username',
  password: 'Password',
  email: 'Email',
}

/** Words that look wrong when merely capitalised. */
const ACRONYMS: Record<string, string> = {
  id: 'ID', km: 'Km', loa: 'LOA', pmc: 'PMC', cmc: 'CMC', st: 'S&T',
  url: 'URL', imap: 'IMAP', smtp: 'SMTP', cc: 'CC', ip: 'IP',
}

/** Last resort for a field with no entry above: contractor_id -> Contractor ID. */
function humanize(name: string): string {
  return name
    .split('_')
    .map((w) => ACRONYMS[w.toLowerCase()] ?? w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/**
 * The path as the form reads it. A list index becomes the row number a person
 * can count to on screen, which is one-based — ["chainages", 1, "start_km"]
 * is "Chainage row 2 — Starting Chainage (Km)".
 */
function labelFor(parts: (string | number)[]): string {
  const leaf = String(parts[parts.length - 1])
  const label = FIELD_LABELS[leaf] ?? humanize(leaf)

  const rowIndex = parts.findIndex((p) => typeof p === 'number')
  if (rowIndex > 0) {
    const listName = String(parts[rowIndex - 1])
    const singular = FIELD_LABELS[listName]
      ?? humanize(listName).replace(/s$/, '')
    const row = Number(parts[rowIndex]) + 1
    return parts.length > rowIndex + 1
      ? `${singular} row ${row} — ${label}`
      : `${singular} row ${row}`
  }
  return label
}

/**
 * The label for a dotted field key, for a form that keeps its own errors
 * under the same keys the API uses.
 */
export function fieldLabel(field: string): string {
  const parts = field.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p))
  return labelFor(parts)
}

/** Pydantic prefixes anything a validator raised; the prefix means nothing here. */
function cleanMessage(msg: string): string {
  return msg
    .replace(/^Value error,\s*/i, '')
    .replace(/^Assertion failed,\s*/i, '')
    .trim()
}

interface RawProblem { loc?: (string | number)[]; msg?: string; type?: string }

/**
 * Pull the field problems out of a FastAPI error body. `detail` is a string
 * for the errors we raise ourselves and a list for schema validation.
 */
export function problemsFrom(detail: unknown): FieldProblem[] {
  if (!Array.isArray(detail)) return []
  return detail.flatMap((raw: RawProblem) => {
    if (!raw || typeof raw !== 'object' || !raw.msg) return []
    // The first element says where the payload came from (body / query /
    // path) and is never a field name.
    const parts = (raw.loc ?? []).filter(
      (p, i) => !(i === 0 && ['body', 'query', 'path', 'header'].includes(String(p))),
    )
    if (!parts.length) return [{ field: '', label: '', message: cleanMessage(raw.msg) }]
    return [{
      field: parts.join('.'),
      label: labelFor(parts),
      message: cleanMessage(raw.msg),
    }]
  })
}

/**
 * The one line that goes in the toast. Three problems named is about as much
 * as anyone reads standing up; the rest are on the fields themselves.
 */
export function summarise(problems: FieldProblem[]): string {
  if (!problems.length) return 'Something went wrong'
  const named = problems.filter((p) => p.label)
  if (!named.length) return problems[0].message

  const shown = named.slice(0, 3).map((p) => `${p.label}: ${p.message}`)
  const rest = named.length - shown.length
  return shown.join(' · ') + (rest > 0 ? ` · and ${rest} more` : '')
}
