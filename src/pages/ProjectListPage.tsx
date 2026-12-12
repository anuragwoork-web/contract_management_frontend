import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { motion } from 'framer-motion'
import {
  Activity, Building2, CalendarClock, Eye, FileStack, FileText, IndianRupee,
  LayoutGrid, Plus, Rows3, SlidersHorizontal, X,
} from 'lucide-react'
import { contractorApi, projectApi, sectorApi } from '@/api/endpoints'
import type { ProjectListItem } from '@/types'
import {
  CardSkeleton, Drawer, EmptyState, Pagination, PageHeader, SectorPill,
  ColumnMenu, DensityToggle, SortHeader, Stagger, StatusBadge, TableSkeleton,
  Toolbar, useColumns, useDensity,
} from '@/components/ui'
import ProjectCard from '@/components/ProjectCard'
import ProgressReportDialog from '@/components/ProgressReportDialog'
import { STAGGER } from '@/components/motion'
import { usePermission } from '@/store/auth'
import { fmtCrore, fmtDate } from '@/utils/format'

const VIEW_KEY = 'cms.projects-view'

/** The columns the table can hide. Title and actions are structural. */
const COLUMNS = [
  { key: 'agency', label: 'Name of Agency' },
  { key: 'contractor', label: 'Contractor' },
  { key: 'cost', label: 'Cost (₹ Cr)' },
  { key: 'cmc', label: 'Start of CMC' },
  { key: 'appointed', label: 'Appointed Date' },
  { key: 'days', label: 'Completion (days)' },
  { key: 'scheduled', label: 'Scheduled Completion' },
  { key: 'extended', label: 'Extended Completion' },
  { key: 'status', label: 'Status' },
]
type View = 'cards' | 'table'

export default function ProjectListPage() {
  const { can, isAdminSide } = usePermission()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()

  const sector = params.get('sector') ?? ''
  const contractorId = params.get('contractor_id') ?? ''
  const status = params.get('status') ?? ''
  const [q, setQ] = useState(params.get('q') ?? '')
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sortBy, setSortBy] = useState('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [peek, setPeek] = useState<ProjectListItem | null>(null)
  const [progressOf, setProgressOf] = useState<ProjectListItem | null>(null)
  const [density, setDensity] = useDensity('projects')
  const cols = useColumns('projects')

  /* Cards or rows, remembered per browser: whoever prefers the dense grid
     should not have to re-pick it every visit. */
  const [view, setView] = useState<View>(() => {
    try { return (localStorage.getItem(VIEW_KEY) as View) || 'cards' }
    catch { return 'cards' }
  })
  useEffect(() => {
    try { localStorage.setItem(VIEW_KEY, view) } catch { /* fine */ }
  }, [view])

  /* Typing searches on its own after a pause, so the Apply button is a
     confirmation rather than the only way to get results. */
  useEffect(() => {
    const t = setTimeout(() => { setSearch(q); setPage(1) }, 350)
    return () => clearTimeout(t)
  }, [q])

  const { data: sectors } = useQuery({
    queryKey: ['sectors'], queryFn: () => sectorApi.list(),
  })
  const { data: contractors } = useQuery({
    queryKey: ['contractors'],
    queryFn: () => contractorApi.list(),
    enabled: isAdminSide,
  })

  const query = useMemo(
    () => ({
      page, page_size: pageSize, sort_by: sortBy, sort_dir: sortDir,
      ...(search ? { q: search } : {}),
      ...(sector ? { sector } : {}),
      ...(contractorId ? { contractor_id: Number(contractorId) } : {}),
    }),
    [page, pageSize, sortBy, sortDir, search, sector, contractorId],
  )

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['projects', query],
    queryFn: () => projectApi.list(query),
  })

  /* Status is filtered here rather than server-side, because the list
     endpoint does not take it — this keeps the control honest about what it
     narrows: the page you are looking at. */
  const items = useMemo(() => {
    const rows = data?.items ?? []
    return status ? rows.filter((p) => p.status === status) : rows
  }, [data, status])

  function toggleSort(field: string) {
    if (sortBy === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(field); setSortDir('asc') }
    setPage(1)
  }

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
    setPage(1)
  }

  function clearFilters() {
    setParams(new URLSearchParams(), { replace: true })
    setQ(''); setSearch(''); setPage(1)
  }

  const activeSector = sectors?.find((s) => s.slug === sector)
  const activeContractor = contractors?.items.find(
    (c) => String(c.id) === contractorId,
  )
  const filterCount = [sector, contractorId, status, search].filter(Boolean).length

  const sectorColor = (slug?: string | null) =>
    sectors?.find((s) => s.slug === slug)?.color

  // Carry the active filters into the form so the sector (and, for an admin,
  // the contractor) arrives pre-selected instead of defaulting to the first.
  const addProjectHref = (() => {
    const qs = new URLSearchParams()
    if (sector) qs.set('sector', sector)
    if (contractorId) qs.set('contractor_id', contractorId)
    const s = qs.toString()
    return s ? `/projects/new?${s}` : '/projects/new'
  })()

  const empty = (
    <EmptyState
      icon={<FileStack className="w-6 h-6" />}
      title="No projects found"
      description={
        filterCount > 0
          ? 'Nothing matches the current filters. Try clearing them.'
          : 'Create the first project contract to get started.'
      }
      action={
        filterCount > 0 ? (
          <button className="btn-secondary" onClick={clearFilters}>
            Clear filters
          </button>
        ) : can('project.create') && (
          <Link to={addProjectHref} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Project
          </Link>
        )
      }
    />
  )

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Contracts"
        title="Project Contracts"
        subtitle={
          <span>
            {activeSector ? `${activeSector.name} sector` : 'All sectors'}
            {activeContractor && ` · ${activeContractor.name}`}
            {data && ` · ${data.total} project${data.total === 1 ? '' : 's'}`}
          </span>
        }
        actions={
          <>
            {/* View switch */}
            <div className="segment">
              {([
                { key: 'cards', icon: LayoutGrid, label: 'Cards' },
                { key: 'table', icon: Rows3, label: 'Table' },
              ] as const).map((v) => (
                <button
                  key={v.key}
                  onClick={() => setView(v.key)}
                  aria-pressed={view === v.key}
                  aria-label={`${v.label} view`}
                  className={clsx('segment-item',
                                  view === v.key && 'segment-item-active')}
                >
                  <v.icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              ))}
            </div>
            {can('project.create') && (
              <Link to={addProjectHref} className="btn-primary">
                <Plus className="w-4 h-4" /> Add Project
              </Link>
            )}
          </>
        }
      />

      {/* Sector bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <SectorPill
          name="All sectors" color="#94a3b8" active={!sector}
          onClick={() => setParam('sector', '')}
        />
        {(sectors ?? []).map((s) => (
          <SectorPill
            key={s.id} name={s.name} color={s.color}
            count={s.project_count} active={sector === s.slug}
            onClick={() => setParam('sector', s.slug)}
          />
        ))}
      </div>

      {/* Filters */}
      <div className="card p-4">
        <Toolbar
          search={q}
          onSearch={setQ}
          placeholder="Project title, agency, LOA name, project code…"
          actions={
            filterCount > 0 ? (
              <button onClick={clearFilters} className="btn-ghost btn-sm">
                <X className="w-3.5 h-3.5" /> Clear
                <span className="badge bg-brand-50 text-brand-700">{filterCount}</span>
              </button>
            ) : (
              <span className="hidden lg:flex items-center gap-1.5 text-2xs
                               text-ink-subtle">
                <SlidersHorizontal className="w-3.5 h-3.5" /> No filters
              </span>
            )
          }
        >
          {isAdminSide && (
            <select
              className="input !w-auto min-w-[12rem]"
              value={contractorId}
              onChange={(e) => setParam('contractor_id', e.target.value)}
              aria-label="Filter by contractor"
            >
              <option value="">All contractors</option>
              {contractors?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.project_count})
                </option>
              ))}
            </select>
          )}

          <select
            className="input !w-auto min-w-[9rem]"
            value={status}
            onChange={(e) => setParam('status', e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">Any status</option>
            {['ACTIVE', 'DRAFT', 'ON_HOLD', 'COMPLETED', 'TERMINATED'].map((s) => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>

          {view === 'table' && (
            <select
              className="input !w-auto min-w-[10rem]"
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [f, d] = e.target.value.split(':')
                setSortBy(f); setSortDir(d as 'asc' | 'desc'); setPage(1)
              }}
              aria-label="Sort by"
            >
              <option value="created_at:desc">Newest first</option>
              <option value="abbreviated_title:asc">Title A–Z</option>
              <option value="contract_cost_crore:desc">Highest value</option>
              <option value="scheduled_completion_date:asc">Due soonest</option>
            </select>
          )}
        </Toolbar>
      </div>

      {/* ------------------------------------------------------------ cards */}
      {view === 'cards' ? (
        isLoading ? (
          <CardSkeleton count={6} />
        ) : items.length === 0 ? (
          <div className="card">{empty}</div>
        ) : (
          <>
            <motion.div
              variants={STAGGER} initial="hidden" animate="visible"
              className={clsx(
                'grid gap-5 sm:grid-cols-2 xl:grid-cols-3 transition-opacity',
                isFetching && 'opacity-60',
              )}
            >
              {items.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  sectorColor={sectorColor(p.sector_slug)}
                  onOpen={() => navigate(`/projects/${p.id}`)}
                  onDetail={() => setPeek(p)}
                />
              ))}
            </motion.div>

            {data && (
              <div className="card">
                <Pagination
                  page={data.page} pages={data.pages} total={data.total}
                  pageSize={data.page_size}
                  onPage={setPage}
                  onPageSize={(n) => { setPageSize(n); setPage(1) }}
                />
              </div>
            )}
          </>
        )
      ) : (
        /* ---------------------------------------------------------- table */
        <Stagger>
          <div className="flex items-center justify-end gap-2 mb-3">
            <ColumnMenu
              columns={COLUMNS} hidden={cols.hidden}
              onToggle={cols.toggle} onReset={cols.reset}
            />
            <DensityToggle value={density} onChange={setDensity} />
          </div>

          <div className="card overflow-hidden">
            {isLoading ? (
              <TableSkeleton rows={6} cols={6} />
            ) : items.length === 0 ? (
              empty
            ) : (
              <>
                {/* Columns follow the listing in the requirement screenshot. */}
                <div
                  data-density={density}
                  data-zebra={density === 'compact'}
                  className={clsx('table-wrap max-h-[70vh] scroll-area',
                                  isFetching && 'opacity-60')}
                >
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="th w-14">S.No</th>
                        <SortHeader
                          label="Abbreviated Project Title" field="abbreviated_title"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
{cols.visible('agency') && (
                        <SortHeader
                          label="Name of Agency" field="agency_name"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
                        )}
                        {isAdminSide && cols.visible('contractor') && (
                          <th className="th">Contractor</th>
                        )}
{cols.visible('cost') && (
                        <SortHeader
                          label="Cost (₹ Cr)" field="contract_cost_crore"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                          className="text-right"
                        />
                        )}
{cols.visible('cmc') && (
                        <SortHeader
                          label="Start of CMC" field="cmc_start_date"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
                        )}
{cols.visible('appointed') && (
                        <SortHeader
                          label="Appointed Date" field="appointed_date"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
                        )}
{cols.visible('days') && (
                        <SortHeader
                          label="Completion (days)" field="fmi4_days"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
                        )}
{cols.visible('scheduled') && (
                        <SortHeader
                          label="Scheduled Completion" field="scheduled_completion_date"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
                        )}
{cols.visible('extended') && (
                        <SortHeader
                          label="Extended Completion" field="extended_completion_date"
                          sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}
                        />
                        )}
                        {cols.visible('status') && <th className="th">Status</th>}
                        <th className="th text-center w-32">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((p, i) => (
                        <tr
                          key={p.id}
                          className="group row-hover border-t hairline border-t-[1px]"
                        >
                          <td className="td text-ink-subtle tabular-nums">
                            {(data!.page - 1) * data!.page_size + i + 1}
                          </td>
                          <td className="td td-primary">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-1.5 h-8 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    sectorColor(p.sector_slug) ?? '#e2e8f0',
                                }}
                              />
                              <div className="min-w-0">
                                <Link
                                  to={`/projects/${p.id}`}
                                  className="hover:text-brand-700 transition-colors"
                                >
                                  {p.abbreviated_title}
                                </Link>
                                {p.project_code && (
                                  <span className="td-sub font-mono">
                                    {p.project_code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
{cols.visible('agency') && (
                          <td className="td">{p.agency_name}</td>
                          )}
                          {isAdminSide && cols.visible('contractor') && (
                            <td className="td text-ink-muted">{p.contractor_name}</td>
                          )}
{cols.visible('cost') && (
                          <td className="td text-right tabular-nums font-medium">
                            {fmtCrore(p.contract_cost_crore)}
                          </td>
                          )}
{cols.visible('cmc') && (
                          <td className="td whitespace-nowrap">
                            {fmtDate(p.cmc_start_date)}
                          </td>
                          )}
{cols.visible('appointed') && (
                          <td className="td whitespace-nowrap">
                            {fmtDate(p.appointed_date)}
                          </td>
                          )}
{cols.visible('days') && (
                          <td className="td tabular-nums">{p.fmi4_days ?? '—'}</td>
                          )}
{cols.visible('scheduled') && (
                          <td className="td whitespace-nowrap">
                            {fmtDate(p.scheduled_completion_date)}
                          </td>
                          )}
{cols.visible('extended') && (
                          <td className="td whitespace-nowrap">
                            {fmtDate(p.extended_completion_date)}
                          </td>
                          )}
{cols.visible('status') && (
                          <td className="td"><StatusBadge status={p.status} /></td>
                          )}
                          <td className="td">
                            <div className="row-actions flex items-center justify-center
                                            gap-1">
                              <button
                                onClick={() => setPeek(p)}
                                className="btn-secondary btn-xs"
                                title="Quick view"
                              >
                                <Eye className="w-3 h-3" />
                              </button>
                              {p.progress_enabled && (
                                <button
                                  onClick={() => setProgressOf(p)}
                                  className="btn-secondary btn-xs"
                                  title="Project progress"
                                >
                                  <Activity className="w-3 h-3" />
                                </button>
                              )}
                              <Link
                                to={`/projects/${p.id}`}
                                className="btn-soft btn-xs"
                              >
                                Open
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {data && (
                  <Pagination
                    page={data.page} pages={data.pages} total={data.total}
                    pageSize={data.page_size}
                    onPage={setPage}
                    onPageSize={(n) => { setPageSize(n); setPage(1) }}
                  />
                )}
              </>
            )}
          </div>
        </Stagger>
      )}

      {/*
        Quick view. The panel slides over the list rather than replacing it,
        so checking one contract's figures does not cost the filters, the page
        or the scroll position that got you to it.
      */}
      <ProgressReportDialog
        open={!!progressOf}
        onClose={() => setProgressOf(null)}
        projectId={progressOf?.id ?? null}
        projectTitle={progressOf?.abbreviated_title}
      />

      <Drawer
        open={!!peek}
        onClose={() => setPeek(null)}
        title={peek?.abbreviated_title ?? ''}
        subtitle={peek?.project_code ?? peek?.agency_name}
        badge={peek && (
          <div className="flex items-center gap-2">
            <StatusBadge status={peek.status} />
            {peek.sector_name && (
              <span className="badge bg-slate-100 text-slate-600">
                {peek.sector_name}
              </span>
            )}
          </div>
        )}
        footer={peek && (
          <>
            <button className="btn-secondary" onClick={() => setPeek(null)}>
              Close
            </button>
            <Link to={`/projects/${peek.id}`} className="btn-primary">
              Open full detail
            </Link>
          </>
        )}
      >
        {peek && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: IndianRupee, label: 'Contract value',
                  value: `₹${fmtCrore(peek.contract_cost_crore)} Cr` },
                { icon: FileText, label: 'Documents',
                  value: String(peek.document_count) },
              ].map((m) => (
                <div key={m.label} className="card p-4">
                  <p className="section-title flex items-center gap-1.5">
                    <m.icon className="w-3 h-3" />{m.label}
                  </p>
                  <p className="text-xl font-semibold text-ink mt-1.5 tabular-nums">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>

            <section className="card p-5">
              <p className="section-title flex items-center gap-1.5 mb-4">
                <Building2 className="w-3 h-3" /> Parties
              </p>
              <dl className="space-y-3">
                <div className="flex gap-4">
                  <dt className="text-xs text-ink-muted w-28 shrink-0">Agency</dt>
                  <dd className="text-xs font-medium text-ink">{peek.agency_name}</dd>
                </div>
                {peek.contractor_name && (
                  <div className="flex gap-4">
                    <dt className="text-xs text-ink-muted w-28 shrink-0">Contractor</dt>
                    <dd className="text-xs font-medium text-ink">
                      {peek.contractor_name}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="card p-5">
              <p className="section-title flex items-center gap-1.5 mb-4">
                <CalendarClock className="w-3 h-3" /> Programme
              </p>
              <dl className="space-y-3">
                {[
                  ['Start of CMC', fmtDate(peek.cmc_start_date)],
                  ['Appointed date', fmtDate(peek.appointed_date)],
                  ['Completion (days)', peek.fmi4_days != null
                    ? String(peek.fmi4_days) : '—'],
                  ['Scheduled completion', fmtDate(peek.scheduled_completion_date)],
                  ['Extended completion', fmtDate(peek.extended_completion_date)],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-4">
                    <dt className="text-xs text-ink-muted w-28 shrink-0">{k}</dt>
                    <dd className="text-xs font-medium text-ink tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        )}
      </Drawer>
    </div>
  )
}
