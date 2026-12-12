import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { AlertTriangle, ChevronRight, RefreshCw } from 'lucide-react'
import { projectApi } from '@/api/endpoints'
import { Modal, ProgressBar, Spinner } from '@/components/ui'
import { fmtDate, fmtDateTime } from '@/utils/format'
import type {
  ProgressActivity, ProgressFigures, ProgressReport, ProgressSubCategory,
  ProgressSubdivision, ProgressTask, ProgressTaskHead,
} from '@/types'

/**
 * The project's progress as the Project Progress Monitoring application
 * reports it: the headline figures, then task head → task → activity, each
 * level folded until asked for. Read-only — the numbers are owned over there.
 */
export default function ProgressReportDialog({
  projectId, projectTitle, open, onClose,
}: {
  projectId: number | null
  projectTitle?: string
  open: boolean
  onClose: () => void
}) {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['project-progress', projectId],
    queryFn: () => projectApi.progress(projectId!),
    enabled: open && projectId != null,
    // The other system is the source of truth; don't hammer it on every
    // reopen, and don't retry a refusal that will not change on its own.
    staleTime: 60_000,
    retry: false,
  })

  return (
    <Modal
      open={open} onClose={onClose} size="xl"
      title={`Progress — ${data?.project?.name ?? projectTitle ?? ''}`}
      description={data?.generated_at
        ? `From Project Progress Monitoring · as of ${fmtDateTime(data.generated_at)}`
        : 'From Project Progress Monitoring'}
      footer={
        <>
          <button
            className="btn-secondary" onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={clsx('w-4 h-4', isFetching && 'animate-spin')} />
            Refresh
          </button>
          <button className="btn-primary" onClick={onClose}>Close</button>
        </>
      }
    >
      {isLoading ? (
        <div className="py-16 grid place-items-center text-ink-muted gap-2">
          <Spinner className="w-6 h-6" />
          <p className="text-sm">Fetching progress…</p>
        </div>
      ) : error ? (
        <div className="py-12 flex flex-col items-center text-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600
                          grid place-items-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-ink">Progress is not available</p>
          <p className="text-sm text-ink-muted max-w-md">
            {(error as Error).message}
          </p>
        </div>
      ) : data ? (
        <ReportBody report={data} />
      ) : null}
    </Modal>
  )
}

/**
 * The report itself: Project > Sub-division > Sub-category > Task head >
 * Task > Activity. Every list is read as "or empty" — the other application
 * leaves a key out when there is nothing in it, and one missing list used to
 * take the whole page down. An unnamed sub-division or sub-category (an older
 * flat report) is not given a header of its own.
 */
function ReportBody({ report }: { report: ProgressReport }) {
  const project = report.project ?? ({} as Partial<ProgressReport['project']>)
  const subdivisions = report.subdivisions ?? []
  const headCount = subdivisions.reduce((n, s) => n + (s.subcategories ?? [])
    .reduce((m, c) => m + (c.task_heads ?? []).length, 0), 0)
  const named = subdivisions.filter((s) => s.name)
  return (
    <div className="space-y-5">
      <Summary figures={project.figures ?? ({} as ProgressFigures)}
               meta={[project.code, project.status, project.zone, project.location]}
               counts={[
                 named.length ? `${named.length} sub-division${named.length === 1 ? '' : 's'}` : '',
                 `${headCount} task heads`,
                 `${project.task_count ?? 0} tasks`,
                 `${project.activity_count ?? 0} activities`,
               ].filter(Boolean).join(' · ')} />

      {headCount === 0 && subdivisions.every((s) => !(s.subcategories ?? []).length) ? (
        <p className="text-sm text-ink-muted text-center py-6">
          No work breakdown has been set up for this project yet.
        </p>
      ) : (
        <div className="space-y-3">
          {subdivisions.map((sub) => (
            <SubdivisionSection key={sub.id} sub={sub}
                                startOpen={subdivisions.length === 1} />
          ))}
        </div>
      )}
    </div>
  )
}

/* ----------------------------------------------------------- sub-divisions */

function SubdivisionSection({ sub, startOpen }: {
  sub: ProgressSubdivision; startOpen: boolean
}) {
  const [open, setOpen] = useState(startOpen || !sub.name)
  const subcategories = sub.subcategories ?? []
  const body = (
    <div className="space-y-3">
      {subcategories.length === 0 ? (
        <p className="text-sm text-ink-muted px-1">Nothing set up under this sub-division.</p>
      ) : subcategories.map((cat) => <SubCategoryBlock key={cat.id} cat={cat} />)}
    </div>
  )
  // An older flat report arrives as one unnamed sub-division: no header.
  if (!sub.name) return body

  const f = sub.figures ?? ({} as ProgressFigures)
  return (
    <section className="rounded-2xl ring-1 ring-brand-500/15 bg-brand-50/30 overflow-hidden">
      <button
        type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left
                   hover:bg-brand-50/60 transition-colors"
        aria-expanded={open}
      >
        <ChevronRight className={clsx('w-4 h-4 text-brand-700 shrink-0 transition-transform',
                                      open && 'rotate-90')} />
        <div className="min-w-0 flex-1">
          <p className="text-2xs font-semibold uppercase tracking-[0.07em] text-brand-700">
            Sub-division
          </p>
          <p className="text-sm font-semibold text-ink truncate">
            {sub.code && <span className="font-mono text-ink-muted mr-2">{sub.code}</span>}
            {sub.name}
          </p>
          <p className="text-xs text-ink-muted">
            {[sub.status,
              `${subcategories.length} sub-categor${subcategories.length === 1 ? 'y' : 'ies'}`,
              `${sub.task_count ?? 0} tasks`,
              `${sub.activity_count ?? 0} activities`,
              `Planned ${span(f.planned_start, f.planned_end)}`]
              .filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="w-48 shrink-0"><PctCell f={f} /></div>
      </button>
      {open && <div className="px-3 pb-3">{body}</div>}
    </section>
  )
}

function SubCategoryBlock({ cat }: { cat: ProgressSubCategory }) {
  const heads = cat.task_heads ?? []
  const fields = cat.data_fields ?? []
  return (
    <div className="space-y-2">
      {cat.name && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 pt-1">
          <p className="text-xs font-semibold text-ink">
            {cat.category && <span className="text-ink-muted font-medium">{cat.category} › </span>}
            {cat.code && <span className="font-mono text-ink-muted mr-1.5">{cat.code}</span>}
            {cat.name}
          </p>
          {fields.map((d) => (
            <span key={d.label} className="chip !text-2xs">
              {d.label}: <b className="ml-1 font-semibold">{d.value ?? '—'}</b>
            </span>
          ))}
          <div className="ml-auto w-44"><PctCell f={cat} /></div>
        </div>
      )}
      {heads.length === 0 ? (
        <p className="text-xs text-ink-muted px-1">No task heads under this sub-category.</p>
      ) : heads.map((head) => <TaskHeadSection key={head.id} head={head} />)}
    </div>
  )
}

/* --------------------------------------------------------------- helpers */

function num(value?: string | null): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function fmtQty(value?: string | null): string {
  if (value == null || value === '') return '—'
  return num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

function fmtPct(value?: string | null): string {
  return `${num(value).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`
}

function span(start?: string | null, end?: string | null): string {
  if (!start && !end) return '—'
  return `${fmtDate(start)} → ${fmtDate(end)}`
}

/** Past its planned end and not finished. */
function isLate(f: ProgressFigures): boolean {
  if (!f.planned_end || f.actual_end || num(f.progress_pct) >= 100) return false
  return new Date(f.planned_end) < new Date(new Date().toDateString())
}

function tone(f: ProgressFigures) {
  if (num(f.progress_pct) >= 100) return 'accent' as const
  return isLate(f) ? 'rose' as const : 'brand' as const
}

function PctCell({ f }: { f: ProgressFigures }) {
  return (
    <div className="flex items-center gap-2 min-w-[7rem]">
      <div className="flex-1"><ProgressBar value={num(f.progress_pct)} tone={tone(f)} size="sm" /></div>
      <span className={clsx('text-xs tabular-nums w-12 text-right font-medium',
                            isLate(f) ? 'text-rose-600' : 'text-ink')}>
        {fmtPct(f.progress_pct)}
      </span>
    </div>
  )
}

/* ---------------------------------------------------------------- summary */

function Summary({ figures: f, meta, counts }: {
  figures: ProgressFigures; meta: (string | null | undefined)[]; counts: string
}) {
  const stats = [
    { label: 'Scope of work', value: fmtQty(f.scope_of_work) },
    { label: 'Work done', value: fmtQty(f.actual_work_done) },
    { label: 'Balance', value: fmtQty(f.balance) },
    { label: 'Planned', value: span(f.planned_start, f.planned_end) },
    { label: 'Actual', value: span(f.actual_start, f.actual_end) },
  ]
  return (
    <section className="rounded-2xl ring-1 ring-slate-900/[0.06] bg-slate-50/60 p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-2xs font-semibold uppercase tracking-[0.07em] text-ink-muted">
            Overall progress
          </p>
          <p className="text-3xl font-semibold text-ink tabular-nums mt-1">
            {fmtPct(f.progress_pct)}
            {isLate(f) && (
              <span className="badge bg-rose-50 text-rose-700 ml-3 align-middle">
                Behind plan
              </span>
            )}
          </p>
        </div>
        <p className="text-xs text-ink-muted text-right">
          {meta.filter(Boolean).join(' · ')}
          <br />{counts}
        </p>
      </div>
      <div className="mt-3">
        <ProgressBar value={num(f.progress_pct)} tone={tone(f)} label="Overall progress" />
      </div>
      <dl className="mt-4 grid gap-3 grid-cols-2 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-2xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
              {s.label}
            </dt>
            <dd className="text-sm font-medium text-ink tabular-nums mt-0.5">{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/* ------------------------------------------------------------- task heads */

function TaskHeadSection({ head }: { head: ProgressTaskHead }) {
  const [open, setOpen] = useState(false)
  const fields = head.data_fields ?? []
  const tasks = head.tasks ?? []
  return (
    <section className="rounded-2xl ring-1 ring-slate-900/[0.06] bg-white overflow-hidden">
      <button
        type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left
                   hover:bg-slate-50 transition-colors"
        aria-expanded={open}
      >
        <ChevronRight className={clsx('w-4 h-4 text-ink-muted shrink-0 transition-transform',
                                      open && 'rotate-90')} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink truncate">
            {head.code && <span className="font-mono text-ink-muted mr-2">{head.code}</span>}
            {head.name}
          </p>
          <p className="text-xs text-ink-muted">
            {head.task_count ?? tasks.length} task
            {(head.task_count ?? tasks.length) === 1 ? '' : 's'}
            {' · '}Done {fmtQty(head.actual_work_done)} of {fmtQty(head.scope_of_work)}
            {' · '}Planned {span(head.planned_start, head.planned_end)}
          </p>
        </div>
        <div className="w-48 shrink-0"><PctCell f={head} /></div>
      </button>

      {open && (
        <div className="border-t hairline border-t-[1px]">
          {fields.length > 0 && (
            <div className="flex flex-wrap gap-2 px-4 py-3 bg-slate-50/60">
              {fields.map((d) => (
                <span key={d.label} className="chip !text-2xs">
                  {d.label}: <b className="ml-1 font-semibold">{d.value ?? '—'}</b>
                </span>
              ))}
            </div>
          )}
          {tasks.length === 0 ? (
            <p className="text-sm text-ink-muted px-4 py-4">No tasks under this head.</p>
          ) : (
            <div className="table-wrap">
              <table className="w-full min-w-[860px]">
                <thead>
                  <tr>
                    <th className="th">Task</th>
                    <th className="th text-right">Scope</th>
                    <th className="th text-right">Done</th>
                    <th className="th text-right">Balance</th>
                    <th className="th">Progress</th>
                    <th className="th">Planned</th>
                    <th className="th">Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tasks.map((task) => <TaskRows key={task.id} task={task} />)}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function TaskRows({ task }: { task: ProgressTask }) {
  const [open, setOpen] = useState(false)
  const activities = task.activities ?? []
  const hasActivities = activities.length > 0
  return (
    <>
      <tr className={clsx(hasActivities && 'cursor-pointer row-hover')}
          onClick={() => hasActivities && setOpen((o) => !o)}>
        <td className="td text-sm">
          <div className="flex items-center gap-1.5">
            {hasActivities
              ? <ChevronRight className={clsx('w-3.5 h-3.5 text-ink-muted shrink-0 transition-transform',
                                              open && 'rotate-90')} />
              : <span className="w-3.5 shrink-0" />}
            <span className="font-medium text-ink">
              {task.code && <span className="font-mono text-ink-muted mr-1.5">{task.code}</span>}
              {task.name}
            </span>
            {hasActivities && (
              <span className="text-2xs text-ink-muted whitespace-nowrap">
                · {activities.length} activit{activities.length === 1 ? 'y' : 'ies'}
              </span>
            )}
          </div>
        </td>
        <Figures f={task} />
      </tr>
      {open && activities.map((a) => <ActivityRow key={a.id} a={a} />)}
    </>
  )
}

function ActivityRow({ a }: { a: ProgressActivity }) {
  return (
    <tr className="bg-slate-50/50">
      <td className="td text-sm pl-12">
        <p className="text-ink">
          {a.code && <span className="font-mono text-ink-muted mr-1.5">{a.code}</span>}
          {a.name}
          {a.unit && <span className="text-ink-muted"> ({a.unit})</span>}
        </p>
        <p className="text-2xs text-ink-muted">
          {[a.activity_type, a.status, a.agency].filter(Boolean).join(' · ')}
          {a.remarks && <> · <i>{a.remarks}</i></>}
        </p>
      </td>
      <Figures f={a} />
    </tr>
  )
}

function Figures({ f }: { f: ProgressFigures }) {
  return (
    <>
      <td className="td text-sm text-right tabular-nums">{fmtQty(f.scope_of_work)}</td>
      <td className="td text-sm text-right tabular-nums">{fmtQty(f.actual_work_done)}</td>
      <td className="td text-sm text-right tabular-nums">{fmtQty(f.balance)}</td>
      <td className="td"><PctCell f={f} /></td>
      <td className="td text-xs whitespace-nowrap text-ink-subtle">
        {span(f.planned_start, f.planned_end)}
      </td>
      <td className="td text-xs whitespace-nowrap text-ink-subtle">
        {span(f.actual_start, f.actual_end)}
      </td>
    </>
  )
}
