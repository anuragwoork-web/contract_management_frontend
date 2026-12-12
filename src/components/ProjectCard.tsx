import { differenceInCalendarDays, parseISO } from 'date-fns'
import clsx from 'clsx'
import { motion } from 'framer-motion'
import {
  ArrowUpRight, Building2, CalendarClock, FileText, IndianRupee,
} from 'lucide-react'
import type { ProjectListItem } from '@/types'
import { ProgressBar, StatusBadge } from '@/components/ui'
import { STAGGER_ITEM } from '@/components/motion'
import { fmtCrore, fmtDate } from '@/utils/format'

/**
 * How far a contract has run, and how close the finish is.
 *
 * The bar measures elapsed time against the contract's own window rather than
 * physical progress, which the system does not hold — so it is labelled as
 * time, not completion. The extended date wins when there is one, because
 * that is the date the contract is actually judged against.
 */
function timeline(p: ProjectListItem) {
  const startRaw = p.appointed_date ?? p.cmc_start_date
  const endRaw = p.extended_completion_date ?? p.scheduled_completion_date
  if (!startRaw || !endRaw) return null

  try {
    const start = parseISO(startRaw)
    const end = parseISO(endRaw)
    const total = differenceInCalendarDays(end, start)
    if (total <= 0) return null

    const elapsed = differenceInCalendarDays(new Date(), start)
    const remaining = differenceInCalendarDays(end, new Date())
    const pct = Math.min(100, Math.max(0, (elapsed / total) * 100))

    return {
      pct, remaining, end,
      extended: !!p.extended_completion_date,
      /* Colour is driven by time left, not by the percentage — a long
         contract at 80% may still have months in hand. */
      tone: remaining < 0 ? 'rose' as const
          : remaining <= 30 ? 'rose' as const
          : remaining <= 90 ? 'amber' as const
          : 'brand' as const,
    }
  } catch {
    return null
  }
}

/**
 * The project card. The list's card view is built from these, and they carry
 * the same facts as the table row — title, agency, value, dates, status,
 * document count — arranged so the important ones are readable at a glance
 * rather than scanned across nineteen columns.
 */
export default function ProjectCard({
  project: p, sectorColor, onOpen, onDetail,
}: {
  project: ProjectListItem
  sectorColor?: string
  onOpen: () => void
  onDetail: () => void
}) {
  const t = timeline(p)
  const accent = sectorColor ?? '#10b981'

  return (
    <motion.article
      variants={STAGGER_ITEM}
      className="group card-interactive relative overflow-hidden flex flex-col"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() }
      }}
      aria-label={`Open ${p.abbreviated_title}`}
    >
      {/* The sector's colour as a top rule — enough to identify the job's
          family without tinting the whole card. */}
      <span
        className="absolute inset-x-0 top-0 h-1 transition-all duration-300
                   group-hover:h-1.5"
        style={{ backgroundColor: accent }}
      />

      <div className="p-5 pt-6 flex-1">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-2">
              <StatusBadge status={p.status} />
              {p.sector_name && (
                <span className="badge bg-slate-100 text-slate-600">
                  {p.sector_name}
                </span>
              )}
            </div>
            <h3 className="text-base font-semibold text-ink leading-snug
                           line-clamp-2 group-hover:text-brand-700
                           transition-colors">
              {p.abbreviated_title}
            </h3>
            {p.project_code && (
              <p className="text-2xs font-mono text-ink-subtle mt-1">
                {p.project_code}
              </p>
            )}
          </div>

          <ArrowUpRight className="w-4 h-4 text-ink-subtle shrink-0 transition-all
                                   duration-200 group-hover:text-brand-600
                                   group-hover:-translate-y-0.5
                                   group-hover:translate-x-0.5" />
        </header>

        <p className="flex items-center gap-1.5 text-xs text-ink-muted mt-3 truncate">
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{p.agency_name}</span>
        </p>

        {/* Two metrics, side by side. Divided by a hairline rather than boxed,
            so the card does not become a grid of little cards. */}
        <div className="grid grid-cols-2 gap-3 mt-4 pt-4
                        border-t hairline border-t-[1px]">
          <div>
            <p className="section-title flex items-center gap-1">
              <IndianRupee className="w-3 h-3" /> Value
            </p>
            <p className="text-lg font-semibold text-ink mt-1 tabular-nums">
              {fmtCrore(p.contract_cost_crore)}
              <span className="text-2xs font-normal text-ink-subtle ml-1">Cr</span>
            </p>
          </div>
          <div>
            <p className="section-title flex items-center gap-1">
              <FileText className="w-3 h-3" /> Documents
            </p>
            <p className="text-lg font-semibold text-ink mt-1 tabular-nums">
              {p.document_count}
            </p>
          </div>
        </div>

        {/* Contract timeline */}
        {t && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="section-title flex items-center gap-1">
                <CalendarClock className="w-3 h-3" /> Contract time
              </span>
              <span className={clsx(
                'text-2xs font-semibold tabular-nums',
                t.remaining < 0 ? 'text-rose-600'
                  : t.remaining <= 90 ? 'text-amber-600' : 'text-ink-muted',
              )}>
                {t.remaining < 0
                  ? `${Math.abs(t.remaining)}d overdue`
                  : `${t.remaining}d left`}
              </span>
            </div>
            <ProgressBar
              value={t.pct} tone={t.tone} size="sm"
              label={`Contract time elapsed for ${p.abbreviated_title}`}
            />
            <p className="text-2xs text-ink-subtle mt-1.5">
              {t.extended ? 'Extended to' : 'Due'} {fmtDate(
                p.extended_completion_date ?? p.scheduled_completion_date,
              )}
            </p>
          </div>
        )}
      </div>

      {/* Footer. The contractor is only shown to someone who can see more than
          one, and the peek button opens the drawer without leaving the list. */}
      <footer className="flex items-center gap-2 px-5 py-3 bg-slate-50/60
                         border-t hairline border-t-[1px]">
        {p.contractor_name && (
          <span className="text-2xs text-ink-muted truncate flex-1">
            {p.contractor_name}
          </span>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onDetail() }}
          className="btn-secondary btn-xs ml-auto shrink-0"
        >
          Quick view
        </button>
      </footer>
    </motion.article>
  )
}
