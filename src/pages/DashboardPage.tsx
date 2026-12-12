import { useMemo } from 'react'
import clsx from 'clsx'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle, ArrowRight, ArrowUpRight, Building2, Database, FileStack,
  CalendarClock, IndianRupee, Mail, MailWarning, Plus, Search, Sparkles,
  TrendingUp,
} from 'lucide-react'
import { dashboardApi, projectApi, sectorApi } from '@/api/endpoints'
import type { MailBox } from '@/types'
import {
  CardSkeleton, EmptyState, KpiCard, PageShell, ProgressBar, SectorPill,
  Skeleton, Stagger,
} from '@/components/ui'
import { STAGGER, STAGGER_ITEM } from '@/components/motion'
import { usePermission } from '@/store/auth'
import { fmtDate } from '@/utils/format'

/** The boxes worth counting on the landing page, in the order work flows. */
const UNREAD_BOXES: readonly (readonly [MailBox, string])[] = [
  ['INBOX', 'Inbox'],
  ['CLIENT_DRAFT_OUTBOX', 'Draft Outbox'],
  ['DRAFT_OUTBOX', 'Draft'],
  ['OUTBOX', 'Outbox'],
]

/** Greeting by local hour — small, but it is what makes the page feel addressed. */
function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function DashboardPage() {
  const { user, can, isAdminSide } = usePermission()
  const navigate = useNavigate()

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: dashboardApi.summary,
  })
  const { data: sectors } = useQuery({
    queryKey: ['sectors'],
    queryFn: () => sectorApi.list(),
  })

  /*
   * The deadline strip.
   *
   * The dashboard endpoint returns `due_within_90_days` as a count, not a
   * list, so the contracts behind that number come from the project list —
   * which already carries every date this needs. Sorted soonest-first by the
   * server, then filtered here to the ones actually ahead of us.
   */
  const { data: dueSoon } = useQuery({
    queryKey: ['projects', 'due-soon'],
    queryFn: () => projectApi.list({
      page: 1, page_size: 25,
      sort_by: 'scheduled_completion_date', sort_dir: 'asc',
    }),
    enabled: can('project.view'),
    staleTime: 60_000,
  })

  const deadlines = useMemo(() => {
    const rows = dueSoon?.items ?? []
    const today = new Date()
    return rows
      .map((p) => {
        /* The extended date wins when there is one — that is the date the
           contract is actually judged against. */
        const raw = p.extended_completion_date ?? p.scheduled_completion_date
        if (!raw) return null
        try {
          const days = differenceInCalendarDays(parseISO(raw), today)
          return { p, days, date: raw }
        } catch { return null }
      })
      .filter((d): d is { p: typeof rows[number]; days: number; date: string } =>
        d !== null && d.days <= 180)
      .sort((a, b) => a.days - b.days)
      .slice(0, 5)
  }, [dueSoon])

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 rounded-3xl" />
        <CardSkeleton count={4} />
      </div>
    )
  }

  const indexedPct = data.total_documents > 0
    ? (data.indexed_documents / data.total_documents) * 100
    : 0

  const QUICK_ACTIONS = [
    { label: 'New project', hint: 'Start a contract', icon: Plus,
      to: '/projects/new', perm: 'project.create' },
    { label: 'Search documents', hint: 'By meaning, not keyword', icon: Search,
      to: '/search', perm: 'search.semantic' },
    { label: 'Communication', hint: 'Letters and drafts', icon: Mail,
      to: '/mail', perm: 'mail.view' },
    { label: 'All projects', hint: 'Every sector', icon: FileStack,
      to: '/projects', perm: 'project.view' },
  ].filter((a) => can(a.perm))

  return (
    <PageShell>
      {/*
        The welcome band. A dark surface under a mesh gradient — it gives the
        page an anchor at the top and keeps the KPI row below it from being
        the first thing the eye lands on.
      */}
      <Stagger>
        <section className="relative overflow-hidden rounded-3xl bg-hero
                            px-6 py-7 sm:px-8 sm:py-8">
          <div className="absolute inset-0 bg-mesh opacity-70" />
          <div className="absolute -top-24 -right-16 w-72 h-72 rounded-full
                          bg-brand-500/15 blur-3xl" />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-2xs font-semibold
                            uppercase tracking-[0.08em] text-brand-300">
                <Sparkles className="w-3 h-3" />
                {isAdminSide ? 'All contractors, all sectors'
                             : user?.contractor?.name ?? 'Your workspace'}
              </p>
              <h1 className="mt-2.5 text-4xl font-semibold text-white tracking-tight">
                {greeting()}, {user?.full_name?.split(' ')[0] || user?.username}
              </h1>
              <p className="mt-2 text-sm text-onDark-muted max-w-lg leading-relaxed">
                {data.active_projects} active{' '}
                {data.active_projects === 1 ? 'contract' : 'contracts'} across{' '}
                {data.by_sector.filter((s) => s.count > 0).length || 0} sectors
                {data.due_within_90_days > 0 && (
                  <>, with{' '}
                    <span className="text-amber-300 font-medium">
                      {data.due_within_90_days}
                    </span>{' '}
                    due inside 90 days
                  </>
                )}.
              </p>
            </div>

            {can('project.create') && (
              <Link
                to="/projects/new"
                className="btn bg-white text-ink hover:bg-slate-100 shadow-lg h-10 px-4"
              >
                <Plus className="w-4 h-4" /> Add Project
              </Link>
            )}
          </div>
        </section>
      </Stagger>

      {/* Quick actions */}
      {QUICK_ACTIONS.length > 0 && (
        <Stagger>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_ACTIONS.map((a) => (
              <Link
                key={a.to}
                to={a.to}
                className="group card-interactive p-4 flex items-center gap-3.5"
              >
                <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-600
                                grid place-items-center shrink-0
                                ring-1 ring-brand-500/10 transition-transform
                                duration-200 group-hover:scale-105">
                  <a.icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{a.label}</p>
                  <p className="text-2xs text-ink-muted truncate">{a.hint}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-ink-subtle shrink-0
                                       transition-transform duration-200
                                       group-hover:translate-x-0.5
                                       group-hover:text-brand-600" />
              </Link>
            ))}
          </div>
        </Stagger>
      )}

      {/* KPI row */}
      <Stagger>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            icon={FileStack} label="Projects" value={data.total_projects}
            tone="brand"
            onClick={can('project.view') ? () => navigate('/projects') : undefined}
            hint={
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {data.active_projects} active
              </span>
            }
          />
          <KpiCard
            icon={IndianRupee} label="Contract value" tone="emerald"
            value={`₹${data.total_contract_value_crore.toLocaleString('en-IN', {
              maximumFractionDigits: 2,
            })} Cr`}
            hint="Across every live contract"
          />
          <KpiCard
            icon={Database} label="Indexed documents" tone="accent"
            value={`${data.indexed_documents}/${data.total_documents}`}
            hint={
              data.pending_documents > 0
                ? `${data.pending_documents} still indexing`
                : 'All caught up'
            }
            footer={
              <ProgressBar
                value={indexedPct} size="sm" tone="accent"
                label="Share of documents indexed"
              />
            }
          />
          <KpiCard
            icon={Mail} label="Open drafts" tone="amber" value={data.open_drafts}
            onClick={can('mail.view') ? () => navigate('/mail') : undefined}
            hint="Awaiting review in the Draft box"
          />
        </div>
      </Stagger>

      {/* Sectors — the entry point from the requirement's flow diagram. */}
      <Stagger>
        <section className="card p-6">
          <header className="flex items-center justify-between gap-4 mb-4">
            <div>
              <p className="section-title">Sectors</p>
              <p className="text-xs text-ink-muted mt-1">
                Pick one to open its project list.
              </p>
            </div>
            {can('project.view') && (
              <Link to="/projects"
                    className="text-xs font-semibold text-brand-700 hover:text-brand-800
                               inline-flex items-center gap-1">
                View all <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </header>
          <div className="flex flex-wrap gap-2.5">
            {(sectors ?? []).map((s) => (
              <SectorPill
                key={s.id}
                name={s.name}
                color={s.color}
                count={s.project_count}
                onClick={() => navigate(`/projects?sector=${s.slug}`)}
              />
            ))}
          </div>
        </section>
      </Stagger>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Distribution chart */}
        <Stagger className="lg:col-span-2">
          <section className="card p-6 h-full">
            <header className="flex items-center gap-2 mb-5">
              <TrendingUp className="w-4 h-4 text-brand-600" />
              <p className="section-title">Projects by sector</p>
            </header>

            {data.by_sector.every((s) => s.count === 0) ? (
              <EmptyState
                icon={<FileStack className="w-6 h-6" />}
                title="No projects yet"
                description="Once contracts are recorded they appear here, grouped by sector."
                action={can('project.create') && (
                  <Link to="/projects/new" className="btn-primary">
                    <Plus className="w-4 h-4" /> Add the first project
                  </Link>
                )}
              />
            ) : (
              <motion.div
                variants={STAGGER} initial="hidden" animate="visible"
                className="space-y-3.5"
              >
                {data.by_sector.map((s) => {
                  const max = Math.max(...data.by_sector.map((x) => x.count), 1)
                  const pct = (s.count / max) * 100
                  return (
                    <motion.button
                      key={s.slug}
                      variants={STAGGER_ITEM}
                      onClick={() => navigate(`/projects?sector=${s.slug}`)}
                      className="w-full group text-left"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="flex items-center gap-2 text-xs font-medium
                                         text-slate-700 group-hover:text-brand-700
                                         transition-colors">
                          <span className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: s.color }} />
                          {s.name}
                        </span>
                        <span className="text-xs font-semibold text-ink tabular-nums">
                          {s.count}
                        </span>
                      </div>
                      {/* The bar keeps the sector's own colour — it is how the
                          yard identifies a job — but sits in a neutral track
                          so four of them still read as one chart. */}
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <motion.div
                          className="h-full rounded-full transition-all
                                     group-hover:brightness-110"
                          style={{ backgroundColor: s.color }}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(pct, s.count ? 4 : 0)}%` }}
                          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                    </motion.button>
                  )
                })}
              </motion.div>
            )}
          </section>
        </Stagger>

        {/* Side column */}
        <Stagger className="space-y-5">
          {isAdminSide && data.total_contractors !== undefined && (
            <KpiCard
              icon={Building2} label="Active contractors" tone="slate"
              value={data.total_contractors}
              onClick={can('contractor.update')
                ? () => navigate('/admin/contractors') : undefined}
            />
          )}

          {/* What has arrived and nobody has opened yet, per box. Shown only
              when there is something to act on — a row of zeroes is noise. */}
          {(data.unread_mail?.TOTAL ?? 0) > 0 && (
            <section className="card p-5">
              <header className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-brand-soft text-brand-600
                                grid place-items-center">
                  <MailWarning className="w-4 h-4" />
                </div>
                <p className="text-sm font-semibold text-ink">Unread letters</p>
                <span className="badge bg-brand-gradient text-white ml-auto
                                 tabular-nums">
                  {data.unread_mail?.TOTAL}
                </span>
              </header>

              <div className="space-y-2">
                {UNREAD_BOXES.map(([key, label]) => {
                  const n = data.unread_mail?.[key] ?? 0
                  if (data.unread_mail?.[key] === undefined) return null
                  return (
                    <div key={key}
                         className="flex items-center gap-2 text-xs py-1">
                      <span className={clsx(
                        'w-1.5 h-1.5 rounded-full shrink-0',
                        n > 0 ? 'bg-brand-500' : 'bg-slate-200',
                      )} />
                      <span className="text-ink-muted flex-1">{label}</span>
                      <span className={clsx(
                        'tabular-nums font-semibold',
                        n > 0 ? 'text-brand-700' : 'text-ink-subtle',
                      )}>
                        {n}
                      </span>
                    </div>
                  )
                })}
              </div>

              <p className="hint mt-4 pt-3 border-t hairline border-t-[1px]">
                Open a contract&rsquo;s Mail Communication tab to read them.
              </p>
            </section>
          )}

          {data.failed_documents > 0 && (
            <KpiCard
              icon={AlertCircle} label="Failed to index" tone="rose"
              value={data.failed_documents}
              hint="Usually scanned PDFs with no text layer"
            />
          )}
        </Stagger>
      </div>

      {/*
        Deadlines.
        
        Sorted by how little time is left rather than by date, because the
        question this answers is "what is about to bite", not "what is in
        chronological order". The bar measures urgency: it fills as the
        remaining time runs down.
      */}
      {deadlines.length > 0 && (
        <Stagger>
          <section className="card overflow-hidden">
            <header className="flex items-center justify-between gap-4 px-6 pt-5 pb-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-500" />
                <p className="section-title">Deadlines ahead</p>
              </div>
              <Link to="/projects?sort=due"
                    className="text-xs font-semibold text-brand-700
                               hover:text-brand-800 inline-flex items-center gap-1">
                All projects <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </header>

            <div className="divide-y divide-slate-100">
              {deadlines.map(({ p, days, date }) => {
                /* Urgency, not elapsed time: a bar that is nearly full means
                   nearly out of road. Anything past 180 days is off this
                   list entirely. */
                const urgency = Math.max(0, Math.min(100, ((180 - days) / 180) * 100))
                const tone = days < 0 ? 'rose'
                  : days <= 30 ? 'rose'
                  : days <= 90 ? 'amber' : 'brand'

                return (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="group flex items-center gap-4 px-6 py-3.5
                               hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink truncate
                                    group-hover:text-brand-700 transition-colors">
                        {p.abbreviated_title}
                      </p>
                      <p className="text-2xs text-ink-subtle mt-0.5 truncate">
                        {p.extended_completion_date ? 'Extended to' : 'Due'}{' '}
                        {fmtDate(date)}
                        {p.agency_name && (
                          <>
                            <span className="mx-1.5">·</span>{p.agency_name}
                          </>
                        )}
                      </p>
                    </div>

                    <div className="hidden sm:block w-28 shrink-0">
                      <ProgressBar value={urgency} size="sm" tone={tone}
                                   label={`Time remaining for ${p.abbreviated_title}`} />
                    </div>

                    <span className={clsx(
                      'badge tabular-nums shrink-0 w-24 justify-center',
                      days < 0
                        ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15'
                        : days <= 30
                          ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15'
                          : days <= 90
                            ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15'
                            : 'bg-slate-100 text-slate-600',
                    )}>
                      {days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`}
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>
        </Stagger>
      )}

      {/* Contractor leaderboard */}
      {isAdminSide && data.top_contractors && data.top_contractors.length > 0 && (
        <Stagger>
          <section className="card overflow-hidden">
            <header className="flex items-center justify-between gap-4 px-6 pt-5 pb-4">
              <p className="section-title">Contractors by project count</p>
              <Link to="/admin/contractors"
                    className="text-xs font-semibold text-brand-700 hover:text-brand-800
                               inline-flex items-center gap-1">
                Manage <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </header>

            <div className="table-wrap">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="th">Contractor</th>
                    <th className="th text-right">Projects</th>
                    <th className="th w-24" />
                  </tr>
                </thead>
                <tbody>
                  {data.top_contractors.map((c) => (
                    <tr key={c.id}
                        className="group row-hover border-t hairline border-t-[1px]">
                      <td className="td">
                        <span className="font-medium text-ink">{c.name}</span>
                      </td>
                      <td className="td text-right font-semibold tabular-nums">
                        {c.projects}
                      </td>
                      <td className="td text-right">
                        <div className="row-actions">
                          <Link
                            to={`/projects?contractor_id=${c.id}`}
                            className="btn-soft btn-xs"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </Stagger>
      )}
    </PageShell>
  )
}
