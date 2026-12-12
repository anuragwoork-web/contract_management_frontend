import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, ArrowRight, Building2, CalendarClock, CheckCircle2, FileText,
  Loader2, Plus, Save, Trash2, Users,
} from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import toast from 'react-hot-toast'
import {
  contractorApi, documentApi, projectApi, sectorApi, type UploadPayload,
} from '@/api/endpoints'
import {
  Field, PageHeader, PageLoader, ProgressBar, Spinner, Stepper,
} from '@/components/ui'
import { UploadRowList, newRow, type UploadRow } from '@/components/UploadRows'
import { usePermission } from '@/store/auth'
import { toDateInput } from '@/utils/format'
import { emailProblem, kmProblem, mobileProblem } from '@/utils/validate'
import { ApiError, fieldLabel } from '@/utils/errors'
import type { Chainage, ProjectForm } from '@/types'

/** A contract covers at least one stretch, so the form starts with one row. */
const BLANK_CHAINAGE: Chainage = { start_km: '', end_km: '', length_km: '' }

const EMPTY: ProjectForm = {
  name_detail: '', abbreviated_title: '', project_code: '',
  chainages: [{ ...BLANK_CHAINAGE }],
  agency_rep_name: '', agency_rep_mobile: '', agency_rep_email: '',
  zonal_railway: '', authority_name: '', authority_designation: '',
  authority_mobile: '', authority_email: '',
  sub_authority_name: '', sub_authority_designation: '',
  sub_authority_mobile: '', sub_authority_email: '',
  st_officer_designation: '', st_officer_mobile: '', st_officer_email: '',
  electrical_officer_designation: '', electrical_officer_mobile: '',
  electrical_officer_email: '',
  project_incharge_name: '', project_incharge_mobile: '',
  project_incharge_email: '',
  pmc_team_leader_name: '', pmc_team_leader_mobile: '', pmc_team_leader_email: '',
  design_consultant_name: '', design_consultant_mobile: '',
  design_consultant_email: '',
  contract_type: null, contract_cost_crore: '',
  loa_date: '', agreement_date: '', cmc_start_date: '', appointed_date: '',
  fmi1_days: null, fmi2_days: null, fmi3_days: null, fmi4_days: null,
  extended_completion_date: '', provisional_completion_date: '',
  completion_certificate_date: '', status: 'ACTIVE', remarks: '',
  sector_id: 0, contractor_id: null,
}

/**
 * The people a contract is run by, beyond the Authority itself. Each is the
 * same shape — a designation or a name, a mobile and an email — so they are
 * described once here rather than written out five times.
 */
const CONTACTS = [
  {
    key: 'st', short: 'S&T Officer', hint: 'viz. CSTE / Con',
    firstLabel: 'Designation of S&T Officer', placeholder: 'CSTE/Con',
    firstKey: 'st_officer_designation',
    mobileKey: 'st_officer_mobile', emailKey: 'st_officer_email',
  },
  {
    key: 'elec', short: 'Electrical Officer', hint: 'viz. CEE / Con',
    firstLabel: 'Designation of Electrical Officer', placeholder: 'CEE/Con',
    firstKey: 'electrical_officer_designation',
    mobileKey: 'electrical_officer_mobile', emailKey: 'electrical_officer_email',
  },
  {
    key: 'incharge', short: 'Project Incharge', hint: 'Of the agency',
    firstLabel: 'Name of Project Incharge of Agency', placeholder: '',
    firstKey: 'project_incharge_name',
    mobileKey: 'project_incharge_mobile', emailKey: 'project_incharge_email',
  },
  {
    key: 'pmc', short: 'Team Leader of PMC', hint: '',
    firstLabel: 'Name of Team Leader of PMC', placeholder: '',
    firstKey: 'pmc_team_leader_name',
    mobileKey: 'pmc_team_leader_mobile', emailKey: 'pmc_team_leader_email',
  },
  {
    key: 'design', short: 'Design Consultant', hint: '',
    firstLabel: 'Name of Design Consultant / Representative', placeholder: '',
    firstKey: 'design_consultant_name',
    mobileKey: 'design_consultant_mobile', emailKey: 'design_consultant_email',
  },
] as const

/** Appointed date + completion period, previewed live like the requirement row. */
function addDays(dateStr: string | null | undefined, days: number | null | undefined) {
  if (!dateStr || !days) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  d.setDate(d.getDate() + Number(days))
  return d.toLocaleDateString('en-GB').replace(/\//g, '-')
}

/**
 * The wizard's steps.
 *
 * A contract form asks for something like eighty fields. As one column it is
 * a wall nobody reads; split at the seams the work already has — what is
 * being built, who runs it, what it costs and when, and the paperwork — each
 * screen is a question someone can actually answer in one sitting.
 */
const STEPS = [
  { key: 'project',  label: 'Project',   hint: 'Scope and location', icon: FileText },
  { key: 'people',   label: 'People',    hint: 'Authority and officers', icon: Users },
  { key: 'contract', label: 'Contract',  hint: 'Cost and programme', icon: CalendarClock },
  { key: 'documents', label: 'Documents', hint: 'LOA and agreement', icon: Building2 },
] as const

/** Every email box on the form, so they are all checked the same way. */
const EMAIL_FIELDS = [
  'agency_rep_email', 'authority_email', 'sub_authority_email',
  ...CONTACTS.map((c) => c.emailKey),
] as const

/** Likewise every mobile. */
const MOBILE_FIELDS = [
  'agency_rep_mobile', 'authority_mobile', 'sub_authority_mobile',
  ...CONTACTS.map((c) => c.mobileKey),
] as const

/**
 * The fields each step owns, so a validation error can send the user back.
 * Matched as prefixes, so "chainages.1.start_km" belongs to step 0 without
 * every row having to be listed.
 */
const STEP_FIELDS: Record<number, string[]> = {
  0: ['name_detail', 'abbreviated_title', 'project_code', 'sector_id',
      'contractor_id', 'chainages'],
  1: ['agency_rep_', 'authority_', 'sub_authority_', 'zonal_railway',
      ...CONTACTS.flatMap((c) => [c.firstKey, c.mobileKey, c.emailKey])],
  2: ['contract_cost_crore', 'contract_type', 'loa_date', 'agreement_date',
      'cmc_start_date', 'appointed_date', 'status', 'fmi1_days', 'fmi2_days',
      'fmi3_days', 'fmi4_days', 'extended_completion_date',
      'provisional_completion_date', 'completion_certificate_date'],
  3: [],
}

/**
 * One panel of the wizard. It is a plain card with a heading — the step's
 * number already lives in the progress bar above, so repeating it here would
 * only say the same thing twice.
 */
function StepPanel({
  title, description, icon: Icon, children,
}: {
  title: string; description?: string
  icon?: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <motion.section
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -12 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="card overflow-hidden"
    >
      <header className="flex items-start gap-3.5 px-6 py-5
                         border-b hairline border-b-[1px]">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-600
                          grid place-items-center shrink-0
                          ring-1 ring-brand-500/10">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          {description && (
            <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </header>
      <div className="p-6">{children}</div>
    </motion.section>
  )
}

export default function ProjectFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  // Set when the user pressed "Add Project" with a sector / contractor filter
  // active on the listing page.
  const presetSector = searchParams.get('sector') ?? ''
  const presetContractorId = searchParams.get('contractor_id') ?? ''
  const queryClient = useQueryClient()
  const { isAdminSide } = usePermission()

  const [form, setForm] = useState<ProjectForm>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [uploadStage, setUploadStage] = useState('')

  /**
   * Which step is on screen. Editing an existing contract opens on the last
   * step touched rather than step one — an edit is usually a single
   * correction, not a re-run of the whole form.
   */
  const [step, setStep] = useState(0)
  const lastStep = STEPS.length - 1

  /* Move the user to the first step that has an error, so a failed save does
     not leave them staring at a step where everything looks fine. */
  function stepOfFirstError(errs: Record<string, string>) {
    const bad = Object.keys(errs)
    for (let i = 0; i < STEPS.length; i++) {
      if (STEP_FIELDS[i].some((f) => bad.some((b) => b === f || b.startsWith(f)))) {
        return i
      }
    }
    return step
  }

  // Section 1 fixed uploads.
  const [workOrder, setWorkOrder] = useState<UploadRow[]>([])
  const [loaFiles, setLoaFiles] = useState<UploadRow[]>([])
  const [agreements, setAgreements] = useState<UploadRow[]>([])
  // Section 2 dynamic uploads.

  const { data: sectors } = useQuery({
    queryKey: ['sectors'], queryFn: () => sectorApi.list(),
  })
  const { data: contractors } = useQuery({
    queryKey: ['contractors'], queryFn: () => contractorApi.list(),
    enabled: isAdminSide,
  })
  const { data: existing, isLoading } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectApi.get(Number(id)),
    enabled: isEdit,
  })

  useEffect(() => {
    if (existing) {
      setForm({
        ...EMPTY,
        ...existing,
        contract_cost_crore: existing.contract_cost_crore ?? '',
        loa_date: toDateInput(existing.loa_date),
        agreement_date: toDateInput(existing.agreement_date),
        cmc_start_date: toDateInput(existing.cmc_start_date),
        appointed_date: toDateInput(existing.appointed_date),
        extended_completion_date: toDateInput(existing.extended_completion_date),
        provisional_completion_date: toDateInput(existing.provisional_completion_date),
        completion_certificate_date: toDateInput(existing.completion_certificate_date),
        contractor_id: existing.contractor_id,
      })
    }
  }, [existing])

  // Default the sector once the list arrives, for a new project: honour the
  // sector the user was filtering by, and only fall back to the first one.
  useEffect(() => {
    if (!isEdit && sectors?.length && !form.sector_id) {
      const preset = presetSector
        ? sectors.find((s) => s.slug === presetSector)
        : undefined
      setForm((f) => ({ ...f, sector_id: (preset ?? sectors[0]).id }))
    }
  }, [sectors, isEdit, form.sector_id, presetSector])

  // Same for the contractor an admin was filtering by.
  useEffect(() => {
    if (!isEdit && isAdminSide && presetContractorId && !form.contractor_id) {
      setForm((f) => ({ ...f, contractor_id: Number(presetContractorId) }))
    }
  }, [isEdit, isAdminSide, presetContractorId, form.contractor_id])

  const set = <K extends keyof ProjectForm>(key: K, value: ProjectForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => {
      if (!e[key as string]) return e
      const next = { ...e }
      delete next[key as string]
      return next
    })
  }

  /* ------------------------------------------------------ chainages */
  const chainages = form.chainages ?? []

  function setChainage(index: number, key: keyof Chainage, value: string) {
    const rows = chainages.map((r, i) => i === index ? { ...r, [key]: value } : r)
    const row = rows[index]
    // The length is end minus start, filled in as the two are typed. It stays
    // editable because a stretch measured on the ground can differ from the
    // chainage difference — so only overwrite what this edit implies.
    if (key === 'start_km' || key === 'end_km') {
      const a = parseFloat(String(row.start_km ?? ''))
      const b = parseFloat(String(row.end_km ?? ''))
      if (Number.isFinite(a) && Number.isFinite(b)) {
        rows[index] = { ...row, length_km: String(Math.abs(
          Math.round((b - a) * 1000) / 1000)) }
      }
    }
    setForm((f) => ({ ...f, chainages: rows }))
    // Same as `set`: correcting the box clears what was said about it.
    setErrors((e) => {
      const errorKey = `chainages.${index}.${key}`
      if (!e[errorKey]) return e
      const next = { ...e }
      delete next[errorKey]
      return next
    })
  }

  function addChainage() {
    setForm((f) => ({ ...f, chainages: [...(f.chainages ?? []), { ...BLANK_CHAINAGE }] }))
  }

  function removeChainage(index: number) {
    setForm((f) => {
      const rows = (f.chainages ?? []).filter((_, i) => i !== index)
      return { ...f, chainages: rows.length ? rows : [{ ...BLANK_CHAINAGE }] }
    })
  }

  /** The sum of the stretches, shown beside the heading. */
  const totalLength = useMemo(() => {
    const values = chainages
      .map((r) => parseFloat(String(r.length_km ?? '')))
      .filter((n) => Number.isFinite(n))
    if (!values.length) return null
    return Math.round(values.reduce((a, b) => a + b, 0) * 1000) / 1000
  }, [chainages])

  const scheduledCompletion = useMemo(
    () => addDays(form.appointed_date, form.fmi4_days),
    [form.appointed_date, form.fmi4_days],
  )

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (!form.name_detail.trim()) e.name_detail = 'Required'
    if (!form.abbreviated_title.trim()) e.abbreviated_title = 'Required'
    // The agency is the contractor; the server fills the name in.
    if (!form.sector_id) e.sector_id = 'Choose a sector'
    if (isAdminSide && !isEdit && !form.contractor_id) {
      e.contractor_id = 'Choose the contractor this project belongs to'
    }

    /*
     * Everything below is optional — an empty box is a fact nobody has to
     * hand, not a mistake. What is checked is a box someone did fill in:
     * a contact number that could not be dialled or an address that could
     * not be written to is worse than a blank, because it looks answered.
     */
    for (const key of EMAIL_FIELDS) {
      const problem = emailProblem(form[key])
      if (problem) e[key] = problem
    }
    for (const key of MOBILE_FIELDS) {
      const problem = mobileProblem(form[key])
      if (problem) e[key] = problem
    }
    chainages.forEach((row, i) => {
      for (const key of ['start_km', 'end_km', 'length_km'] as const) {
        const problem = kmProblem(row[key])
        if (problem) e[`chainages.${i}.${key}`] = problem
      }
    })
    const order: [keyof ProjectForm, keyof ProjectForm, string][] = [
      ['fmi1_days', 'fmi2_days', 'FMI-2 must be later than FMI-1'],
      ['fmi2_days', 'fmi3_days', 'FMI-3 must be later than FMI-2'],
      ['fmi3_days', 'fmi4_days', 'Completion period must be later than FMI-3'],
    ]
    for (const [a, b, message] of order) {
      const av = form[a] as number | null
      const bv = form[b] as number | null
      if (av && bv && bv <= av) e[b as string] = message
    }
    setErrors(e)
    if (Object.keys(e).length) {
      toast.error('Please correct the highlighted fields')
      // Jump to the step that holds the problem before scrolling to it —
      // otherwise the offending field is on a panel that is not rendered.
      setStep(stepOfFirstError(e))
      setTimeout(() => {
        document.querySelector('[data-error="true"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 80)
    }
    return Object.keys(e).length === 0
  }

  /** Uploads every populated row; a failure names the row that broke. */
  async function uploadAll(projectId: number) {
    const jobs: { row: UploadRow; payload: Omit<UploadPayload, 'file'> & { file: File } }[] = []
    const push = (rows: UploadRow[], folder_key: string) => {
      rows.forEach((row) => {
        if (!row.file) return
        jobs.push({
          row,
          payload: {
            file: row.file,
            title: row.title || row.file.name,
            folder_key,
            save_to_vector: row.saveToVector,
            medium: row.medium,
            medium_reference: row.mediumReference,
          },
        })
      })
    }
    push(workOrder, 'work_order')
    push(loaFiles, 'loa')
    push(agreements, 'contract_agreement')

    let done = 0
    for (const job of jobs) {
      setUploadStage(`Uploading ${++done} of ${jobs.length}: ${job.payload.title}`)
      try {
        await documentApi.upload(projectId, job.payload)
      } catch (err) {
        throw new Error(
          `"${job.payload.title}" failed to upload: ` +
          (err instanceof Error ? err.message : 'unknown error'),
        )
      }
    }
    setUploadStage('')
    return jobs.length
  }

  const mutation = useMutation({
    async mutationFn() {
      const payload: ProjectForm = {
        ...form,
        // Chainage is not mandatory. The form always shows one row so there
        // is something to type into, and an untouched row is not a stretch —
        // it is dropped here rather than sent as three empty strings for the
        // server to reject.
        chainages: chainages
          .map((r) => ({
            start_km: r.start_km === '' ? null : r.start_km,
            end_km: r.end_km === '' ? null : r.end_km,
            length_km: r.length_km === '' ? null : r.length_km,
          }))
          .filter((r) => r.start_km !== null || r.end_km !== null
                      || r.length_km !== null),
        contract_cost_crore: form.contract_cost_crore === ''
          ? null : form.contract_cost_crore,
        // The API rejects empty strings for optional dates.
        loa_date: form.loa_date || null,
        agreement_date: form.agreement_date || null,
        cmc_start_date: form.cmc_start_date || null,
        appointed_date: form.appointed_date || null,
        extended_completion_date: form.extended_completion_date || null,
        provisional_completion_date: form.provisional_completion_date || null,
        completion_certificate_date: form.completion_certificate_date || null,
        contractor_id: isAdminSide ? form.contractor_id : undefined,
      }

      const project = isEdit
        ? await projectApi.update(Number(id), payload)
        : await projectApi.create(payload)

      const uploaded = await uploadAll(project.id)
      return { project, uploaded }
    },
    onSuccess({ project, uploaded }) {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      queryClient.invalidateQueries({ queryKey: ['project', String(project.id)] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(
        uploaded > 0
          ? `Project saved with ${uploaded} document${uploaded === 1 ? '' : 's'}`
          : 'Project saved',
      )
      navigate(`/projects/${project.id}`)
    },
    onError(err: Error) {
      setUploadStage('')
      // The client checks what it can, but the server has the last word — and
      // when it rejects a field, put the reason on that field rather than
      // only in a toast that scrolls away.
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(err.fields)
        setStep(stepOfFirstError(err.fields))
        setTimeout(() => {
          document.querySelector('[data-error="true"]')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 80)
        return  // the interceptor has already shown the toast
      }
      toast.error(err.message)
    },
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (validate()) mutation.mutate()
  }

  if (isEdit && isLoading) return <PageLoader label="Loading project" />

  const busy = mutation.isPending

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-6xl pb-24">
      <PageHeader
        eyebrow={isEdit ? 'Edit contract' : 'New contract'}
        title={isEdit ? 'Edit Project Contract' : 'New Project Contract'}
        subtitle={
          isEdit
            ? existing?.abbreviated_title
            : 'Fill the contract details, then attach the contract documents.'
        }
        actions={
          <button
            type="button" className="btn-secondary"
            onClick={() => navigate(-1)} disabled={busy}
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        }
      />

      {/* Progress. The bar restates the stepper for a narrow screen, where
          the step labels are scrolled out of view. */}
      <div className="card p-5">
        <Stepper
          steps={STEPS}
          current={step}
          onStep={(i) => setStep(i)}
        />
        <div className="mt-4 sm:hidden">
          <ProgressBar
            value={step + 1} max={STEPS.length} size="sm"
            label={`Step ${step + 1} of ${STEPS.length}`}
          />
          <p className="text-2xs text-ink-muted mt-1.5">
            Step {step + 1} of {STEPS.length} · {STEPS[step].label}
          </p>
        </div>
      </div>

      {busy && uploadStage && (
        <div className="card px-4 py-3.5 flex items-center gap-3 !bg-brand-50">
          <Loader2 className="w-4 h-4 animate-spin text-brand-600 shrink-0" />
          <p className="text-sm text-brand-800 font-medium">{uploadStage}</p>
        </div>
      )}

      {/* Errors elsewhere in the form would otherwise be invisible from here. */}
      {Object.keys(errors).length > 0 && (
        <div className="card px-4 py-3.5 flex items-start gap-3 !bg-rose-50">
          <div className="w-5 h-5 rounded-full bg-rose-100 text-rose-600
                          grid place-items-center shrink-0 mt-px text-2xs
                          font-bold">
            !
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-rose-800">
              {Object.keys(errors).length} field
              {Object.keys(errors).length === 1 ? ' needs' : 's need'} attention
            </p>
            {/* Named, not counted. A wizard hides most of the form, so a
                count alone leaves the user opening steps to hunt for it. */}
            <ul className="text-xs text-rose-700 mt-1 space-y-0.5">
              {Object.entries(errors).map(([key, message]) => (
                <li key={key}>
                  <span className="font-medium">{fieldLabel(key)}</span>
                  {' — '}{message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
      {step === 0 && (
      <div key="step-project">
      <StepPanel
        title="Project Details"
        description="As mentioned in the LOA / Contract Agreement."
        icon={FileText}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Name of project in detail"
            hint="Exactly as mentioned in the LOA / Agreement"
            required error={errors.name_detail} className="md:col-span-2"
          >
            <textarea
              className="input min-h-[80px]" rows={3}
              data-error={Boolean(errors.name_detail)}
              value={form.name_detail}
              onChange={(e) => set('name_detail', e.target.value)}
            />
          </Field>

          <Field
            label="Abbreviated Project Title" required
            hint="viz. Jamner Pachora doubling project, Supaul-Araria New line project"
            error={errors.abbreviated_title}
          >
            <input
              className="input" value={form.abbreviated_title}
              data-error={Boolean(errors.abbreviated_title)}
              onChange={(e) => set('abbreviated_title', e.target.value)}
            />
          </Field>

          <Field label="Project code" hint="Your internal reference (optional)">
            <input
              className="input" value={form.project_code ?? ''}
              onChange={(e) => set('project_code', e.target.value)}
            />
          </Field>

          <Field label="Sector" required error={errors.sector_id}>
            <select
              className="input" value={form.sector_id || ''}
              data-error={Boolean(errors.sector_id)}
              onChange={(e) => set('sector_id', Number(e.target.value))}
            >
              <option value="">Select a sector…</option>
              {sectors?.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>

          {isAdminSide && (
            <Field
              label="Contractor" required error={errors.contractor_id}
              hint="Admins may create a project on behalf of a contractor"
            >
              <select
                className="input" value={form.contractor_id ?? ''}
                disabled={isEdit}
                data-error={Boolean(errors.contractor_id)}
                onChange={(e) => set('contractor_id', Number(e.target.value) || null)}
              >
                <option value="">Select a contractor…</option>
                {contractors?.items.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
          )}

          {/* --- Chainage: one row per stretch the contract covers ------- */}
          <div className="md:col-span-2 border-t hairline border-t-[1px] pt-5 mt-1">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="section-title">
                Chainage
                {totalLength !== null && (
                  <span className="ml-2 font-normal text-slate-500">
                    · {totalLength} Km in total
                  </span>
                )}
              </p>
              <button type="button" className="btn-secondary btn-sm"
                      onClick={addChainage}>
                <Plus className="w-4 h-4" />Add chainage
              </button>
            </div>

            <div className="space-y-2">
              {(form.chainages ?? []).map((row, i) => (
                <div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]
                                        items-end">
                  <Field label={i === 0 ? 'Starting Chainage (Km)' : ''}
                         error={errors[`chainages.${i}.start_km`]}>
                    <input
                      className="input" type="number" step="0.001" min="0"
                      value={row.start_km ?? ''}
                      placeholder="0.000"
                      data-error={Boolean(errors[`chainages.${i}.start_km`])}
                      onChange={(e) => setChainage(i, 'start_km', e.target.value)}
                    />
                  </Field>
                  <Field label={i === 0 ? 'End Chainage (Km)' : ''}
                         error={errors[`chainages.${i}.end_km`]}>
                    <input
                      className="input" type="number" step="0.001" min="0"
                      value={row.end_km ?? ''}
                      placeholder="12.500"
                      data-error={Boolean(errors[`chainages.${i}.end_km`])}
                      onChange={(e) => setChainage(i, 'end_km', e.target.value)}
                    />
                  </Field>
                  <Field
                    label={i === 0 ? 'Length of the project (Km)' : ''}
                    error={errors[`chainages.${i}.length_km`]}
                    hint={i === 0 ? 'Filled in from the two above; override it '
                                    + 'if the measured length differs' : undefined}
                  >
                    <input
                      className="input" type="number" step="0.001" min="0"
                      value={row.length_km ?? ''}
                      data-error={Boolean(errors[`chainages.${i}.length_km`])}
                      onChange={(e) => setChainage(i, 'length_km', e.target.value)}
                    />
                  </Field>
                  <button
                    type="button"
                    className="btn-ghost btn-sm text-rose-600 mb-1"
                    title="Remove this stretch"
                    disabled={(form.chainages ?? []).length <= 1}
                    onClick={() => removeChainage(i)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <p className="hint mt-1.5">
              Add a row for each separate stretch. The agency is the contractor
              selected above, so it is not asked for again.
            </p>
          </div>

        </div>
      </StepPanel>
      </div>
      )}

      {step === 1 && (
      <div key="step-people">
      <StepPanel
        title="People"
        description="The Authority, and everyone the contract is actually run by."
        icon={Users}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <p className="section-title mb-3.5">Authorized Representative</p>
          </div>

          <div className="md:col-span-2 grid gap-4 md:grid-cols-3">
            <Field
              label="Authorized Representative"
              hint="With whom the Authority will communicate"
            >
              <input
                className="input" value={form.agency_rep_name ?? ''}
                onChange={(e) => set('agency_rep_name', e.target.value)}
              />
            </Field>

            <Field label="Mobile No. of Authorized Representative"
                   error={errors.agency_rep_mobile}>
              <input
                className="input" inputMode="tel" placeholder="9876543210"
                value={form.agency_rep_mobile ?? ''}
                data-error={Boolean(errors.agency_rep_mobile)}
                onChange={(e) => set('agency_rep_mobile', e.target.value)}
              />
            </Field>

            <Field label="Email of Authorized Representative"
                   error={errors.agency_rep_email}>
              <input
                className="input" type="email" value={form.agency_rep_email ?? ''}
                data-error={Boolean(errors.agency_rep_email)}
                onChange={(e) => set('agency_rep_email', e.target.value)}
                placeholder="rep@agency.co.in"
              />
            </Field>
          </div>

          <div className="md:col-span-2 border-t hairline border-t-[1px] pt-5 mt-1">
            <p className="section-title mb-3">Authority</p>
          </div>

          <Field
            label="Name of Zonal Railway / Division / Metro"
            className="md:col-span-2"
          >
            <input
              className="input" value={form.zonal_railway ?? ''}
              onChange={(e) => set('zonal_railway', e.target.value)}
            />
          </Field>

          <div className="md:col-span-2 grid gap-4 md:grid-cols-3">
            <Field label="Designation of Authority" hint="viz. CE / CPM">
              <input
                className="input" value={form.authority_designation ?? ''}
                onChange={(e) => set('authority_designation', e.target.value)}
              />
            </Field>

            <Field label="Mobile No. of Authority" error={errors.authority_mobile}>
              <input
                className="input" inputMode="tel" placeholder="9876543210"
                value={form.authority_mobile ?? ''}
                data-error={Boolean(errors.authority_mobile)}
                onChange={(e) => set('authority_mobile', e.target.value)}
              />
            </Field>

            <Field label="Email of Authority" error={errors.authority_email}>
              <input
                className="input" type="email" value={form.authority_email ?? ''}
                data-error={Boolean(errors.authority_email)}
                onChange={(e) => set('authority_email', e.target.value)}
                placeholder="cpm@railway.gov.in"
              />
            </Field>
          </div>

          <div className="md:col-span-2 grid gap-4 md:grid-cols-3">
            <Field label="Designation of Sub Authority" hint="viz. Dy CE / Dy CPM">
              <input
                className="input" value={form.sub_authority_designation ?? ''}
                onChange={(e) => set('sub_authority_designation', e.target.value)}
              />
            </Field>

            <Field label="Mobile No. of Sub Authority"
                   error={errors.sub_authority_mobile}>
              <input
                className="input" inputMode="tel" placeholder="9876543210"
                value={form.sub_authority_mobile ?? ''}
                data-error={Boolean(errors.sub_authority_mobile)}
                onChange={(e) => set('sub_authority_mobile', e.target.value)}
              />
            </Field>

            <Field label="Email of Sub Authority" error={errors.sub_authority_email}>
              <input
                className="input" type="email" value={form.sub_authority_email ?? ''}
                data-error={Boolean(errors.sub_authority_email)}
                onChange={(e) => set('sub_authority_email', e.target.value)}
                placeholder="dycpm@railway.gov.in"
              />
            </Field>
          </div>

          {/* --- the other people a contract is actually run by ---------- */}
          <div className="md:col-span-2 border-t hairline border-t-[1px] pt-5 mt-1">
            <p className="section-title mb-3">Officers and representatives</p>
            <p className="hint -mt-2 mb-3">
              Contacts, not logins. Each is used for correspondence and alerts.
            </p>
          </div>

          {CONTACTS.map((c) => (
            <div key={c.key} className="md:col-span-2 grid gap-4 md:grid-cols-3">
              <Field label={c.firstLabel} hint={c.hint}>
                <input
                  className="input" value={form[c.firstKey] ?? ''}
                  onChange={(e) => set(c.firstKey, e.target.value)}
                  placeholder={c.placeholder}
                />
              </Field>
              <Field label={`Mobile No. of ${c.short}`}
                     error={errors[c.mobileKey]}>
                <input
                  className="input" inputMode="tel" placeholder="9876543210"
                  value={form[c.mobileKey] ?? ''}
                  data-error={Boolean(errors[c.mobileKey])}
                  onChange={(e) => set(c.mobileKey, e.target.value)}
                />
              </Field>
              <Field label={`Email ID of ${c.short}`} error={errors[c.emailKey]}>
                <input
                  className="input" type="email" value={form[c.emailKey] ?? ''}
                  data-error={Boolean(errors[c.emailKey])}
                  onChange={(e) => set(c.emailKey, e.target.value)}
                />
              </Field>
            </div>
          ))}

        </div>
      </StepPanel>
      </div>
      )}

      {step === 2 && (
      <div key="step-contract">
      <StepPanel
        title="Contract"
        description="What it is worth, and the dates it is judged against."
        icon={CalendarClock}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Type of Contract">
            <select
              className="input" value={form.contract_type ?? ''}
              onChange={(e) =>
                set('contract_type',
                    (e.target.value || null) as ProjectForm['contract_type'])}
            >
              <option value="">Select…</option>
              <option value="EPC">EPC</option>
              <option value="NON_EPC">Non EPC</option>
            </select>
          </Field>

          <Field label="Cost of Awarded Project / Contract (in Crore)">
            <input
              type="number" step="0.0001" min="0" className="input"
              value={form.contract_cost_crore ?? ''}
              onChange={(e) => set('contract_cost_crore', e.target.value)}
            />
          </Field>

          <Field label="Date of Issue of Letter of Acceptance (LOA)">
            <input
              type="date" className="input" value={form.loa_date ?? ''}
              onChange={(e) => set('loa_date', e.target.value)}
            />
          </Field>

          <Field label="Date of Contract Agreement">
            <input
              type="date" className="input" value={form.agreement_date ?? ''}
              onChange={(e) => set('agreement_date', e.target.value)}
            />
          </Field>

          <Field label="Date of Start of Contract Management Consultancy">
            <input
              type="date" className="input" value={form.cmc_start_date ?? ''}
              onChange={(e) => set('cmc_start_date', e.target.value)}
            />
          </Field>

          <Field label="Appointed Date (D)">
            <input
              type="date" className="input" value={form.appointed_date ?? ''}
              onChange={(e) => set('appointed_date', e.target.value)}
            />
          </Field>

          <div className="md:col-span-2 border-t hairline border-t-[1px] pt-5 mt-1">
            <p className="section-title">Financial milestones</p>
            <p className="hint mb-3">
              In days from the appointed date. Target dates update as you type.
            </p>
          </div>

          {([
            ['fmi1_days', 'FMI-1: Project Milestone I', '10% financial progress'],
            ['fmi2_days', 'FMI-2: Project Milestone II', '35% financial progress'],
            ['fmi3_days', 'FMI-3: Project Milestone III', '70% financial progress'],
            ['fmi4_days', 'FMI-4: Completion Period for the Project', 'Refer Sch I'],
          ] as const).map(([key, label, hint]) => (
            <Field
              key={key} label={label}
              hint={`${hint} · target ${addDays(form.appointed_date, form[key])}`}
              error={errors[key]}
            >
              <div className="relative">
                <input
                  type="number" min="0" className="input pr-14"
                  data-error={Boolean(errors[key])}
                  value={form[key] ?? ''}
                  onChange={(e) =>
                    set(key, e.target.value === '' ? null : Number(e.target.value))}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs
                                 text-slate-400">
                  Days
                </span>
              </div>
            </Field>
          ))}

          <Field
            label="Scheduled Completion Date of Project"
            hint="Derived: appointed date + completion period"
          >
            <input className="input bg-slate-100" value={scheduledCompletion} readOnly />
          </Field>

          <Field
            label="Extended Completion Date of Project"
            hint="If required in future"
          >
            <input
              type="date" className="input"
              value={form.extended_completion_date ?? ''}
              onChange={(e) => set('extended_completion_date', e.target.value)}
            />
          </Field>

          <Field
            label="Provisional Completion Certificate Date"
            hint="Fill in when issued — the punch-list deadlines are counted from it"
          >
            <input
              type="date" className="input"
              value={form.provisional_completion_date ?? ''}
              onChange={(e) => set('provisional_completion_date', e.target.value)}
            />
          </Field>

          <Field
            label="Completion Certificate Date"
            hint="Fill in when issued — site clearance deadlines are counted from it"
          >
            <input
              type="date" className="input"
              value={form.completion_certificate_date ?? ''}
              onChange={(e) => set('completion_certificate_date', e.target.value)}
            />
          </Field>

          <Field label="Status">
            <select
              className="input" value={form.status}
              onChange={(e) =>
                set('status', e.target.value as ProjectForm['status'])}
            >
              {['ACTIVE', 'DRAFT', 'ON_HOLD', 'COMPLETED', 'TERMINATED'].map((s) => (
                <option key={s} value={s}>{s.replace('_', ' ')}</option>
              ))}
            </select>
          </Field>

          <Field label="Remarks" className="md:col-span-2">
            <textarea
              className="input min-h-[70px]" rows={2} value={form.remarks ?? ''}
              onChange={(e) => set('remarks', e.target.value)}
            />
          </Field>
        </div>
      </StepPanel>
      </div>
      )}

      {step === 3 && (
      <div key="step-documents">
      <StepPanel
        title="Contract Documents"
        description="Work Order, LOA and Contract Agreement. These are stored in the vector database by default."
        icon={Building2}
      >
        <div className="space-y-6">
          <div>
            <p className="section-title mb-2">Upload Work Order</p>
            <p className="hint mb-3">For contract management.</p>
            <UploadRowList rows={workOrder} onChange={setWorkOrder} />
          </div>

          <div className="border-t hairline border-t-[1px] pt-5">
            <p className="section-title mb-3">Upload LOA</p>
            <UploadRowList rows={loaFiles} onChange={setLoaFiles} />
          </div>

          <div className="border-t hairline border-t-[1px] pt-5">
            <p className="section-title mb-1">Upload Contract Agreement</p>
            <p className="hint mb-3">
              Use “Add more” for multi-volume agreements.
            </p>
            <UploadRowList rows={agreements} onChange={setAgreements} />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {workOrder.length === 0 && (
            <button type="button" className="btn-secondary btn-sm"
                    onClick={() => setWorkOrder([newRow()])}>
              + Work Order
            </button>
          )}
          {loaFiles.length === 0 && (
            <button type="button" className="btn-secondary btn-sm"
                    onClick={() => setLoaFiles([newRow()])}>
              + LOA
            </button>
          )}
          {agreements.length === 0 && (
            <button type="button" className="btn-secondary btn-sm"
                    onClick={() => setAgreements([newRow()])}>
              + Contract Agreement
            </button>
          )}
        </div>
      </StepPanel>
      </div>
      )}
      </AnimatePresence>

      {/*
        The navigation bar. Fixed to the bottom of the viewport rather than
        placed after the fields: on a step as long as the contract one, a
        footer button sits several screens below the fold, and people
        reasonably conclude there is no way forward.
      */}
      <div className="fixed bottom-0 inset-x-0 z-30 md:pl-68 pointer-events-none">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 xl:px-8 pb-4">
          <div className="pointer-events-auto glass rounded-2xl px-4 py-3
                          flex items-center gap-3">
            <p className="hidden sm:block text-xs text-ink-muted">
              Step <span className="font-semibold text-ink tabular-nums">
                {step + 1}
              </span> of {STEPS.length}
              <span className="mx-2 text-ink-subtle">·</span>
              <span className="font-medium text-slate-700">{STEPS[step].label}</span>
            </p>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => step === 0 ? navigate(-1) : setStep((s) => s - 1)}
                disabled={busy}
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {step === 0 ? 'Cancel' : 'Back'}
                </span>
              </button>

              {step < lastStep ? (
                <>
                  {/*
                    Saving is allowed from any step, not only the last. The
                    required fields all live on the first two, and someone
                    correcting a date should not have to page through the
                    document uploads to commit it.
                  */}
                  <button type="submit" className="btn-secondary" disabled={busy}>
                    {busy ? <Spinner className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                    <span className="hidden sm:inline">
                      {isEdit ? 'Save changes' : 'Save now'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn-primary group"
                    onClick={() => setStep((s) => Math.min(s + 1, lastStep))}
                    disabled={busy}
                  >
                    Continue
                    <ArrowRight className="w-4 h-4 transition-transform
                                           duration-200 group-hover:translate-x-0.5" />
                  </button>
                </>
              ) : (
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy
                    ? <Spinner className="w-4 h-4" />
                    : <CheckCircle2 className="w-4 h-4" />}
                  {isEdit ? 'Update project' : 'Save project'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </form>
  )
}
