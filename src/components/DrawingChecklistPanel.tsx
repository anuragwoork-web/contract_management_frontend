import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Download,
  HelpCircle, History, Maximize2, MoveHorizontal, Plus, RotateCcw, Save,
  Search, Trash2, X, ZoomIn, ZoomOut,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { checklistApi } from '@/api/endpoints'
import { ConfirmDialog, EmptyState, Modal, PageLoader } from '@/components/ui'
import NoSectorTemplate from '@/components/NoSectorTemplate'
import { usePermission } from '@/store/auth'
import { fmtDate, fmtDateTime } from '@/utils/format'
import type {
  Checkpoint, CheckpointGroup, ChecklistItem, ChecklistType, Project,
  StatusChange,
} from '@/types'

/** A colour per permitted word, so a filled grid can be read at a glance. */
const VALUE_STYLE: Record<string, string> = {
  RECEIVED: 'bg-violet-100 text-violet-900',
  'RETURNED WITH REMARKS': 'bg-amber-100 text-amber-900',
  SIGNED: 'bg-sky-100 text-sky-900',
  APPROVED: 'bg-emerald-100 text-emerald-900',
  NA: 'bg-slate-100 text-slate-600',
  // No longer offered, but a cell that already holds one keeps it.
  YES: 'bg-slate-100 text-slate-500 italic',
  NO: 'bg-slate-100 text-slate-500 italic',
}

/** The rule between the Drawing and Design bands, down the whole grid. */
const BAND_RULE = 'border-l-2 border-l-slate-500'

/* ------------------------------------------------------------------- grid */

/**
 * One drawing type's block. Rendered identically on the tab and inside the
 * full-screen view, from the same state, so an edit made in either is the
 * same unsaved edit.
 */
function TypeGrid({
  dtype, groups, checkpoints, options, canEdit, collapsed, onToggle,
  onAddRow, addBusy, onName, onValue, onRemark, onDelete, onHistory,
}: {
  dtype: ChecklistType
  groups: CheckpointGroup[]
  checkpoints: Checkpoint[]
  options: string[]
  canEdit: boolean
  collapsed: boolean
  onToggle: () => void
  onAddRow: () => void
  addBusy: boolean
  onName: (itemId: string, name: string) => void
  onValue: (itemId: string, key: string, value: string) => void
  onRemark: (itemId: string, remark: string) => void
  onDelete: (item: ChecklistItem) => void
  /** Open the status history of one cell. */
  onHistory: (item: ChecklistItem, checkpoint: Checkpoint) => void
}) {
  // The first checkpoint of every band after the first: a rule runs down
  // the grid there, so Drawing and Design read as two separate blocks.
  const bandStarts = new Set(
    groups.slice(1).map((g) => g.checkpoints[0]?.key).filter(Boolean))
  return (
    <div className="card">
      <div className="px-4 py-3 border-b hairline border-b-[1px] flex flex-wrap
                      items-center justify-between gap-2">
        <button
          className="flex items-center gap-2 font-semibold text-ink"
          onClick={onToggle}
        >
          {collapsed
            ? <ChevronRight className="w-4 h-4" />
            : <ChevronDown className="w-4 h-4" />}
          {dtype.label}
          <span className="badge bg-slate-100 text-slate-600">
            {dtype.items.length}
          </span>
        </button>
        {canEdit && (
          <button className="btn-secondary btn-sm" disabled={addBusy}
                  onClick={onAddRow}>
            <Plus className="w-4 h-4" />Add row
          </button>
        )}
      </div>

      {!collapsed && (
        dtype.items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-ink-muted">
            No rows yet. Add one for each {dtype.label.toLowerCase()} on
            this project.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th sticky left-0 bg-slate-50 z-10 min-w-[220px]">
                    Description
                  </th>
                  {groups.map((g, i) => (
                    <th key={g.key}
                        className={clsx('th text-center',
                                        i > 0 ? BAND_RULE
                                              : 'border-l border-slate-200')}
                        colSpan={g.checkpoints.length}>
                      {g.label}
                    </th>
                  ))}
                  <th className="th min-w-[160px]">Remark</th>
                  {canEdit && <th className="th w-12" />}
                </tr>
                <tr>
                  <th className="th sticky left-0 bg-slate-50 z-10" />
                  {checkpoints.map((c) => (
                    <th key={c.key}
                        className={clsx('th text-[10px] leading-tight',
                                        'min-w-[124px] align-bottom',
                                        bandStarts.has(c.key) && BAND_RULE)}
                        title={c.label}>
                      {c.label}
                    </th>
                  ))}
                  <th className="th" />
                  {canEdit && <th className="th" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dtype.items.map((item) => (
                  <tr key={item.id} className="row-hover">
                    <td className="td sticky left-0 bg-white z-10">
                      <input
                        className="input py-1 text-sm w-full min-w-[200px]"
                        value={item.name}
                        disabled={!canEdit}
                        onChange={(e) => onName(item.id, e.target.value)}
                      />
                    </td>
                    {checkpoints.map((c) => {
                      const value = item.values[c.key] || ''
                      const cellClass = clsx('td px-1',
                                             bandStarts.has(c.key) && BAND_RULE)
                      // TDC is the target date of completion, not a state:
                      // the status words do not apply to it.
                      if (c.type === 'date') {
                        return (
                          <td key={c.key} className={cellClass}>
                            <input
                              type="date"
                              className="input py-1 px-1 text-2xs text-center
                                         min-w-[104px]"
                              value={value}
                              disabled={!canEdit}
                              title={`${c.label}${value ? ` — ${value}` : ''}`}
                              onChange={(e) =>
                                onValue(item.id, c.key, e.target.value)}
                            />
                          </td>
                        )
                      }
                      // A word from the old list (YES, NO) stays visible in
                      // the cell that holds it, but cannot be picked again.
                      const retired = Boolean(value) && !options.includes(value)
                      const changes = item.history?.[c.key] ?? []
                      const last = changes[changes.length - 1]
                      return (
                        <td key={c.key} className={cellClass}>
                          <div className="flex items-center gap-0.5">
                          <select
                            className={clsx(
                              'input py-1 px-1 text-2xs text-center flex-1 min-w-0',
                              'appearance-none cursor-pointer',
                              VALUE_STYLE[value] || '')}
                            value={value}
                            disabled={!canEdit}
                            title={`${c.label}${value ? ` — ${value}` : ''}`}
                            onChange={(e) =>
                              onValue(item.id, c.key, e.target.value)}
                          >
                            <option value="">—</option>
                            {retired && (
                              <option value={value} disabled>
                                {value} (no longer used)
                              </option>
                            )}
                            {options.map((o) => (
                              <option key={o} value={o}>{o}</option>
                            ))}
                          </select>
                          {/* The cell's status history: every change, its
                              date and who made it. Tinted once there is one. */}
                          <button
                            type="button"
                            onClick={() => onHistory(item, c)}
                            aria-label={`Status history — ${item.name}, ${c.label}`}
                            title={last
                              ? `${changes.length} change${changes.length === 1 ? '' : 's'}`
                                + (last.date ? ` · last on ${fmtDate(last.date)}` : '')
                                + (last.by ? ` by ${last.by}` : '')
                              : 'Status history'}
                            className={clsx(
                              'shrink-0 p-0.5 rounded hover:bg-slate-100',
                              changes.length ? 'text-brand-600' : 'text-slate-300',
                            )}
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          </div>
                        </td>
                      )
                    })}
                    <td className="td">
                      <input
                        className="input py-1 text-xs w-full min-w-[140px]"
                        value={item.remark ?? ''}
                        disabled={!canEdit}
                        placeholder="Optional"
                        onChange={(e) => onRemark(item.id, e.target.value)}
                      />
                    </td>
                    {canEdit && (
                      <td className="td text-right">
                        <button
                          className="btn-ghost btn-sm text-rose-600"
                          title="Remove this row"
                          onClick={() => onDelete(item)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}

/* ---------------------------------------------------------- status history */

/** Today in the browser's own calendar, as a date input wants it. */
function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Every change of one status cell: what it became, the day it took effect,
 * who made it and when it was recorded — newest first.
 *
 * The date is the one thing that can be corrected, because the day a drawing
 * was signed is often not the day someone entered it. A date may not be in
 * the future, nor out of order with the changes either side of it; the
 * server holds the same rules, these only stop the obvious before a request.
 */
function StatusHistoryDialog({
  open, onClose, rowName, typeLabel, checkpoint, saved, savedValue,
  unsavedValue, canEdit, busy, onSetDate,
}: {
  open: boolean
  onClose: () => void
  rowName: string
  typeLabel: string
  checkpoint: Checkpoint | null
  /** The history as stored, oldest first. */
  saved: StatusChange[]
  /** The cell's value as stored. */
  savedValue: string
  /** The cell's value in the grid, if edited and not yet saved. */
  unsavedValue: string | null
  canEdit: boolean
  busy: boolean
  onSetDate: (index: number, date: string) => void
}) {
  // A cell set before history was kept still has a story to show: its
  // current value, undated, which can be given a date (index 0).
  const entries: StatusChange[] = saved.length
    ? saved
    : savedValue ? [{ value: savedValue, date: null, legacy: true }] : []
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  useEffect(() => { setDrafts({}) }, [open, saved])
  const today = todayIso()

  return (
    <Modal
      open={open} onClose={onClose} size="lg"
      title="Status history"
      description={checkpoint ? `${typeLabel} · ${rowName} · ${checkpoint.label}` : ''}
      footer={<button className="btn-secondary" onClick={onClose}>Close</button>}
    >
      {unsavedValue !== null && (
        <p className="mb-4 text-xs text-amber-800 bg-amber-50 border border-amber-200
                      rounded-lg px-3 py-2 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          Unsaved change to <b>{unsavedValue || 'blank'}</b> — it is added here,
          dated today, when you save the grid. You can correct its date after.
        </p>
      )}

      {entries.length === 0 ? (
        <p className="text-sm text-ink-muted py-6 text-center">
          No status has been set in this cell yet.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="w-full">
            <thead>
              <tr>
                <th className="th">Status</th>
                <th className="th">Date</th>
                <th className="th">Changed by</th>
                <th className="th">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((entry, index) => ({ entry, index }))
                .reverse()
                .map(({ entry, index }) => {
                  // Keep the history in order: not before the change before
                  // it, not after the one after it, and never in the future.
                  const before = entries.slice(0, index).map((e) => e.date)
                    .filter(Boolean).pop() as string | undefined
                  const after = entries.slice(index + 1).map((e) => e.date)
                    .find(Boolean) as string | undefined
                  const max = after && after < today ? after : today
                  const draft = drafts[index] ?? entry.date ?? ''
                  const changed = draft !== (entry.date ?? '')
                  const invalid = Boolean(draft) && (draft > max
                    || (before !== undefined && draft < before))
                  return (
                    <tr key={index} className="row-hover">
                      <td className="td">
                        <span className={clsx('badge text-2xs',
                          VALUE_STYLE[entry.value] || 'bg-slate-100 text-slate-500')}>
                          {entry.value || 'Cleared'}
                        </span>
                        {index === entries.length - 1 && (
                          <span className="ml-2 text-2xs text-ink-subtle">current</span>
                        )}
                      </td>
                      <td className="td">
                        {canEdit ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="date" className="input py-1 text-xs w-40"
                              value={draft} max={max} min={before}
                              onChange={(e) => setDrafts((d) => ({
                                ...d, [index]: e.target.value }))}
                            />
                            {changed && (
                              <button
                                className="btn-primary btn-xs"
                                disabled={busy || !draft || invalid}
                                onClick={() => onSetDate(index, draft)}
                              >
                                Save
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm">
                            {entry.date ? fmtDate(entry.date) : 'Not recorded'}
                          </span>
                        )}
                        {invalid && (
                          <p className="text-2xs text-rose-600 mt-1">
                            {draft > today ? 'Cannot be a future date.'
                              : 'Must stay in order with the other changes.'}
                          </p>
                        )}
                        {entry.date_set_by && !changed && (
                          <p className="text-2xs text-ink-subtle mt-1">
                            Date set by {entry.date_set_by}
                          </p>
                        )}
                      </td>
                      <td className="td text-sm">
                        {entry.legacy
                          ? <span className="text-ink-subtle">
                              Set before history was kept
                            </span>
                          : entry.by || '—'}
                      </td>
                      <td className="td text-xs text-ink-muted whitespace-nowrap">
                        {entry.recorded_at ? fmtDateTime(entry.recorded_at) : '—'}
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------ full screen */

const ZOOM_STEPS = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5]
const ZOOM_MIN = ZOOM_STEPS[0]
const ZOOM_MAX = ZOOM_STEPS[ZOOM_STEPS.length - 1]
const ZOOM_KEY = 'drawing-checklist-zoom'

function readStoredZoom(): number | null {
  try {
    const v = parseFloat(window.localStorage.getItem(ZOOM_KEY) || '')
    return v >= ZOOM_MIN && v <= ZOOM_MAX ? v : null
  } catch {
    return null   // private window, or site data blocked
  }
}

/**
 * The checklist at whatever size it takes to read it.
 *
 * Nineteen checkpoints plus a description and a remark do not fit a tab that
 * is already sharing the page with a header and a sidebar, and reading a grid
 * a column at a time defeats the point of a grid. This is the same grid, from
 * the same state — editing works exactly as it does on the tab — on a surface
 * that gives it the whole window, with a zoom that trades legibility for how
 * much lands in one frame.
 *
 * Zoom is CSS `zoom`, not `transform: scale()`: it reflows, so the scrollbars
 * measure the real content, the sticky description column stays put, and the
 * dropdowns stay clickable where they are drawn.
 */
function FullScreenChecklist({
  onClose, title, meta, search, onSearch, canEdit, dirty, saving, onSave,
  children,
}: {
  onClose: () => void
  title: string
  meta: string
  search: string
  onSearch: (s: string) => void
  canEdit: boolean
  dirty: boolean
  saving: boolean
  onSave: () => void
  children: React.ReactNode
}) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const stored = useRef(readStoredZoom())
  const [zoom, setZoom] = useState(stored.current ?? 1)

  const clamp = (z: number) =>
    Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100

  /**
   * Scale so the widest block fits the window.
   *
   * The tables are `w-full`, so a table always reports the width of its own
   * scroller however cramped it is; what has to be measured is the width the
   * columns actually need, which is the scroller's `scrollWidth` with no zoom
   * applied. So drop the zoom, read, put it back — the write and the read
   * happen in one frame, so nothing flashes.
   */
  function fitWidth() {
    const el = bodyRef.current
    const inner = el?.firstElementChild as HTMLElement | null
    if (!el || !inner) return
    const previous = inner.style.zoom
    inner.style.zoom = '1'
    const need = Math.max(0, ...[...el.querySelectorAll('.table-wrap')]
      .map((w) => w.scrollWidth))
    inner.style.zoom = previous
    if (need <= 0) return
    setZoom(clamp((el.clientWidth - 24) / need))
  }

  // With no remembered preference, open at the size that shows the most —
  // which is the whole reason this view exists.
  useLayoutEffect(() => {
    if (stored.current === null) fitWidth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    try { window.localStorage.setItem(ZOOM_KEY, String(zoom)) } catch { /* fine */ }
  }, [zoom])

  function zoomBy(dir: 1 | -1) {
    if (dir > 0) {
      setZoom(ZOOM_STEPS.find((s) => s > zoom + 0.001) ?? ZOOM_MAX)
    } else {
      const below = ZOOM_STEPS.filter((s) => s < zoom - 0.001)
      setZoom(below.length ? below[below.length - 1] : ZOOM_MIN)
    }
  }

  // The page behind must not scroll while this covers it.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(); return }
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1) }
      else if (e.key === '-') { e.preventDefault(); zoomBy(-1) }
      else if (e.key === '0') { e.preventDefault(); setZoom(1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Through a portal to <body>: a full-screen overlay must not inherit the
  // stacking, clipping or — as this one did — the `space-y` margin of
  // whatever container happened to render it.
  return createPortal((
    <div className="fixed inset-0 z-40 bg-slate-100 flex flex-col"
         role="dialog" aria-modal="true" aria-label={title}>
      {/* Toolbar */}
      <div className="shrink-0 bg-white border-b hairline border-b-[1px] px-4 py-2.5
                      flex flex-wrap items-center gap-2">
        <div className="min-w-0 mr-auto">
          <h2 className="font-semibold text-ink truncate">{title}</h2>
          <p className="text-xs text-ink-muted">{meta}</p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2
                             text-ink-subtle" />
          <input className="input pl-9 w-44" placeholder="Find a row…"
                 value={search} onChange={(e) => onSearch(e.target.value)} />
        </div>

        <div className="flex items-center gap-1 rounded-lg hairline border
                        bg-white px-1 py-0.5">
          <button className="btn-ghost btn-sm" onClick={() => zoomBy(-1)}
                  disabled={zoom <= ZOOM_MIN}
                  title="Zoom out — more of the grid, smaller (Ctrl -)">
            <ZoomOut className="w-4 h-4" />
          </button>
          <button className="text-xs font-medium text-slate-700 w-12 text-center
                             hover:text-brand-700"
                  onClick={() => setZoom(1)} title="Back to 100% (Ctrl 0)">
            {Math.round(zoom * 100)}%
          </button>
          <button className="btn-ghost btn-sm" onClick={() => zoomBy(1)}
                  disabled={zoom >= ZOOM_MAX}
                  title="Zoom in — larger, less of the grid (Ctrl +)">
            <ZoomIn className="w-4 h-4" />
          </button>
          <button className="btn-ghost btn-sm" onClick={fitWidth}
                  title="Fit the whole width in one frame">
            <MoveHorizontal className="w-4 h-4" />
          </button>
        </div>

        {canEdit && (
          <button className="btn-primary btn-sm" disabled={!dirty || saving}
                  onClick={onSave}>
            <Save className="w-4 h-4" />{dirty ? 'Save changes' : 'Saved'}
          </button>
        )}
        <button className="btn-secondary btn-sm" onClick={onClose}
                title="Close (Esc)">
          <X className="w-4 h-4" />Close
        </button>
      </div>

      {/* The grid itself */}
      <div ref={bodyRef}
           className="flex-1 min-h-0 overflow-auto overscroll-contain p-3">
        <div className="space-y-3" style={{ zoom }}>
          {children}
        </div>
      </div>

      <p className="shrink-0 bg-white border-t hairline border-t-[1px] px-4 py-1.5
                    text-2xs text-ink-muted">
        Zoom out to bring more checkpoints into one frame; the dropdowns keep
        working at any size. <kbd>Ctrl</kbd> <kbd>-</kbd> / <kbd>+</kbd> /{' '}
        <kbd>0</kbd> also work, and <kbd>Esc</kbd> closes. The size you pick is
        remembered.
      </p>
    </div>
  ), document.body)
}

/* ------------------------------------------------------------------ panel */

export default function DrawingChecklistPanel({ project }: { project: Project }) {
  const projectId = project.id
  const queryClient = useQueryClient()
  const { can } = usePermission()
  const canEdit = can('checklist.update')
  const canReset = can('checklist.reset')

  const [types, setTypes] = useState<ChecklistType[]>([])
  const [dirty, setDirty] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [search, setSearch] = useState('')
  const [fullScreen, setFullScreen] = useState(false)
  const [deleteItem, setDeleteItem] = useState<
    { item: ChecklistItem; typeLabel: string } | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [historyOf, setHistoryOf] = useState<
    { typeKey: string; typeLabel: string; itemId: string; checkpoint: Checkpoint }
    | null>(null)
  // Set when a fresh copy arrives that should only update the history, not
  // throw away edits that have not been saved yet.
  const keepLocalEdits = useRef(false)

  const { data, isLoading } = useQuery({
    queryKey: ['drawing-checklist', projectId],
    queryFn: () => checklistApi.get(projectId),
  })

  // Take a local copy to edit; the server's copy is the one that counts.
  useEffect(() => {
    if (!data) return
    if (keepLocalEdits.current) {
      keepLocalEdits.current = false
      const fresh = new Map(data.drawing_types
        .flatMap((t) => t.items).map((i) => [i.id, i.history]))
      setTypes((prev) => prev.map((t) => ({
        ...t,
        items: t.items.map((i) => ({ ...i, history: fresh.get(i.id) ?? i.history })),
      })))
      return
    }
    setTypes(data.drawing_types)
    setDirty(false)
  }, [data])

  const checkpoints = useMemo(
    () => (data?.groups ?? []).flatMap((g) => g.checkpoints), [data])

  function apply(next: ChecklistType[]) {
    setTypes(next)
    setDirty(true)
  }

  const save = useMutation({
    mutationFn: () => checklistApi.save(projectId, types.map((t) => ({
      key: t.key,
      items: t.items.map((i) => ({
        id: i.id, name: i.name, values: i.values, remark: i.remark ?? '',
      })),
    }))),
    onSuccess: (fresh) => {
      queryClient.setQueryData(['drawing-checklist', projectId], fresh)
      setDirty(false)
      toast.success('Checklist saved')
    },
    onError: (e: { response?: { data?: { detail?: string } } }) =>
      toast.error(e.response?.data?.detail || 'Could not save the checklist'),
  })

  const addRow = useMutation({
    mutationFn: (typeKey: string) => checklistApi.addItem(projectId, typeKey),
    onSuccess: (fresh) => {
      queryClient.setQueryData(['drawing-checklist', projectId], fresh)
      toast.success('Row added')
    },
    onError: () => toast.error('Could not add the row'),
  })

  const removeRow = useMutation({
    mutationFn: (itemId: string) => checklistApi.removeItem(projectId, itemId),
    onSuccess: (fresh) => {
      queryClient.setQueryData(['drawing-checklist', projectId], fresh)
      setDeleteItem(null)
      toast.success('Row removed')
    },
    onError: () => toast.error('Could not remove the row'),
  })

  const setHistoryDate = useMutation({
    mutationFn: (body: { item_id: string; checkpoint: string; index: number;
                         date: string }) =>
      checklistApi.setHistoryDate(projectId, body),
    onSuccess: (fresh) => {
      // Only the history changed on the server; keep any grid edits.
      keepLocalEdits.current = dirty
      queryClient.setQueryData(['drawing-checklist', projectId], fresh)
      toast.success('Date updated')
    },
    onError: (e: { response?: { data?: { detail?: string } } }) =>
      toast.error(e.response?.data?.detail || 'Could not update the date'),
  })

  const reset = useMutation({
    mutationFn: () => checklistApi.reset(projectId),
    onSuccess: (fresh) => {
      queryClient.setQueryData(['drawing-checklist', projectId], fresh)
      setResetOpen(false)
      toast.success('Checklist rebuilt from the template')
    },
    onError: () => toast.error('Could not rebuild the checklist'),
  })

  async function download() {
    try {
      const { url, filename } = await checklistApi.exportBlob(projectId)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      toast.success('Downloaded')
    } catch {
      toast.error('Could not download the checklist')
    }
  }

  function setValue(typeKey: string, itemId: string, key: string, value: string) {
    apply(types.map((t) => t.key !== typeKey ? t : {
      ...t,
      items: t.items.map((i) => i.id !== itemId ? i : {
        ...i, values: { ...i.values, [key]: value },
      }),
    }))
  }

  function setName(typeKey: string, itemId: string, name: string) {
    apply(types.map((t) => t.key !== typeKey ? t : {
      ...t,
      items: t.items.map((i) => i.id !== itemId ? i : { ...i, name }),
    }))
  }

  function setRemark(typeKey: string, itemId: string, remark: string) {
    apply(types.map((t) => t.key !== typeKey ? t : {
      ...t,
      items: t.items.map((i) => i.id !== itemId ? i : { ...i, remark }),
    }))
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return types
    return types
      .map((t) => ({
        ...t,
        items: t.items.filter((i) => i.name.toLowerCase().includes(q)),
      }))
      .filter((t) => t.items.length > 0 || t.label.toLowerCase().includes(q))
  }, [types, search])

  if (isLoading) return <PageLoader label="Loading the checklist" />
  // `available: false` is the sector having no checklist template, which is
  // an ordinary state — the grid this project would be built from has simply
  // not been authored yet.
  if (!data || data.available === false) {
    return (
      <NoSectorTemplate
        kind="drawing checklist"
        sector={data?.sector_name ?? project.sector?.name}
      />
    )
  }

  /*
   * A grid is rows by columns. A template with checkpoints but no drawing
   * types has no rows to draw, so the tab rendered a heading and nothing
   * else — which reads as the checklist being broken rather than unfinished.
   */
  if (data.drawing_types.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={<AlertTriangle className="w-6 h-6" />}
          title="This checklist has no drawing types yet"
          description={
            `${project.sector?.name ?? "The project's sector"} has a checklist `
            + 'with its checkpoints set up, but nothing to report them against. '
            + 'Add the drawing types — the structures this sector builds — and '
            + 'each becomes a row here.'
          }
          action={can('template.manage') ? (
            <Link to="/admin/templates" className="btn-primary">
              Add drawing types
            </Link>
          ) : (
            <p className="text-xs text-ink-subtle">
              An administrator adds these under Administration · Templates.
            </p>
          )}
        />
      </div>
    )
  }

  const counts = data.counts
  const pct = counts.cells ? Math.round((counts.filled / counts.cells) * 100) : 0
  const options = data.options
  const meta = `${counts.rows} row${counts.rows === 1 ? '' : 's'} · `
    + `${counts.filled} of ${counts.cells} checkpoints filled (${pct}%)`
    + (data.updated_at ? ` · saved ${fmtDateTime(data.updated_at)}` : '')

  // One block per drawing type, rendered the same on the tab and full screen.
  const blocks = visible.map((dtype) => (
    <TypeGrid
      key={dtype.key}
      dtype={dtype}
      groups={data.groups ?? []}
      checkpoints={checkpoints}
      options={options}
      canEdit={canEdit}
      collapsed={!!collapsed[dtype.key]}
      onToggle={() => setCollapsed((c) => ({
        ...c, [dtype.key]: !c[dtype.key] }))}
      onAddRow={() => addRow.mutate(dtype.key)}
      addBusy={addRow.isPending}
      onName={(id, name) => setName(dtype.key, id, name)}
      onValue={(id, key, value) => setValue(dtype.key, id, key, value)}
      onRemark={(id, remark) => setRemark(dtype.key, id, remark)}
      onDelete={(item) => setDeleteItem({ item, typeLabel: dtype.label })}
      onHistory={(item, checkpoint) => setHistoryOf({
        typeKey: dtype.key, typeLabel: dtype.label, itemId: item.id, checkpoint })}
    />
  ))

  // The cell the history popup is about: as stored, and as in the grid now.
  const savedItem = historyOf
    ? data.drawing_types.find((t) => t.key === historyOf.typeKey)
        ?.items.find((i) => i.id === historyOf.itemId)
    : undefined
  const localItem = historyOf
    ? types.find((t) => t.key === historyOf.typeKey)
        ?.items.find((i) => i.id === historyOf.itemId)
    : undefined
  const historyKey = historyOf?.checkpoint.key ?? ''
  const savedValue = savedItem?.values[historyKey] ?? ''
  const localValue = localItem?.values[historyKey] ?? savedValue

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-ink">{data.title}</h3>
          <p className="text-xs text-ink-muted mt-0.5">{meta}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2
                               text-ink-subtle" />
            <input className="input pl-9 w-48" placeholder="Find a row…"
                   value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="btn-secondary btn-sm"
                  onClick={() => setFullScreen(true)}
                  title="Open the grid full screen, with zoom">
            <Maximize2 className="w-4 h-4" />Full screen
          </button>
          <button className="btn-secondary btn-sm" onClick={download}>
            <Download className="w-4 h-4" />Excel
          </button>
          {canReset && (
            <button className="btn-secondary btn-sm"
                    onClick={() => setResetOpen(true)}>
              <RotateCcw className="w-4 h-4" />Reset
            </button>
          )}
          {canEdit && (
            <button className="btn-primary btn-sm"
                    disabled={!dirty || save.isPending}
                    onClick={() => save.mutate()}>
              <Save className="w-4 h-4" />
              {dirty ? 'Save changes' : 'Saved'}
            </button>
          )}
        </div>
      </div>

      {!data.template_is_current && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200
                      rounded-lg px-3 py-2 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          This checklist was built from version {data.template_version} of the
          template, and the workbook has been re-imported since. Your entries
          are untouched; use Reset only if you want the newer shape and are
          content to lose them.
        </p>
      )}

      {/* The grid, one block per drawing type. While the full-screen view is
          up it owns these blocks: the page behind is covered anyway, and
          mounting the same nineteen-column grid twice doubles the DOM for
          nothing. The edits live in this component's state either way. */}
      {!fullScreen && blocks}

      <p className="text-xs text-ink-muted flex items-start gap-1.5">
        <HelpCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        {data.note || 'Only the listed options may be used in a checkpoint.'}
        {' '}Rows are yours to add and rename as the work goes on — one per
        bridge, station or level crossing. <b>Full screen</b> opens the same
        grid on the whole window, where zooming out brings more checkpoints
        into a single frame. <b>Excel</b> downloads the sheet in its original
        layout, with the same dropdowns on every cell.
      </p>

      {dirty && canEdit && !fullScreen && (
        <div className="sticky bottom-4 flex justify-center">
          <div className="bg-slate-900 text-white rounded-full px-4 py-2
                          shadow-lg flex items-center gap-3 text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-300" />
            Unsaved changes
            <button className="btn-primary btn-sm" disabled={save.isPending}
                    onClick={() => save.mutate()}>
              <CheckCircle2 className="w-4 h-4" />Save
            </button>
          </div>
        </div>
      )}

      {fullScreen && (
        <FullScreenChecklist
          onClose={() => setFullScreen(false)}
          title={data.title}
          meta={meta}
          search={search}
          onSearch={setSearch}
          canEdit={canEdit}
          dirty={dirty}
          saving={save.isPending}
          onSave={() => save.mutate()}
        >
          {blocks}
        </FullScreenChecklist>
      )}

      <ConfirmDialog
        open={deleteItem !== null}
        title="Remove row"
        message={`Remove "${deleteItem?.item.name}" from
                  ${deleteItem?.typeLabel}? Its answers are lost.`}
        confirmLabel="Remove"
        busy={removeRow.isPending}
        onCancel={() => setDeleteItem(null)}
        onConfirm={() => deleteItem && removeRow.mutate(deleteItem.item.id)}
      />

      <StatusHistoryDialog
        open={historyOf !== null}
        onClose={() => setHistoryOf(null)}
        rowName={localItem?.name ?? savedItem?.name ?? ''}
        typeLabel={historyOf?.typeLabel ?? ''}
        checkpoint={historyOf?.checkpoint ?? null}
        saved={savedItem?.history?.[historyKey] ?? []}
        savedValue={savedValue}
        unsavedValue={localValue !== savedValue ? localValue : null}
        canEdit={canEdit && Boolean(savedItem)}
        busy={setHistoryDate.isPending}
        onSetDate={(index, date) => historyOf && setHistoryDate.mutate({
          item_id: historyOf.itemId, checkpoint: historyKey, index, date })}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Rebuild from the template"
        message="This discards every answer and every row you have added, and
                 starts again with one row per drawing type. It cannot be undone."
        confirmLabel="Rebuild"
        busy={reset.isPending}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => reset.mutate()}
      />
    </div>
  )
}
