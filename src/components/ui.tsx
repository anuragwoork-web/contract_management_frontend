import {
  Fragment, useEffect, useRef, useState, type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, ArrowUpDown, CheckCircle2, ChevronLeft, ChevronRight,
  ChevronDown, ChevronUp, Clock, Columns3, Loader2, Rows2, Rows3, Rows4, Search, X, XCircle,
} from 'lucide-react'
import type { ProjectStatus, VectorStatus } from '@/types'
import { FADE, POP, POPOVER, SPRING, STAGGER, STAGGER_ITEM } from './motion'

/* ------------------------------------------------------------------ atoms */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('animate-spin', className ?? 'w-5 h-5')} />
}

/**
 * The whole-page loader. A mark that breathes rather than a bare spinner —
 * the wait is the first thing a user sees after signing in, so it is worth
 * the few lines.
 */
export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-5">
      <div className="relative">
        <div className="absolute inset-0 rounded-2xl bg-brand-gradient blur-xl opacity-30" />
        <div className="relative w-12 h-12 rounded-2xl bg-brand-gradient
                        grid place-items-center animate-pulse-ring">
          <Spinner className="w-5 h-5 text-white" />
        </div>
      </div>
      <p className="text-sm text-ink-muted font-medium">{label}…</p>
    </div>
  )
}

/** A skeleton line or block. Width and height come from the caller. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton', className ?? 'h-4 w-full')} />
}

/** The placeholder a table shows while its first page is in flight. */
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="p-4 space-y-3" aria-hidden>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton
              key={c}
              className={clsx('h-5', c === 0 ? 'w-1/3' : 'flex-1')}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

/** The placeholder for a grid of cards. */
export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-5 space-y-4">
          <div className="flex justify-between">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-5 w-16 rounded-md" />
          </div>
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({
  icon, title, description, action,
}: {
  icon?: ReactNode; title: string; description?: string; action?: ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center justify-center py-20 px-6 text-center"
    >
      {/* The soft halo behind the glyph is what stops an empty state from
          reading as a failure. */}
      <div className="relative mb-5">
        <div className="absolute inset-0 rounded-2xl bg-brand-gradient blur-2xl opacity-[0.18]" />
        <div className="relative w-14 h-14 rounded-2xl bg-brand-soft
                        grid place-items-center text-brand-600
                        ring-1 ring-brand-500/10">
          {icon ?? <Search className="w-6 h-6" />}
        </div>
      </div>
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {description && (
        <p className="text-sm text-ink-muted mt-2 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  )
}

export function PageHeader({
  title, subtitle, actions, eyebrow,
}: {
  title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode
}) {
  return (
    /*
     * `relative z-0` matters more than it looks. The action buttons carry
     * `position: relative` of their own (the `.btn` classes need it for their
     * ripples and insets), which lifts them into the sticky top bar's
     * stacking context — so a page's primary button rendered *over* the bar
     * and got clipped by it. Giving the header its own z-0 context keeps the
     * buttons painted with the page, underneath the bar, where they belong.
     */
    <div className="relative z-0 flex flex-wrap items-start justify-between
                    gap-4 mb-6">
      <div className="min-w-0">
        {eyebrow && (
          <div className="section-title mb-1.5 text-brand-600">{eyebrow}</div>
        )}
        <h1 className="text-3xl font-semibold text-ink tracking-tight truncate">
          {title}
        </h1>
        {subtitle && (
          <div className="text-sm text-ink-muted mt-1.5">{subtitle}</div>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  )
}

/** The wrapper every page body uses, so route changes share one entrance. */
export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      variants={STAGGER}
      initial="hidden"
      animate="visible"
      className={clsx('space-y-6', className)}
    >
      {children}
    </motion.div>
  )
}

/** A direct child of PageShell, so it arrives in sequence with its siblings. */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div variants={STAGGER_ITEM} className={className}>
      {children}
    </motion.div>
  )
}

/* ---------------------------------------------------------------- avatars */

const AVATAR_SIZES = {
  xs: 'w-6 h-6 text-2xs', sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-sm', lg: 'w-12 h-12 text-base',
} as const

/**
 * Initials on a tint derived from the name, so the same person is the same
 * colour everywhere without anyone storing a preference.
 */
export function Avatar({
  name, size = 'md', className,
}: { name?: string | null; size?: keyof typeof AVATAR_SIZES; className?: string }) {
  const label = (name || '?').trim()
  const initials = label
    .split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?'

  const TINTS = [
    'bg-brand-100 text-brand-700', 'bg-accent-100 text-accent-700',
    'bg-violet-100 text-violet-700', 'bg-amber-100 text-amber-700',
    'bg-sky-100 text-sky-700', 'bg-rose-100 text-rose-700',
  ]
  let hash = 0
  for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) | 0
  const tint = TINTS[Math.abs(hash) % TINTS.length]

  return (
    <span
      className={clsx(
        'rounded-full grid place-items-center font-semibold shrink-0 select-none',
        AVATAR_SIZES[size], tint, className,
      )}
      aria-hidden
    >
      {initials}
    </span>
  )
}

/* ----------------------------------------------------------------- badges */

const PROJECT_STATUS_STYLE: Record<ProjectStatus, string> = {
  DRAFT:      'bg-slate-100 text-slate-600',
  ACTIVE:     'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
  COMPLETED:  'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15',
  ON_HOLD:    'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15',
  TERMINATED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15',
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span className={clsx('badge badge-dot', PROJECT_STATUS_STYLE[status])}>
      {status.replace('_', ' ')}
    </span>
  )
}

const VECTOR_STYLE: Record<VectorStatus, { cls: string; icon: ReactNode; label: string }> = {
  NOT_REQUIRED: {
    cls: 'bg-slate-100 text-slate-600',
    icon: <X className="w-3 h-3" />, label: 'Not indexed',
  },
  PENDING: {
    cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15',
    icon: <Clock className="w-3 h-3" />, label: 'Queued',
  },
  PROCESSING: {
    cls: 'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15',
    icon: <Loader2 className="w-3 h-3 animate-spin" />, label: 'Indexing',
  },
  INDEXED: {
    cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
    icon: <CheckCircle2 className="w-3 h-3" />, label: 'In vector DB',
  },
  FAILED: {
    cls: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15',
    icon: <XCircle className="w-3 h-3" />, label: 'Index failed',
  },
}

export function VectorBadge({
  status, error,
}: { status: VectorStatus; error?: string | null }) {
  const s = VECTOR_STYLE[status]
  return (
    <span className={clsx('badge', s.cls)} title={error ?? undefined}>
      {s.icon}{s.label}
    </span>
  )
}

/**
 * The sector selector. The sector's own colour is kept — it is how the yard
 * identifies a job — but it is laid over white and carried by a tinted ring
 * and shadow rather than a flat fill, so four of them in a row no longer read
 * as a child's paint set.
 */
export function SectorPill({
  name, color, active, onClick, count,
}: {
  name: string; color: string; active?: boolean
  onClick?: () => void; count?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'group relative inline-flex items-center gap-2.5 pl-3 pr-3.5 h-10',
        'rounded-xl text-sm font-medium transition-all duration-200 ease-out',
        'bg-surface hover:-translate-y-0.5',
        active ? 'text-ink shadow-md' : 'text-slate-600 hover:text-ink shadow-sm',
      )}
      style={{
        boxShadow: active
          ? `0 0 0 1.5px ${color}, 0 8px 20px -8px ${color}`
          : undefined,
      }}
    >
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0 transition-transform
                   duration-200 group-hover:scale-110"
        style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${color}22` }}
      />
      {name}
      {count !== undefined && (
        <span className={clsx(
          'min-w-[1.25rem] px-1 h-5 grid place-items-center rounded-md text-2xs',
          'font-semibold tabular-nums transition-colors',
          active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600',
        )}>
          {count}
        </span>
      )}
    </button>
  )
}

/* ------------------------------------------------------------------ metrics */

/**
 * The KPI tile. Everything optional degrades quietly: no trend, no sparkline
 * and no hint still leaves a well-proportioned card.
 */
export function KpiCard({
  icon: Icon, label, value, hint, tone = 'brand', trend, onClick, footer,
}: {
  icon?: React.ComponentType<{ className?: string }>
  label: string
  value: ReactNode
  hint?: ReactNode
  tone?: 'brand' | 'accent' | 'emerald' | 'amber' | 'rose' | 'slate'
  trend?: { value: number; label?: string }
  onClick?: () => void
  footer?: ReactNode
}) {
  const TONES = {
    brand:   'from-brand-500 to-brand-600 shadow-brand-500/25',
    accent:  'from-accent-400 to-accent-600 shadow-accent-500/25',
    emerald: 'from-emerald-400 to-emerald-600 shadow-emerald-500/25',
    amber:   'from-amber-400 to-amber-500 shadow-amber-500/25',
    rose:    'from-rose-400 to-rose-500 shadow-rose-500/25',
    slate:   'from-slate-500 to-slate-700 shadow-slate-500/25',
  }

  const body = (
    <>
      {/* A wash of brand colour in the corner, barely there — it gives the
          card depth without another border. */}
      <div className="absolute inset-0 rounded-2xl bg-mesh opacity-0
                      group-hover:opacity-100 transition-opacity duration-300
                      pointer-events-none" />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="section-title">{label}</p>
          <p className="metric mt-2.5 truncate">{value}</p>
          {hint && <div className="text-xs text-ink-muted mt-1.5">{hint}</div>}
        </div>
        {Icon && (
          <div className={clsx(
            'w-10 h-10 rounded-xl grid place-items-center shrink-0 text-white',
            'bg-gradient-to-br shadow-lg transition-transform duration-200',
            'group-hover:scale-105 group-hover:-rotate-3',
            TONES[tone],
          )}>
            <Icon className="w-[1.125rem] h-[1.125rem]" />
          </div>
        )}
      </div>
      {trend && (
        <div className="relative mt-4 flex items-center gap-1.5">
          <span className={clsx(
            'badge',
            trend.value >= 0
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-rose-50 text-rose-700',
          )}>
            <ChevronUp className={clsx(
              'w-3 h-3', trend.value < 0 && 'rotate-180',
            )} />
            {Math.abs(trend.value)}%
          </span>
          {trend.label && (
            <span className="text-xs text-ink-subtle">{trend.label}</span>
          )}
        </div>
      )}
      {footer && <div className="relative mt-4">{footer}</div>}
    </>
  )

  /*
   * A KPI tile is always tilt-driven, clickable or not. It deliberately does
   * NOT take `card-interactive`: that class lifts the card from CSS `:hover`,
   * and the cursor writes the tilt to the same `transform` property — the two
   * would take turns winning and the tile would flicker. `card-tilt` carries
   * the shadow and timing; the cursor owns the transform alone.
   */
  const cls = clsx(
    'group relative overflow-hidden p-5 text-left w-full card card-tilt',
    onClick && 'cursor-pointer',
  )

  /*
   * `data-kpi` is what the cursor looks for to tilt the tile and brighten its
   * glow. A tile without an onClick is a plain `.card`, which the cursor does
   * not otherwise track, so `card-tilt` opts it in — the tilt is about the
   * surface, not about whether it happens to be clickable.
   */
  return onClick
    ? <button type="button" data-kpi onClick={onClick} className={cls}>{body}</button>
    : <div data-kpi className={cls}>{body}</div>
}

/** A proportion bar. `tone` colours the fill; the track is always neutral. */
export function ProgressBar({
  value, max = 100, tone = 'brand', size = 'md', label,
}: {
  value: number; max?: number
  tone?: 'brand' | 'accent' | 'amber' | 'rose' | 'slate'
  size?: 'sm' | 'md'; label?: string
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const FILL = {
    brand:  'bg-brand-gradient',
    accent: 'bg-gradient-to-r from-accent-400 to-accent-600',
    amber:  'bg-gradient-to-r from-amber-400 to-amber-500',
    rose:   'bg-gradient-to-r from-rose-400 to-rose-500',
    slate:  'bg-slate-400',
  }
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={clsx(
        'w-full rounded-full bg-slate-100 overflow-hidden',
        size === 'sm' ? 'h-1.5' : 'h-2',
      )}
    >
      <motion.div
        className={clsx('h-full rounded-full', FILL[tone])}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  )
}

/* ------------------------------------------------------------- navigation */

/**
 * Segmented tabs. The active pill is a shared layout element, so moving
 * between tabs slides it rather than cutting.
 */
export function Tabs<T extends string>({
  tabs, value, onChange, className,
}: {
  tabs: readonly { key: T; label: ReactNode; count?: number }[]
  value: T; onChange: (k: T) => void; className?: string
}) {
  return (
    <div role="tablist" className={clsx('segment', className)}>
      {tabs.map((t) => {
        const active = t.key === value
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={clsx('segment-item relative', active && 'text-ink')}
          >
            {active && (
              <motion.span
                layoutId="segment-active"
                className="absolute inset-0 rounded-lg bg-surface shadow-xs"
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              />
            )}
            <span className="relative">{t.label}</span>
            {t.count !== undefined && (
              <span className={clsx(
                'relative text-2xs tabular-nums px-1.5 rounded',
                active ? 'bg-brand-50 text-brand-700' : 'text-ink-subtle',
              )}>
                {t.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Breadcrumbs. The last entry is the current page and is not a link. */
export function Breadcrumbs({
  items,
}: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1 text-xs text-ink-muted min-w-0">
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={i} className="flex items-center gap-1 min-w-0">
              {i > 0 && (
                <ChevronRight className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
              )}
              {last || !item.to ? (
                <span
                  aria-current={last ? 'page' : undefined}
                  className="font-medium text-slate-700 truncate"
                >
                  {item.label}
                </span>
              ) : (
                <a
                  href={item.to}
                  className="hover:text-brand-700 transition-colors truncate"
                >
                  {item.label}
                </a>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * The bar above a table: search on the left, filters and actions on the
 * right. It exists so every list screen puts its controls in the same place.
 */
export function Toolbar({
  search, onSearch, placeholder = 'Search…', children, actions,
}: {
  search?: string; onSearch?: (v: string) => void; placeholder?: string
  children?: ReactNode; actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {onSearch && (
        <div className="relative flex-1 min-w-[16rem]">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2
                             text-ink-subtle pointer-events-none" />
          <input
            className="input pl-10 pr-9"
            value={search ?? ''}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md
                         text-ink-subtle hover:text-ink hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
      {children}
      {actions && <div className="flex items-center gap-2 ml-auto">{actions}</div>}
    </div>
  )
}

/**
 * The bar that appears when rows are selected. It is fixed to the bottom of
 * the viewport rather than pushed into the table, so it cannot scroll out of
 * reach on a long list.
 */
export function BulkBar({
  count, onClear, children,
}: { count: number; onClear: () => void; children?: ReactNode }) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-drawer"
          role="status"
        >
          <div className="flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-2xl
                          bg-slate-900 text-white shadow-xl">
            <span className="text-sm font-medium tabular-nums">
              {count} selected
            </span>
            <span className="w-px h-5 bg-white/15" />
            {children}
            <button
              onClick={onClear}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white
                         hover:bg-white/10 transition-colors"
              aria-label="Clear selection"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * A section that folds away, remembering whether it was open.
 *
 * A contract detail page collects everything the form asked for — eight
 * contact rows, chainage, milestones, forty dated fields. All of it matters
 * to someone, none of it matters to everyone, and shown at once it buries the
 * handful of facts that get looked at daily. Folding is what lets the page
 * answer "how is this contract doing?" first and "what is the S&T officer's
 * mobile?" on request.
 */
export function Collapsible({
  title, subtitle, icon: Icon, count, storageKey, defaultOpen = false,
  children, className,
}: {
  title: string
  subtitle?: string
  icon?: React.ComponentType<{ className?: string }>
  count?: number
  /** Where the open/closed choice is remembered. Omit for a one-off. */
  storageKey?: string
  defaultOpen?: boolean
  children: ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(() => {
    if (!storageKey) return defaultOpen
    try {
      const v = localStorage.getItem(`cms.section.${storageKey}`)
      return v === null ? defaultOpen : v === 'open'
    } catch { return defaultOpen }
  })

  function toggle() {
    setOpen((prev) => {
      const next = !prev
      if (storageKey) {
        try {
          localStorage.setItem(`cms.section.${storageKey}`, next ? 'open' : 'closed')
        } catch { /* fine */ }
      }
      return next
    })
  }

  return (
    <section className={clsx('card overflow-hidden', className)}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="group w-full flex items-center gap-3.5 px-6 py-4 text-left
                   transition-colors hover:bg-slate-50/70"
      >
        {Icon && (
          <div className={clsx(
            'w-9 h-9 rounded-xl grid place-items-center shrink-0 transition-colors',
            open ? 'bg-brand-soft text-brand-600 ring-1 ring-brand-500/10'
                 : 'bg-slate-100 text-ink-subtle group-hover:bg-slate-200',
          )}>
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-ink flex items-center gap-2">
            {title}
            {count !== undefined && (
              <span className="badge bg-slate-100 text-slate-600 tabular-nums">
                {count}
              </span>
            )}
          </h3>
          {subtitle && (
            <p className="text-xs text-ink-muted mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
        <ChevronDown className={clsx(
          'w-4 h-4 text-ink-subtle shrink-0 transition-transform duration-200',
          open && 'rotate-180',
        )} />
      </button>

      {/*
        Height is animated rather than toggled, so the page below settles
        instead of jumping. `hidden` on the inner wrapper would break that,
        so the content stays mounted and the overflow does the hiding.
      */}
      <motion.div
        initial={false}
        animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden"
      >
        <div className="px-6 pb-6 pt-1">{children}</div>
      </motion.div>
    </section>
  )
}

/* --------------------------------------------------------------- density */

export type Density = 'compact' | 'default' | 'relaxed'

/**
 * Row height for a table, remembered per browser.
 *
 * Which density someone wants depends on their screen far more than on the
 * data — a site engineer on a 13" laptop wants every row they can get, an
 * office desk wants room to read. So it is a preference, stored under a key
 * the caller supplies, rather than a setting or a fixed choice.
 */
export function useDensity(key: string): [Density, (d: Density) => void] {
  const storageKey = `cms.density.${key}`
  const [density, setDensity] = useState<Density>(() => {
    try { return (localStorage.getItem(storageKey) as Density) || 'default' }
    catch { return 'default' }
  })

  const set = (d: Density) => {
    setDensity(d)
    try { localStorage.setItem(storageKey, d) } catch { /* fine */ }
  }
  return [density, set]
}

/** The control for the hook above. */
export function DensityToggle({
  value, onChange,
}: { value: Density; onChange: (d: Density) => void }) {
  const OPTIONS: { key: Density; label: string; icon: typeof Rows2 }[] = [
    { key: 'compact', label: 'Compact', icon: Rows4 },
    { key: 'default', label: 'Default', icon: Rows3 },
    { key: 'relaxed', label: 'Relaxed', icon: Rows2 },
  ]
  return (
    <div className="segment" role="group" aria-label="Row density">
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          title={o.label}
          className={clsx('segment-item !px-2',
                          value === o.key && 'segment-item-active')}
        >
          <o.icon className="w-3.5 h-3.5" />
        </button>
      ))}
    </div>
  )
}

/**
 * Which columns are on screen, remembered per browser.
 *
 * A nineteen-column grid is unreadable for someone who only ever looks at
 * four of them. This lets each person put the rest away without the table
 * losing them for everyone.
 */
export function useColumns(key: string): {
  hidden: string[]
  visible: (col: string) => boolean
  toggle: (col: string) => void
  reset: () => void
} {
  const storageKey = `cms.columns.${key}`
  const [hidden, setHidden] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) ?? '[]') }
    catch { return [] }
  })

  const persist = (next: string[]) => {
    setHidden(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* fine */ }
  }

  return {
    hidden,
    visible: (col) => !hidden.includes(col),
    toggle: (col) => persist(
      hidden.includes(col) ? hidden.filter((c) => c !== col) : [...hidden, col],
    ),
    reset: () => persist([]),
  }
}

/** The menu for the hook above. */
export function ColumnMenu({
  columns, hidden, onToggle, onReset,
}: {
  columns: { key: string; label: string }[]
  hidden: string[]
  onToggle: (key: string) => void
  onReset: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="btn-secondary btn-sm"
      >
        <Columns3 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Columns</span>
        {hidden.length > 0 && (
          <span className="badge bg-brand-50 text-brand-700">{hidden.length}</span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <motion.div
              variants={POPOVER} initial="hidden" animate="visible" exit="exit"
              className="absolute right-0 mt-2 w-56 z-20 card !rounded-2xl
                         overflow-hidden origin-top-right"
            >
              <div className="flex items-center justify-between px-4 py-2.5
                              border-b hairline border-b-[1px]">
                <p className="section-title">Columns</p>
                {hidden.length > 0 && (
                  <button
                    onClick={onReset}
                    className="text-2xs font-semibold text-brand-700
                               hover:text-brand-800"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="p-1.5 max-h-72 scroll-area">
                {columns.map((c) => {
                  const on = !hidden.includes(c.key)
                  return (
                    <label
                      key={c.key}
                      className="flex items-center gap-2.5 px-2.5 h-9 rounded-lg
                                 text-xs font-medium text-slate-700 cursor-pointer
                                 hover:bg-slate-50 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => onToggle(c.key)}
                      />
                      {c.label}
                    </label>
                  )
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------- overlay plumbing */

/**
 * Everything an overlay owes the keyboard: Escape closes it, the page behind
 * it stops scrolling, and focus moves inside on open and back on close.
 *
 * Without the focus part a screen-reader user lands after the dialog in the
 * document and never hears it open.
 */
function useOverlay(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const restoreTo = useRef<HTMLElement | null>(null)

  /*
   * The close handler is read through a ref rather than depended on.
   *
   * Callers pass it inline — `onClose={() => setEditing(null)}` — so it is a
   * different function on every render. With it in the dependency array this
   * whole effect tore down and re-ran on each keystroke in a dialog that
   * holds its own state: the cleanup restored focus, and the re-run moved it
   * to the first focusable element, which is the close button. Typing a
   * second character was impossible.
   */
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  useEffect(() => {
    if (!open) return
    restoreTo.current = document.activeElement as HTMLElement | null

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current() }
      if (e.key !== 'Tab' || !ref.current) return

      // Keep Tab inside the overlay: from the last focusable it wraps to the
      // first, and Shift+Tab from the first wraps to the last.
      const focusable = ref.current.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // After the entrance frame, so the element exists to receive focus.
    const t = window.setTimeout(() => {
      const target = ref.current?.querySelector<HTMLElement>(
        '[data-autofocus],input:not([type="hidden"]),textarea,select,button',
      )
      target?.focus()
    }, 60)

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      window.clearTimeout(t)
      restoreTo.current?.focus?.()
    }
    // `open` only: see the comment on closeRef above.
  }, [open])

  return ref
}

/* ------------------------------------------------------------------ modal */

export function Modal({
  open, onClose, title, description, children, footer, size = 'md',
}: {
  open: boolean; onClose: () => void; title: string
  description?: string
  children: ReactNode; footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const ref = useOverlay(open, onClose)
  const width = {
    sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl',
  }[size]

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-modal flex items-start justify-center
                        overflow-y-auto overscroll-contain p-4 sm:p-8">
          <motion.div
            variants={FADE} initial="hidden" animate="visible" exit="exit"
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[3px]"
          />
          <motion.div
            ref={ref}
            variants={POP} initial="hidden" animate="visible" exit="exit"
            role="dialog" aria-modal="true" aria-label={title}
            className={clsx(
              'relative w-full my-auto bg-surface rounded-3xl shadow-xl',
              'ring-1 ring-slate-900/[0.06] overflow-hidden', width,
            )}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-ink truncate">{title}</h2>
                {description && (
                  <p className="text-xs text-ink-muted mt-1">{description}</p>
                )}
              </div>
              <button
                onClick={onClose}
                className="btn-ghost btn-icon btn-sm -mr-1.5 -mt-0.5"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 pb-6 max-h-[70vh] overflow-y-auto overscroll-contain">
              {children}
            </div>
            {footer && (
              <div className="flex justify-end gap-2 px-6 py-4 bg-slate-50/80
                              border-t hairline border-t-[1px]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/**
 * The detail drawer: a panel that slides in from the right rather than a
 * route change. Keeping the list behind it is the point — the user does not
 * lose their scroll position, their filters, or their place in the work.
 */
export function Drawer({
  open, onClose, title, subtitle, children, footer, size = 'md', badge,
}: {
  open: boolean; onClose: () => void; title: ReactNode
  subtitle?: ReactNode; badge?: ReactNode
  children: ReactNode; footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const ref = useOverlay(open, onClose)
  const width = {
    sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl',
  }[size]

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-drawer">
          <motion.div
            variants={FADE} initial="hidden" animate="visible" exit="exit"
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[3px]"
          />
          <motion.aside
            ref={ref}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING}
            role="dialog" aria-modal="true"
            className={clsx(
              'absolute inset-y-0 right-0 w-full flex flex-col bg-canvas',
              'shadow-xl sm:rounded-l-3xl overflow-hidden', width,
            )}
          >
            <header className="flex items-start gap-3 px-6 py-5 bg-surface
                               border-b hairline border-b-[1px] shrink-0">
              <div className="min-w-0 flex-1">
                {badge && <div className="mb-2">{badge}</div>}
                <h2 className="text-xl font-semibold text-ink truncate">{title}</h2>
                {subtitle && (
                  <div className="text-xs text-ink-muted mt-1">{subtitle}</div>
                )}
              </div>
              <button
                onClick={onClose}
                className="btn-ghost btn-icon btn-sm -mr-1.5"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="flex-1 scroll-area px-6 py-5">{children}</div>

            {footer && (
              <footer className="flex justify-end gap-2 px-6 py-4 bg-surface
                                 border-t hairline border-t-[1px] shrink-0">
                {footer}
              </footer>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function ConfirmDialog({
  open, title, message, confirmLabel = 'Delete', onConfirm, onCancel, busy,
}: {
  open: boolean; title: string; message: string; confirmLabel?: string
  onConfirm: () => void; onCancel: () => void; busy?: boolean
}) {
  return (
    <Modal
      open={open} onClose={onCancel} title={title} size="sm"
      footer={
        <Fragment>
          <button className="btn-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className="btn-danger" onClick={onConfirm} disabled={busy}>
            {busy && <Spinner className="w-4 h-4" />}{confirmLabel}
          </button>
        </Fragment>
      }
    >
      <div className="flex gap-4">
        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600
                        grid place-items-center shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-slate-600 leading-relaxed pt-2">{message}</p>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------- pagination */

export function Pagination({
  page, pages, total, pageSize, onPage, onPageSize,
}: {
  page: number; pages: number; total: number; pageSize: number
  onPage: (p: number) => void; onPageSize?: (n: number) => void
}) {
  if (total === 0) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  // A compact window around the current page, with ellipses at the edges.
  const numbers: (number | '…')[] = []
  const push = (n: number | '…') => numbers.push(n)
  if (pages <= 7) {
    for (let i = 1; i <= pages; i++) push(i)
  } else {
    push(1)
    if (page > 3) push('…')
    for (let i = Math.max(2, page - 1); i <= Math.min(pages - 1, page + 1); i++) push(i)
    if (page < pages - 2) push('…')
    push(pages)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3
                    border-t hairline border-t-[1px]">
      <p className="text-xs text-ink-muted">
        Showing <span className="font-semibold text-slate-700 tabular-nums">{from}–{to}</span>
        {' '}of <span className="font-semibold text-slate-700 tabular-nums">{total}</span>
      </p>

      <div className="flex items-center gap-3">
        {onPageSize && (
          <select
            className="input !w-auto !h-8 !text-xs !px-2.5 !pr-8"
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
            aria-label="Rows per page"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>{n} / page</option>
            ))}
          </select>
        )}
        <div className="flex items-center gap-1">
          <button
            className="btn-secondary btn-icon btn-sm" disabled={page <= 1}
            onClick={() => onPage(page - 1)} aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {numbers.map((n, i) =>
            n === '…' ? (
              <span key={`e${i}`} className="px-1.5 text-ink-subtle text-xs">…</span>
            ) : (
              <button
                key={n}
                onClick={() => onPage(n)}
                aria-current={n === page ? 'page' : undefined}
                className={clsx(
                  'w-8 h-8 rounded-md text-xs font-semibold tabular-nums transition-all',
                  n === page
                    ? 'bg-brand-gradient text-white shadow-glow'
                    : 'text-ink-muted hover:bg-slate-100 hover:text-ink',
                )}
              >
                {n}
              </button>
            ),
          )}
          <button
            className="btn-secondary btn-icon btn-sm" disabled={page >= pages}
            onClick={() => onPage(page + 1)} aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- sortable */

export function SortHeader({
  label, field, sortBy, sortDir, onSort, className,
}: {
  label: string; field: string; sortBy: string
  sortDir: 'asc' | 'desc'; onSort: (f: string) => void; className?: string
}) {
  const active = sortBy === field
  return (
    <th
      className={clsx('th', className)}
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        onClick={() => onSort(field)}
        className={clsx(
          'group inline-flex items-center gap-1.5 transition-colors',
          active ? 'text-brand-700' : 'hover:text-ink',
        )}
      >
        {label}
        {active ? (
          <ChevronUp className={clsx(
            'w-3 h-3 transition-transform duration-200',
            sortDir === 'desc' && 'rotate-180',
          )} />
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-0 group-hover:opacity-40
                                  transition-opacity" />
        )}
      </button>
    </th>
  )
}

/* ------------------------------------------------------------------ forms */

export function Field({
  label, required, hint, error, children, className,
}: {
  label: string; required?: boolean; hint?: string; error?: string
  children: ReactNode; className?: string
}) {
  return (
    <div className={className}>
      <label className="label">
        {label}
        {required && <span className="text-danger ml-0.5" aria-hidden>*</span>}
      </label>
      {children}
      {hint && !error && <p className="hint">{hint}</p>}
      {error && (
        <p className="error-text flex items-center gap-1" role="alert">
          <AlertTriangle className="w-3 h-3 shrink-0" />{error}
        </p>
      )}
    </div>
  )
}

/**
 * A titled group of fields. Long forms become unreadable as one flat column;
 * this is the unit that makes them scannable.
 */
export function FormSection({
  title, description, icon: Icon, children, className, id,
}: {
  title: string; description?: string
  icon?: React.ComponentType<{ className?: string }>
  children: ReactNode; className?: string
  /** An anchor, so a link can land on this section. */
  id?: string
}) {
  return (
    <section id={id} className={clsx('card p-6 scroll-mt-20', className)}>
      <header className="flex items-start gap-3.5 mb-5">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-600
                          grid place-items-center shrink-0
                          ring-1 ring-brand-500/10">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {description && (
            <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </header>
      {children}
    </section>
  )
}

/**
 * The progress indicator for a multi-step form. Steps behind the current one
 * are clickable, so going back to fix something does not mean starting over;
 * steps ahead are not, because they may depend on what is still unfilled.
 */
export function Stepper({
  steps, current, onStep,
}: {
  steps: readonly { key: string; label: string; hint?: string }[]
  current: number
  onStep?: (index: number) => void
}) {
  return (
    <ol className="flex items-start gap-1 overflow-x-auto overscroll-x-contain pb-1">
      {steps.map((s, i) => {
        const done = i < current
        const active = i === current
        const reachable = i <= current && !!onStep

        return (
          <li key={s.key} className="flex items-start flex-1 min-w-[7.5rem]">
            <button
              type="button"
              disabled={!reachable}
              onClick={() => reachable && onStep(i)}
              aria-current={active ? 'step' : undefined}
              className={clsx(
                'flex flex-col items-start gap-2 flex-1 text-left group',
                reachable && 'cursor-pointer',
              )}
            >
              <div className="flex items-center w-full gap-2">
                <span className={clsx(
                  'w-7 h-7 rounded-full grid place-items-center text-2xs shrink-0',
                  'font-semibold transition-all duration-300',
                  done && 'bg-brand-gradient text-white shadow-glow',
                  active && 'bg-surface text-brand-700 ring-2 ring-brand-500 shadow-sm',
                  !done && !active && 'bg-slate-100 text-ink-subtle',
                )}>
                  {done ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                </span>
                {i < steps.length - 1 && (
                  <span className="flex-1 h-0.5 rounded-full bg-slate-150
                                   bg-slate-100 overflow-hidden">
                    <motion.span
                      className="block h-full bg-brand-gradient"
                      initial={false}
                      animate={{ width: done ? '100%' : '0%' }}
                      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </span>
                )}
              </div>
              <div className="pr-3">
                <p className={clsx(
                  'text-xs font-semibold transition-colors',
                  active ? 'text-ink' : done ? 'text-slate-600' : 'text-ink-subtle',
                  reachable && 'group-hover:text-brand-700',
                )}>
                  {s.label}
                </p>
                {s.hint && (
                  <p className="text-2xs text-ink-subtle mt-0.5 hidden sm:block">
                    {s.hint}
                  </p>
                )}
              </div>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
