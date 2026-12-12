import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, BellRing, CalendarClock, Check, CheckCircle2, HelpCircle,
  RefreshCw, RotateCcw, Search, X,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { obligationApi, type ObligationKind } from '@/api/endpoints'
import {
  EmptyState, Field, Modal, PageLoader,
} from '@/components/ui'
import { useUrlTab } from '@/hooks/useUrlTab'
import { usePermission } from '@/store/auth'
import { fmtDate, toDateInput } from '@/utils/format'
import type {
  AuthorityObligationRow, DeadlineStatus, DrawingReviewRow, GeneralDamageRow,
  ObligationBase, ObligationStatus, ObligationSummary, PhysicalMilestoneRow,
  Project,
} from '@/types'
import NoSectorTemplate from '@/components/NoSectorTemplate'

/* ------------------------------------------------------------------ atoms */

const DEADLINE_STYLE: Record<DeadlineStatus, { cls: string; label: string; hint: string }> = {
  RESOLVED: {
    cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15', label: 'Dated',
    hint: 'A deadline was computed from the project dates.',
  },
  PENDING_ANCHOR: {
    cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15', label: 'Awaiting date',
    hint: 'The formula is understood but needs a project date that is not '
        + 'filled in yet. It resolves automatically once that date exists.',
  },
  NO_DEADLINE: {
    cls: 'bg-slate-100 text-slate-600', label: 'Event-triggered',
    hint: 'This clause has no dated deadline — it is triggered by an event.',
  },
  UNPARSEABLE: {
    cls: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15', label: 'Check formula',
    hint: 'The template formula could not be read. Someone should look at it.',
  },
}

/** The workbook's review_type slugs, shown the way an engineer would say them. */
const REVIEW_TYPE_LABELS: Record<string, string> = {
  civil_drawing: 'Civil',
  st_drawing: 'S&T',
  electrical_drawing: 'Electrical',
}

function reviewTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REVIEW_TYPE_LABELS[value]
    ?? value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function DeadlineBadge({ status, basis }: { status: DeadlineStatus; basis?: string | null }) {
  const s = DEADLINE_STYLE[status]
  return (
    <span className={clsx('badge', s.cls)} title={basis || s.hint}>{s.label}</span>
  )
}

/** The end date plus how it was derived — the audit trail behind a claim. */
function DeadlineCell({
  date, basis, status,
}: { date?: string | null; basis?: string | null; status?: DeadlineStatus }) {
  return (
    <div className="min-w-0">
      {date
        ? <span className="font-medium text-slate-900">{fmtDate(date)}</span>
        : (
          <span className="text-ink-subtle text-xs">
            {status === 'NO_DEADLINE' ? 'Nil' : '—'}
          </span>
        )}
      {basis && (
        <div className="text-2xs text-ink-subtle truncate max-w-[210px]" title={basis}>
          {basis}
        </div>
      )}
    </div>
  )
}

function DaysLeft({ days, done }: { days?: number | null; done?: boolean }) {
  if (done) {
    return <span className="badge bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15">
      <CheckCircle2 className="w-3 h-3" />Done
    </span>
  }
  if (days === null || days === undefined) return <span className="text-ink-subtle">—</span>
  if (days < 0) {
    return (
      <span className="badge bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15">
        <AlertTriangle className="w-3 h-3" />{Math.abs(days)}d overdue
      </span>
    )
  }
  return (
    <span className={clsx('badge', days <= 7
      ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15' : 'bg-slate-100 text-slate-600')}>
      {days === 0 ? 'Due today' : `${days}d left`}
    </span>
  )
}

/**
 * The `DS` anchor, edited in place.
 *
 * A drawing has no submission date until it is actually submitted, and setting
 * it is what starts both review clocks — so it is editable right in the row
 * rather than behind a dialog. Saving recomputes the Authority and RDSO review
 * dates and arms this row's notification.
 */
function SubmissionCell({
  row, editable, saving, onSave,
}: {
  row: DrawingReviewRow
  editable: boolean
  saving: boolean
  onSave: (value: string | null) => void
}) {
  const stored = toDateInput(row.submitted_on)
  const [value, setValue] = useState(stored)
  // Follow the server once a save lands, without fighting the user mid-edit.
  useEffect(() => { setValue(stored) }, [stored])

  if (!editable) {
    return row.submitted_on
      ? <span>{fmtDate(row.submitted_on)}</span>
      : <span className="text-xs text-amber-700">Not submitted</span>
  }

  const dirty = value !== stored
  return (
    <div className="flex items-center gap-1">
      <input
        type="date"
        className="input py-1 px-2 text-xs w-[132px]"
        value={value}
        disabled={saving}
        title="Date the drawing was submitted for review (the DS anchor)"
        onChange={(e) => setValue(e.target.value)}
      />
      {dirty && (
        <>
          <button
            type="button"
            className="btn-primary btn-sm px-1.5"
            disabled={saving}
            title="Save — this recomputes both review dates and arms the alert"
            onClick={() => onSave(value || null)}
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm px-1.5"
            disabled={saving}
            title="Discard"
            onClick={() => setValue(stored)}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      )}
      {!dirty && !row.submitted_on && (
        <span className="text-2xs text-amber-700 whitespace-nowrap">
          not submitted
        </span>
      )}
    </div>
  )
}

/** Today as yyyy-MM-dd in the viewer's own timezone, not UTC. */
function todayInput(): string {
  const d = new Date()
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000)
}

/**
 * Ask when the work was actually finished.
 *
 * The date defaults to today but accepts any earlier one, because the day a
 * milestone was met and the day someone remembers to tick it off are rarely
 * the same. A future date is refused — nothing is complete before it happens,
 * and forward-dating one would suppress the overdue flag and understate a
 * damages claim.
 */
function CompleteDialog({
  open, title, subject, deadline, saving, onClose, onConfirm,
}: {
  open: boolean
  title: string
  subject?: string
  deadline?: string | null
  saving: boolean
  onClose: () => void
  onConfirm: (completedOn: string, remark: string) => void
}) {
  const max = todayInput()
  const [value, setValue] = useState(max)
  const [remark, setRemark] = useState('')

  useEffect(() => {
    if (open) { setValue(max); setRemark('') }
  }, [open, max])

  const future = value > max
  const valid = Boolean(value) && !future
  const lateBy = deadline && value ? daysBetween(value, deadline) : null

  return (
    <Modal
      open={open} onClose={onClose} title={title}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!valid || saving}
                  onClick={() => onConfirm(value, remark)}>
            <CheckCircle2 className="w-4 h-4" />Mark complete
          </button>
        </>
      }
    >
      {subject && (
        <p className="text-sm text-slate-700 mb-4 pb-3 border-b hairline border-b-[1px]">
          {subject}
        </p>
      )}

      <Field
        label="Completed on"
        required
        hint="Defaults to today. Set an earlier date if the work was finished
              before you got round to recording it."
        error={future ? 'A completion date cannot be in the future.' : undefined}
      >
        <input
          type="date" className="input" value={value} max={max}
          onChange={(e) => setValue(e.target.value)}
        />
      </Field>

      <div className="mt-3 text-sm">
        {deadline ? (
          <>
            <span className="text-ink-muted">Deadline </span>
            <span className="font-medium text-slate-800">{fmtDate(deadline)}</span>
            {lateBy !== null && valid && (
              <span className={clsx('badge ml-2', lateBy > 0
                ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15'
                : lateBy === 0 ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15'
                  : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15')}>
                {lateBy > 0
                  ? `${lateBy} day${lateBy === 1 ? '' : 's'} late`
                  : lateBy === 0 ? 'On the deadline'
                    : `${Math.abs(lateBy)} day${lateBy === -1 ? '' : 's'} early`}
              </span>
            )}
            {lateBy !== null && lateBy > 0 && valid && (
              <p className="text-xs text-ink-muted mt-1">
                Damages are reckoned over these {lateBy} day
                {lateBy === 1 ? '' : 's'}.
              </p>
            )}
          </>
        ) : (
          <span className="text-ink-muted">
            This obligation has no deadline date yet.
          </span>
        )}
      </div>

      <Field label="Remark" className="mt-4">
        <textarea
          className="input min-h-[64px]" rows={2} value={remark}
          placeholder="Optional — reference, letter no., who confirmed it"
          onChange={(e) => setRemark(e.target.value)}
        />
      </Field>
    </Modal>
  )
}

/** The completion state of one clock, with its own complete / reopen control. */
function CompletionCell({
  status, completedOn, remark, canManage, busy, label, onComplete, onReopen,
}: {
  status: ObligationStatus
  completedOn?: string | null
  remark?: string | null
  canManage: boolean
  busy: boolean
  label?: string
  onComplete: () => void
  onReopen: () => void
}) {
  const done = status === 'COMPLETED'
  if (done) {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="badge bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15"
              title={remark || undefined}>
          <CheckCircle2 className="w-3 h-3" />
          {completedOn ? fmtDate(completedOn) : 'Done'}
        </span>
        {canManage && (
          <button className="btn-ghost btn-sm px-1" disabled={busy}
                  title={`Reopen${label ? ` the ${label} review` : ''}`}
                  onClick={onReopen}>
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </span>
    )
  }
  if (!canManage) return <span className="text-ink-subtle text-xs">—</span>
  return (
    <button className="btn-ghost btn-sm px-1.5" disabled={busy}
            title={`Mark ${label ? `the ${label} review ` : ''}complete`}
            onClick={onComplete}>
      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
    </button>
  )
}

function SummaryTiles({ summary }: { summary?: ObligationSummary }) {
  if (!summary) return null
  const tiles: Array<[string, number, string]> = [
    ['Total', summary.total, 'text-slate-900'],
    ['With an end date', summary.dated, 'text-emerald-700'],
    ['Overdue', summary.overdue, 'text-rose-700'],
    ['Awaiting a date', summary.pending_anchor, 'text-amber-700'],
    ['Event-triggered', summary.no_deadline, 'text-slate-600'],
    ['Completed', summary.completed, 'text-sky-700'],
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
      {tiles.map(([label, value, cls]) => (
        <div key={label} className="card px-3 py-2">
          <p className={clsx('text-xl font-semibold leading-tight', cls)}>{value}</p>
          <p className="text-2xs text-ink-muted leading-tight mt-0.5">{label}</p>
        </div>
      ))}
      {summary.unparseable > 0 && (
        <div className="card px-3 py-2 border-rose-300">
          <p className="text-xl font-semibold text-rose-700">{summary.unparseable}</p>
          <p className="text-2xs text-rose-600">Formula needs a look</p>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ panel */

type TabKey = 'physical_milestones' | 'general_damages' | 'drawing_reviews'
  | 'authority_obligations'

const TABS: Array<[TabKey, string, ObligationKind]> = [
  ['physical_milestones', 'Physical Milestones with damages', 'physical-milestone'],
  ['general_damages', 'Contractor\'s Obligation with Damages', 'general-damage'],
  ['drawing_reviews', 'Autority\'s Time line for Drawing Reviews', 'drawing-review'],
  ['authority_obligations', 'Authority Obligations with Damages', 'authority-obligation'],
]

const TAB_KEYS = TABS.map(([key]) => key)

export default function ObligationsPanel({ projectId, project }: {
  projectId: number
  project?: Project
}) {
  const queryClient = useQueryClient()
  const { can } = usePermission()

  // Also in the URL — refreshing on Drawing Reviews should not drop the user
  // back on Physical Milestones.
  const [tab, setTab] = useUrlTab('sub', TAB_KEYS, 'physical_milestones')
  const [search, setSearch] = useState('')
  const [stage, setStage] = useState('')
  const [reviewType, setReviewType] = useState('')
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [hideDone, setHideDone] = useState(false)
  const [triggerTarget, setTriggerTarget] = useState<AuthorityObligationRow | null>(null)
  const [triggerValue, setTriggerValue] = useState('')
  const [recomputeOpen, setRecomputeOpen] = useState(false)
  // Off by default, matching the API: a workbook edit must not rewrite live
  // obligations unless somebody asks for it.
  const [refreshTerms, setRefreshTerms] = useState(false)
  // Which clock the completion dialog is about to close.
  const [completeTarget, setCompleteTarget] = useState<{
    kind: ObligationKind
    id: number
    slot?: 'AUTHORITY' | 'RDSO'
    subject: string
    deadline?: string | null
    label?: string
  } | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['obligations', projectId],
    queryFn: () => obligationApi.list(projectId),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['obligations', projectId] })
    queryClient.invalidateQueries({ queryKey: ['obligation-notifications', projectId] })
  }

  const rebuild = useMutation({
    mutationFn: (refreshTerms: boolean) =>
      obligationApi.rebuild(projectId, refreshTerms),
    onSuccess: (r) => {
      toast.success(`Recomputed — ${r.obligations.resolved} dated, `
        + `${r.obligations.pending} awaiting a date`
        + (refreshTerms ? ' · damage rates and clauses refreshed' : ''))
      setRecomputeOpen(false)
      setRefreshTerms(false)
      invalidate()
    },
    onError: () => toast.error('Could not recompute the deadlines'),
  })

  const progress = useMutation({
    mutationFn: ({ kind, id, status, completed_on, remark, slot }: {
      kind: ObligationKind
      id: number
      status: 'PENDING' | 'COMPLETED'
      completed_on?: string | null
      remark?: string | null
      slot?: 'AUTHORITY' | 'RDSO'
    }) => obligationApi.updateProgress(kind, id, {
      status, completed_on, remark: remark || null, slot,
    }),
    onSuccess: (_d, v) => {
      const which = v.slot === 'RDSO' ? 'RDSO review' : 'Obligation'
      toast.success(v.status === 'COMPLETED'
        ? `${which} marked complete on ${fmtDate(v.completed_on)}`
        : `${which} reopened`)
      setCompleteTarget(null)
      invalidate()
    },
    onError: () => toast.error('Could not update the obligation'),
  })

  /** Saving a drawing's submission date is what starts both review clocks. */
  const saveSubmission = useMutation({
    mutationFn: ({ id, value }: { id: number; value: string | null }) =>
      obligationApi.setDrawingSubmission(id, value),
    onSuccess: (row) => {
      if (row.deadline_date) {
        toast.success(
          `Authority review due ${fmtDate(row.deadline_date)}`
          + (row.rdso_deadline_date
            ? ` · RDSO ${fmtDate(row.rdso_deadline_date)}` : '')
          + (row.notify_on ? ` · alert ${fmtDate(row.notify_on)}` : ''),
        )
      } else {
        toast.success('Submission date cleared — the review dates are pending again')
      }
      invalidate()
    },
    onError: () => toast.error('Could not save the submission date'),
  })

  const saveTrigger = useMutation({
    mutationFn: () => obligationApi.setAuthorityTrigger(
      triggerTarget!.id, triggerValue || null),
    onSuccess: () => {
      toast.success('Saved — deadline recomputed')
      setTriggerTarget(null)
      invalidate()
    },
    onError: () => toast.error('Could not save the date'),
  })

  const rows = useMemo(() => {
    if (!data) return [] as ObligationBase[]
    const list: ObligationBase[] = data[tab]
    const q = search.trim().toLowerCase()
    return list.filter((r) => {
      if (onlyOverdue && !r.overdue) return false
      if (hideDone) {
        // A drawing is only done when both reviews are.
        const dr = r as DrawingReviewRow
        const closed = tab === 'drawing_reviews'
          ? r.status === 'COMPLETED'
            && (!dr.rdso_deadline_date || dr.rdso_status === 'COMPLETED')
          : r.status === 'COMPLETED'
        if (closed) return false
      }
      if (stage && (r as PhysicalMilestoneRow).stage !== stage) return false
      if (reviewType && (r as DrawingReviewRow).review_type !== reviewType) return false
      if (!q) return true
      const text = [
        (r as PhysicalMilestoneRow).milestone,
        (r as PhysicalMilestoneRow).milestone_no,
        (r as GeneralDamageRow).activity,
        (r as GeneralDamageRow).clause,
        (r as DrawingReviewRow).item,
        (r as DrawingReviewRow).review_type,
      ].filter(Boolean).join(' ').toLowerCase()
      return text.includes(q)
    })
  }, [data, tab, search, stage, reviewType, onlyOverdue, hideDone])

  const stages = useMemo(() => {
    const set = new Set<string>()
    data?.physical_milestones.forEach((m) => m.stage && set.add(m.stage))
    return [...set].sort()
  }, [data])

  const reviewTypes = useMemo(() => {
    const set = new Set<string>()
    data?.drawing_reviews.forEach((d) => d.review_type && set.add(d.review_type))
    return [...set].sort()
  }, [data])

  if (isLoading) return <PageLoader label="Loading deadlines" />
  /*
   * Two different empty screens. A sector with no obligation templates has
   * nothing to build from, and offering "Build from templates" there would be
   * a button that cannot work; a sector that has them but a project with no
   * rows yet is the one that wants it.
   */
  if (project && project.templates && !project.templates.obligations) {
    return (
      <NoSectorTemplate
        kind="obligation templates"
        sector={project.templates.sector_name ?? project.sector?.name}
      />
    )
  }
  if (!data) {
    return (
      <EmptyState
        icon={<CalendarClock className="w-6 h-6" />}
        title="No obligations yet"
        description="This project has no obligations. Rebuild them from the
                     contract templates to get started."
        action={can('obligation.rebuild') ? (
          <button className="btn-primary" onClick={() => setRecomputeOpen(true)}>
            <RefreshCw className="w-4 h-4" />Build from templates
          </button>
        ) : undefined}
      />
    )
  }

  const kind = TABS.find(([k]) => k === tab)![2]
  const canManage = can('obligation.manage')
  const savingId = saveSubmission.isPending
    ? saveSubmission.variables?.id : undefined

  return (
    <div className="space-y-4">
      {/* Group selector */}
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex flex-wrap gap-1">
          {TABS.map(([key, label]) => {
            const s = data.summary[key]
            return (
              <button
                key={key}
                onClick={() => { setTab(key); setStage(''); setReviewType('') }}
                className={clsx(
                  'px-3 py-2 rounded-lg text-sm font-medium border transition-colors',
                  'flex items-center gap-2',
                  tab === key
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                {label}
                <span className={clsx('rounded-full px-1.5 text-2xs',
                  tab === key ? 'bg-white/25' : 'bg-slate-100')}>
                  {s?.total ?? 0}
                </span>
                {(s?.overdue ?? 0) > 0 && (
                  <span className="rounded-full px-1.5 text-2xs bg-rose-500 text-white">
                    {s.overdue}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {can('obligation.rebuild') && (
          <button
            className="btn-secondary btn-sm"
            onClick={() => setRecomputeOpen(true)}
            disabled={rebuild.isPending}
            title="Recompute every deadline from the project's dates and the
                   current templates"
          >
            <RefreshCw className={clsx('w-4 h-4', rebuild.isPending && 'animate-spin')} />
            Recompute
          </button>
        )}
      </div>

      <SummaryTiles summary={data.summary[tab]} />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2
                             text-ink-subtle" />
          <input
            className="input pl-9" placeholder="Search…"
            value={search} onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {tab === 'physical_milestones' && stages.length > 0 && (
          <select className="input w-auto" value={stage}
                  onChange={(e) => setStage(e.target.value)}>
            <option value="">All stages</option>
            {stages.map((s) => (
              <option key={s} value={s}>
                {s.replace('PROJECT_', '').replace('_STAGE', '').replace('_', ' ')}
              </option>
            ))}
          </select>
        )}
        {tab === 'drawing_reviews' && reviewTypes.length > 0 && (
          <select
            className="input w-auto" value={reviewType}
            title="Filter by review type"
            onChange={(e) => setReviewType(e.target.value)}
          >
            <option value="">All review types</option>
            {reviewTypes.map((t) => (
              <option key={t} value={t}>{reviewTypeLabel(t)}</option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={onlyOverdue}
                 onChange={(e) => setOnlyOverdue(e.target.checked)} />
          Overdue only
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={hideDone}
                 onChange={(e) => setHideDone(e.target.checked)} />
          Hide completed
        </label>
        <span className="text-xs text-ink-muted ml-auto">
          {rows.length} of {data.summary[tab]?.total ?? 0}
        </span>
      </div>

      {/* Table */}
      <div className={clsx('card table-wrap', isFetching && 'opacity-60')}>
        {rows.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="w-6 h-6" />}
            title="Nothing matches"
            description="No obligation in this group matches the current filters."
          />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="th w-16">#</th>
                <th className="th">
                  {tab === 'drawing_reviews' ? 'Drawing / Item'
                    : tab === 'physical_milestones' ? 'Milestone' : 'Activity'}
                </th>
                {tab === 'physical_milestones' && <th className="th w-32">Stage</th>}
                {tab === 'drawing_reviews' && <th className="th w-28">Review Type</th>}
                {(tab === 'general_damages' || tab === 'authority_obligations') && (
                  <th className="th w-20">Clause</th>
                )}
                {tab === 'drawing_reviews' && (
                  <th className="th w-56">Submitted (DS)</th>
                )}
                <th className="th w-48">
                  {tab === 'drawing_reviews' ? 'Authority review by' : 'End date'}
                </th>
                <th className="th w-28">Days</th>
                {tab === 'drawing_reviews' && <th className="th w-44">RDSO review by</th>}
                {tab === 'physical_milestones' && <th className="th w-36">Damages</th>}
                {(tab === 'general_damages' || tab === 'authority_obligations') && (
                  <th className="th w-52">Quantum</th>
                )}
                <th className="th w-28">Alert on</th>
                <th className="th w-24">Date Of compliance</th>
                {canManage && <th className="th w-24 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const pm = row as PhysicalMilestoneRow
                const gd = row as GeneralDamageRow
                const ao = row as AuthorityObligationRow
                const dr = row as DrawingReviewRow
                const done = row.status === 'COMPLETED'
                return (
                  <tr key={row.id} className={clsx('row-hover',
                    row.overdue && 'bg-rose-50/40', done && 'opacity-60')}>
                    <td className="td text-ink-subtle text-xs">
                      {pm.milestone_no || gd.sn || ao.s_no || dr.s_no || row.template_row_no}
                    </td>
                    <td className="td">
                      <span className="block max-w-[400px]"
                            title={pm.milestone || gd.activity || dr.item}>
                        {pm.milestone || gd.activity || dr.item}
                      </span>
                    </td>

                    {tab === 'physical_milestones' && (
                      <td className="td text-xs text-ink-muted">
                        {(pm.stage ?? '').replace('PROJECT_', '').replace('_STAGE', '')}
                      </td>
                    )}
                    {tab === 'drawing_reviews' && (
                      <td className="td">
                        <span className="badge bg-slate-100 text-slate-700">
                          {reviewTypeLabel(dr.review_type)}
                        </span>
                      </td>
                    )}
                    {(tab === 'general_damages' || tab === 'authority_obligations') && (
                      <td className="td text-xs text-ink-muted">
                        {gd.clause || ao.clause || '—'}
                      </td>
                    )}
                    {tab === 'drawing_reviews' && (
                      <td className="td">
                        <SubmissionCell
                          row={dr}
                          editable={canManage}
                          saving={savingId === dr.id}
                          onSave={(value) =>
                            saveSubmission.mutate({ id: dr.id, value })}
                        />
                      </td>
                    )}

                    <td className="td">
                      <DeadlineCell date={row.deadline_date} basis={row.deadline_basis}
                                    status={row.deadline_status} />
                      {tab === 'drawing_reviews' && (
                        <div className="mt-1">
                          <CompletionCell
                            status={row.status} completedOn={row.completed_on}
                            remark={row.remark} canManage={canManage}
                            busy={progress.isPending} label="Authority"
                            onComplete={() => setCompleteTarget({
                              kind, id: row.id, slot: 'AUTHORITY',
                              subject: dr.item, deadline: row.deadline_date,
                              label: 'Authority',
                            })}
                            onReopen={() => progress.mutate({
                              kind, id: row.id, status: 'PENDING',
                              slot: 'AUTHORITY',
                            })}
                          />
                        </div>
                      )}
                    </td>
                    <td className="td">
                      <DaysLeft days={row.days_left} done={done} />
                    </td>

                    {tab === 'drawing_reviews' && (
                      <td className="td">
                        <DeadlineCell date={dr.rdso_deadline_date}
                                      basis={dr.rdso_deadline_basis}
                                      status={dr.rdso_deadline_status} />
                        <div className="mt-1 flex items-center gap-2">
                          {dr.rdso_deadline_date && (
                            <DaysLeft days={dr.rdso_days_left}
                                      done={dr.rdso_status === 'COMPLETED'} />
                          )}
                          {dr.rdso_deadline_date && (
                            <CompletionCell
                              status={dr.rdso_status}
                              completedOn={dr.rdso_completed_on}
                              remark={dr.rdso_remark} canManage={canManage}
                              busy={progress.isPending} label="RDSO"
                              onComplete={() => setCompleteTarget({
                                kind, id: row.id, slot: 'RDSO',
                                subject: dr.item,
                                deadline: dr.rdso_deadline_date,
                                label: 'RDSO',
                              })}
                              onReopen={() => progress.mutate({
                                kind, id: row.id, status: 'PENDING',
                                slot: 'RDSO',
                              })}
                            />
                          )}
                        </div>
                      </td>
                    )}

                    {tab === 'physical_milestones' && (
                      <td className="td text-xs">
                        {pm.damages_text ? (
                          <span title={pm.damages_text}
                                className="block max-w-[200px] truncate">
                            {pm.damages_text}
                          </span>
                        ) : <span className="text-ink-subtle">—</span>}
                        {pm.damages_accrued && Number(pm.damages_accrued) > 0 && (
                          <span className="text-rose-600 font-medium">
                            Accrued Rs {Number(pm.damages_accrued).toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                    )}
                    {(tab === 'general_damages' || tab === 'authority_obligations') && (
                      <td className="td text-xs">
                        <span className="block max-w-[260px] truncate"
                              title={gd.quantum || ao.quantum_of_damage || ''}>
                          {gd.quantum || ao.quantum_of_damage || '—'}
                        </span>
                      </td>
                    )}

                    <td className="td text-xs text-ink-muted">
                      {row.notify_on ? (
                        <span title={`Alerted daily from here up to the deadline — ${row.notification_prior_day ?? 7} alerts`}
                              className="inline-flex items-center gap-1">
                          <BellRing className="w-3 h-3 text-emerald-600" />
                          {fmtDate(row.notify_on)}
                        </span>
                      ) : <span className="text-ink-subtle">—</span>}
                      {tab === 'drawing_reviews' && dr.rdso_notify_on
                        && dr.rdso_notify_on !== row.notify_on && (
                        <div className="inline-flex items-center gap-1 text-2xs">
                          <BellRing className="w-3 h-3 text-emerald-600" />
                          {fmtDate(dr.rdso_notify_on)} (RDSO)
                        </div>
                      )}
                    </td>
                    <td className="td">
                      <DeadlineBadge status={row.deadline_status}
                                     basis={row.deadline_basis} />
                    </td>

                    {canManage && (
                      <td className="td text-right whitespace-nowrap">
                        {tab === 'authority_obligations' && (
                          <button
                            className="btn-ghost btn-sm"
                            title="Record the event that starts this clause's clock"
                            onClick={() => {
                              setTriggerTarget(ao)
                              setTriggerValue(toDateInput(ao.triggered_on))
                            }}
                          >
                            <CalendarClock className="w-4 h-4" />
                          </button>
                        )}
                        {/* A drawing review is completed per reviewer, in the
                            column each clock lives in. */}
                        {tab !== 'drawing_reviews' && (
                          <CompletionCell
                            status={row.status} completedOn={row.completed_on}
                            remark={row.remark} canManage={canManage}
                            busy={progress.isPending}
                            onComplete={() => setCompleteTarget({
                              kind, id: row.id,
                              subject: pm.milestone || gd.activity || ao.activity,
                              deadline: row.deadline_date,
                            })}
                            onReopen={() => progress.mutate({
                              kind, id: row.id, status: 'PENDING',
                            })}
                          />
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <p className="text-xs text-ink-muted flex items-start gap-1.5">
        <HelpCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        {tab === 'drawing_reviews' ? (
          <>
            A drawing has no dates until it is submitted. Enter the submission
            date in the row and save: the Authority and RDSO review dates are
            recomputed from their own formulas, and this row is alerted daily
            for the last <em>{data.drawing_reviews[0]?.notification_prior_day ?? 7}</em> days
            up to each, the deadline day included. Clearing the date returns the
            row to <em>Awaiting date</em>.
          </>
        ) : (
          <>
            End dates are computed from this project's own dates — the appointed
            date, the LOA date and the FMI day counts. Hover a date to see
            exactly how it was derived. Rows marked <em>Awaiting date</em>
            {' '}resolve on their own once the date they need is filled in.
          </>
        )}
      </p>

      <CompleteDialog
        open={completeTarget !== null}
        title={completeTarget?.label
          ? `Mark the ${completeTarget.label} review complete`
          : 'Mark complete'}
        subject={completeTarget?.subject}
        deadline={completeTarget?.deadline}
        saving={progress.isPending}
        onClose={() => setCompleteTarget(null)}
        onConfirm={(completedOn, remark) => completeTarget && progress.mutate({
          kind: completeTarget.kind,
          id: completeTarget.id,
          status: 'COMPLETED',
          completed_on: completedOn,
          remark,
          slot: completeTarget.slot,
        })}
      />

      <Modal
        open={recomputeOpen}
        onClose={() => setRecomputeOpen(false)}
        title="Recompute deadlines"
        footer={(
          <>
            <button className="btn-secondary"
                    onClick={() => setRecomputeOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={rebuild.isPending}
                    onClick={() => rebuild.mutate(refreshTerms)}>
              {rebuild.isPending ? 'Recomputing…' : 'Recompute'}
            </button>
          </>
        )}
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Every deadline is worked out again from this contract&rsquo;s dates
            and the templates. Progress you have recorded is kept.
          </p>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox"
                   className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
                   checked={refreshTerms}
                   onChange={(e) => setRefreshTerms(e.target.checked)} />
            <span className="text-sm text-slate-700">
              Also refresh damage rates and clauses from the templates
              <span className="block text-xs text-ink-muted mt-0.5">
                Off by default. The rate, cap and clause on each obligation are
                a snapshot taken when this contract was created, so a claim
                reflects the terms that applied then. Tick this only to pull a
                template correction forward — for example a damages rate that
                was missing when the contract was raised.
              </span>
            </span>
          </label>
        </div>
      </Modal>

      <Modal
        open={triggerTarget !== null}
        onClose={() => setTriggerTarget(null)}
        title="Triggering event date"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setTriggerTarget(null)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={saveTrigger.isPending}
                    onClick={() => saveTrigger.mutate()}>
              Save
            </button>
          </>
        }
      >
        <Field
          label="Date the triggering event occurred"
          hint="These clauses carry no formula — the deadline is the date the
                event happened. Clear the field to unset it."
        >
          <input type="date" className="input" value={triggerValue}
                 onChange={(e) => setTriggerValue(e.target.value)} />
        </Field>
        {triggerTarget && (
          <p className="text-sm text-slate-600 mt-3">{triggerTarget.activity}</p>
        )}
      </Modal>
    </div>
  )
}
