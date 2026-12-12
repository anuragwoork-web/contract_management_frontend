import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, CheckCircle2, ExternalLink, FolderOpen, Hash, Inbox,
  Mail, MessageSquare, Search, SlidersHorizontal, X,
} from 'lucide-react'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { mailApi, projectApi } from '@/api/endpoints'
import { EmptyState, Pagination, Skeleton } from '@/components/ui'
import { usePermission } from '@/store/auth'
import { fmtDateTime } from '@/utils/format'
import type { MailBox, MailThreadListItem } from '@/types'

/**
 * What each box is called on screen, and the colour it is shown in.
 *
 * A subject usually spans boxes — a letter arrives, a draft is written, a
 * signed reply goes out — so a thread is shown with every box it has letters
 * in rather than one "type", and the newest letter's box is filled in.
 */
const BOX: Record<MailBox, { label: string; tint: string }> = {
  INBOX: { label: 'Inbox', tint: 'sky' },
  CLIENT_DRAFT_OUTBOX: { label: 'Draft Outbox', tint: 'amber' },
  DRAFT_OUTBOX: { label: 'Draft', tint: 'slate' },
  OUTBOX: { label: 'Outbox', tint: 'emerald' },
}

const TINT: Record<string, [string, string]> = {
  // [filled — where the newest letter is, outlined — where others are]
  sky: ['bg-sky-600 text-white',
        'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/15'],
  amber: ['bg-amber-500 text-white',
          'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15'],
  slate: ['bg-slate-600 text-white',
          'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-600/15'],
  emerald: ['bg-emerald-600 text-white',
            'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'],
}

function BoxBadge({ box, current }: { box: MailBox; current: boolean }) {
  const meta = BOX[box]
  if (!meta) return null
  const [filled, outlined] = TINT[meta.tint]
  return (
    <span
      className={clsx('badge', current ? filled : outlined)}
      title={current ? `The most recent letter is in the ${meta.label}`
                     : `This subject has letters in the ${meta.label}`}
    >
      {meta.label}
    </span>
  )
}

/**
 * Cross-project correspondence hub.
 *
 * Three panes: the boxes to filter by, the subjects in the current filter, and
 * the selected subject's detail. Per-project reading and AI drafting happen
 * inside the project detail page, which is where the requirement puts them —
 * so the detail pane summarises a subject and hands off, rather than
 * duplicating the reader.
 */
export default function MailPage() {
  const [projectId, setProjectId] = useState('')
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [box, setBox] = useState<'' | MailBox>('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<MailThreadListItem | null>(null)

  /* Typing searches on its own after a pause, so there is no Apply button to
     hunt for in an inbox. */
  useEffect(() => {
    const t = setTimeout(() => { setSearch(q); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [q])

  const { data: projects } = useQuery({
    queryKey: ['projects', 'picker'],
    queryFn: () => projectApi.list({ page_size: 200, sort_by: 'abbreviated_title',
                                     sort_dir: 'asc' }),
  })

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['mail-threads', projectId, search, box, page],
    queryFn: () => mailApi.threads({
      page, page_size: 20,
      ...(projectId ? { project_id: Number(projectId) } : {}),
      ...(search ? { q: search } : {}),
      ...(box ? { box } : {}),
    }),
  })

  // The server hides our own unissued drafts from a contractor, so the filter
  // offers that box only on the admin side — the same rule the mail panel's
  // tabs follow.
  const { isAdminSide } = usePermission()

  const projectName = (id: number) =>
    projects?.items.find((p) => p.id === id)?.abbreviated_title ?? `Project ${id}`

  const boxes = useMemo(
    () => (Object.keys(BOX) as MailBox[])
      // Our own drafts are not a box a contractor has.
      .filter((b) => b !== 'DRAFT_OUTBOX' || isAdminSide),
    [isAdminSide],
  )

  /* A thread that scrolls out of the current page should not stay selected. */
  useEffect(() => {
    if (selected && data && !data.items.some((t) => t.id === selected.id)) {
      setSelected(null)
    }
  }, [data, selected])

  const filterCount = [projectId, box, search].filter(Boolean).length

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------------------ head */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="section-title text-brand-600 mb-1.5">Correspondence</div>
          <h1 className="text-3xl font-semibold text-ink tracking-tight">
            Mail Communication
          </h1>
          <p className="text-sm text-ink-muted mt-1.5">
            Every letter exchanged with the Authority, grouped by subject.
          </p>
        </div>

        {/* Search, sitting with the heading rather than in a filter bar of
            its own — in an inbox it is the primary control, not a filter. */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2
                             text-ink-subtle pointer-events-none" />
          <input
            className="input pl-10 pr-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search subject or reference…"
            aria-label="Search correspondence"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md
                         text-ink-subtle hover:text-ink hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/*
        Three panes on a wide screen. Below `xl` the detail pane is dropped and
        selecting a subject goes straight to its project — a 400px column of
        metadata is not worth a third of a laptop screen.
      */}
      <div className="grid gap-5 lg:grid-cols-[15rem_1fr] xl:grid-cols-[15rem_1fr_21rem]
                      items-start">

        {/* ------------------------------------------------- pane 1: boxes */}
        <aside className="card p-3 lg:sticky lg:top-20">
          <p className="section-title px-2 pt-1 pb-2">Boxes</p>
          <nav className="space-y-0.5">
            <button
              onClick={() => { setBox(''); setPage(1) }}
              className={clsx(
                'w-full flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-sm',
                'font-medium transition-colors',
                box === ''
                  ? 'bg-brand-50 text-brand-800'
                  : 'text-ink-muted hover:bg-slate-50 hover:text-ink',
              )}
            >
              <Inbox className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left">All subjects</span>
              {box === '' && data && (
                <span className="text-2xs tabular-nums text-brand-700">
                  {data.total}
                </span>
              )}
            </button>

            {boxes.map((b) => {
              const active = box === b
              const [, outlined] = TINT[BOX[b].tint]
              return (
                <button
                  key={b}
                  onClick={() => { setBox(b); setPage(1) }}
                  className={clsx(
                    'w-full flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-sm',
                    'font-medium transition-colors',
                    active
                      ? 'bg-brand-50 text-brand-800'
                      : 'text-ink-muted hover:bg-slate-50 hover:text-ink',
                  )}
                >
                  <span className={clsx('w-2 h-2 rounded-full shrink-0',
                                        outlined.split(' ')[0].replace('bg-', 'bg-')
                                          .replace('-50', '-500'))} />
                  <span className="flex-1 text-left">{BOX[b].label}</span>
                  {active && data && (
                    <span className="text-2xs tabular-nums text-brand-700">
                      {data.total}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="mt-3 pt-3 border-t hairline border-t-[1px]">
            <label className="section-title px-2 block mb-2">Project</label>
            <select
              className="input !h-9 !text-xs"
              value={projectId}
              onChange={(e) => { setProjectId(e.target.value); setPage(1) }}
              aria-label="Filter by project"
            >
              <option value="">All projects</option>
              {projects?.items.map((p) => (
                <option key={p.id} value={p.id}>{p.abbreviated_title}</option>
              ))}
            </select>

            {filterCount > 0 && (
              <button
                onClick={() => {
                  setProjectId(''); setBox(''); setQ(''); setSearch(''); setPage(1)
                }}
                className="mt-2.5 w-full h-8 rounded-lg text-2xs font-semibold
                           text-ink-muted hover:text-ink hover:bg-slate-50
                           transition-colors inline-flex items-center
                           justify-center gap-1.5"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Clear {filterCount} filter{filterCount === 1 ? '' : 's'}
              </button>
            )}
          </div>
        </aside>

        {/* ----------------------------------------------- pane 2: subjects */}
        <section className="card overflow-hidden">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-4 items-center">
                  <Skeleton className="h-9 w-9 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              icon={<Mail className="w-6 h-6" />}
              title={filterCount > 0 ? 'Nothing matches' : 'No correspondence yet'}
              description={
                filterCount > 0
                  ? 'No subject matches the current filters. Try clearing them.'
                  : 'Open a project and use the Mail Communication tab to log incoming letters or draft a reply with AI.'
              }
              action={filterCount > 0 && (
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setProjectId(''); setBox(''); setQ(''); setSearch(''); setPage(1)
                  }}
                >
                  Clear filters
                </button>
              )}
            />
          ) : (
            <>
              <div className={clsx('divide-y divide-slate-100 transition-opacity',
                                   isFetching && 'opacity-60')}>
                {data.items.map((t) => {
                  const active = selected?.id === t.id
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSelected(t)}
                      className={clsx(
                        'group w-full flex items-start gap-3.5 px-4 py-3.5 text-left',
                        'transition-colors relative',
                        active ? 'bg-brand-50/60' : 'hover:bg-slate-50/80',
                      )}
                    >
                      {/* The active rail, so the selection survives a glance
                          away from the colour. */}
                      {active && (
                        <motion.span
                          layoutId="thread-rail"
                          className="absolute left-0 inset-y-0 w-[3px]
                                     bg-brand-gradient rounded-r-full"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}

                      <div className={clsx(
                        'w-9 h-9 rounded-xl grid place-items-center shrink-0',
                        'transition-colors',
                        active
                          ? 'bg-brand-100 text-brand-700'
                          : 'bg-slate-100 text-ink-subtle group-hover:bg-slate-200',
                      )}>
                        {t.is_closed
                          ? <CheckCircle2 className="w-4 h-4" />
                          : <MessageSquare className="w-4 h-4" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className={clsx(
                            'text-sm font-semibold truncate',
                            active ? 'text-brand-900' : 'text-ink',
                          )}>
                            {t.subject}
                          </p>
                          <span className="text-2xs text-ink-subtle shrink-0
                                           tabular-nums whitespace-nowrap">
                            {fmtDateTime(t.last_activity)}
                          </span>
                        </div>

                        <p className="text-xs text-ink-muted mt-1 truncate">
                          {projectName(t.project_id)}
                          {t.reference_no && (
                            <>
                              <span className="mx-1.5 text-ink-subtle">·</span>
                              <span className="font-mono">{t.reference_no}</span>
                            </>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {t.boxes?.map((b) => (
                            <BoxBadge key={b} box={b} current={b === t.latest_box} />
                          ))}
                          <span className="badge bg-slate-100 text-slate-600">
                            {t.message_count} letter{t.message_count === 1 ? '' : 's'}
                          </span>
                          {t.is_closed && (
                            <span className="badge bg-emerald-50 text-emerald-700
                                             ring-1 ring-inset ring-emerald-600/15">
                              Closed
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>

              <Pagination
                page={data.page} pages={data.pages} total={data.total}
                pageSize={data.page_size} onPage={setPage}
              />
            </>
          )}
        </section>

        {/* ------------------------------------------------- pane 3: detail */}
        <aside className="hidden xl:block xl:sticky xl:top-20">
          <AnimatePresence mode="wait">
            {selected ? (
              <motion.div
                key={selected.id}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="card overflow-hidden"
              >
                <header className="px-5 py-4 bg-brand-soft
                                   border-b hairline border-b-[1px]">
                  <div className="flex items-start justify-between gap-2">
                    <p className="section-title">Subject</p>
                    <button
                      onClick={() => setSelected(null)}
                      aria-label="Close details"
                      className="p-1 -mt-0.5 -mr-1 rounded-md text-ink-subtle
                                 hover:text-ink hover:bg-white/60 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h2 className="text-base font-semibold text-ink mt-1.5 leading-snug">
                    {selected.subject}
                  </h2>
                </header>

                <div className="p-5 space-y-5">
                  <div className="flex flex-wrap gap-1.5">
                    {selected.boxes?.map((b) => (
                      <BoxBadge key={b} box={b} current={b === selected.latest_box} />
                    ))}
                  </div>

                  <dl className="space-y-3">
                    {[
                      { icon: FolderOpen, label: 'Project',
                        value: projectName(selected.project_id) },
                      { icon: Hash, label: 'Reference',
                        value: selected.reference_no ?? '—' },
                      { icon: MessageSquare, label: 'Letters',
                        value: String(selected.message_count) },
                      { icon: CheckCircle2, label: 'Status',
                        value: selected.is_closed ? 'Closed' : 'Open' },
                    ].map((row) => (
                      <div key={row.label} className="flex items-start gap-3">
                        <row.icon className="w-3.5 h-3.5 text-ink-subtle shrink-0 mt-0.5" />
                        <dt className="text-xs text-ink-muted w-20 shrink-0">
                          {row.label}
                        </dt>
                        <dd className="text-xs font-medium text-ink min-w-0 break-words">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <div className="pt-4 border-t hairline border-t-[1px]">
                    <p className="text-2xs text-ink-subtle mb-1">Last activity</p>
                    <p className="text-xs font-medium text-ink tabular-nums">
                      {fmtDateTime(selected.last_activity)}
                    </p>
                  </div>

                  {/*
                    Reading and drafting live in the project's own mail tab —
                    that is where the letters, their attachments and the AI
                    composer are. This pane summarises and hands off rather
                    than reimplementing the reader badly.
                  */}
                  <Link
                    to={`/projects/${selected.project_id}?tab=mail`}
                    className="btn-primary w-full group"
                  >
                    Open in project
                    <ExternalLink className="w-3.5 h-3.5 transition-transform
                                             duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="card px-5 py-12 text-center"
              >
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-ink-subtle
                                grid place-items-center mx-auto mb-3">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-ink">No subject selected</p>
                <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
                  Pick a subject from the list to see its details.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      </div>

      {/*
        Below `xl` there is no detail pane, so a selection has nowhere to go.
        Rather than leave the tap dead, it offers the one action the pane
        would have led to.
      */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="xl:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-drawer
                       w-[calc(100%-2rem)] max-w-md"
          >
            <div className="flex items-center gap-3 pl-4 pr-2 py-2.5 rounded-2xl
                            bg-slate-900 text-white shadow-xl">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{selected.subject}</p>
                <p className="text-2xs text-slate-400 truncate">
                  {projectName(selected.project_id)}
                </p>
              </div>
              <Link
                to={`/projects/${selected.project_id}?tab=mail`}
                className="btn bg-white text-ink hover:bg-slate-100 btn-sm shrink-0"
              >
                Open <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                onClick={() => setSelected(null)}
                aria-label="Clear selection"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white
                           hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
