import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity, ArrowLeft, AtSign, BarChart3, CalendarClock, ClipboardList, MessageSquare,
  Download, Eye, FileText, FolderPlus, IndianRupee, Info, Mail, MapPin, Pencil,
  RefreshCw, Trash2, Upload,
} from 'lucide-react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { documentApi, projectApi } from '@/api/endpoints'
import FolderTree from '@/components/FolderTree'
import UploadDialog from '@/components/UploadDialog'
import EditDocumentDialog from '@/components/EditDocumentDialog'
import DocumentVisualsDialog from '@/components/DocumentVisualsDialog'
import MailPanel from '@/components/MailPanel'
import ObligationsPanel from '@/components/ObligationsPanel'
import ProjectEmailPanel from '@/components/ProjectEmailPanel'
import DrawingChecklistPanel from '@/components/DrawingChecklistPanel'
import QAPanel from '@/components/QAPanel'
import NoSectorTemplate from '@/components/NoSectorTemplate'
import ProgressReportDialog from '@/components/ProgressReportDialog'
import FilePreview, { canPreview } from '@/components/FilePreview'
import {
  ConfirmDialog, EmptyState, Field, Modal, PageLoader,
  ProgressBar, StatusBadge, VectorBadge,
} from '@/components/ui'
import { useUrlTab } from '@/hooks/useUrlTab'
import { usePermission } from '@/store/auth'
import { MEDIUM_LABELS, fmtBytes, fmtCrore, fmtDate } from '@/utils/format'
import type { FolderNode, Project, ProjectDocument } from '@/types'

/**
 * The contacts, described once. The detail page and the form ask for the same
 * people, so the shape is shared rather than written out twice.
 */
const CONTACT_ROWS = [
  { label: 'Authorized Representative', name: 'agency_rep_name',
    mobile: 'agency_rep_mobile', email: 'agency_rep_email' },
  { label: 'Authority', name: 'authority_designation',
    mobile: 'authority_mobile', email: 'authority_email' },
  { label: 'Sub Authority', name: 'sub_authority_designation',
    mobile: 'sub_authority_mobile', email: 'sub_authority_email' },
  { label: 'S&T Officer', name: 'st_officer_designation',
    mobile: 'st_officer_mobile', email: 'st_officer_email' },
  { label: 'Electrical Officer', name: 'electrical_officer_designation',
    mobile: 'electrical_officer_mobile', email: 'electrical_officer_email' },
  { label: 'Project Incharge of Agency', name: 'project_incharge_name',
    mobile: 'project_incharge_mobile', email: 'project_incharge_email' },
  { label: 'Team Leader of PMC', name: 'pmc_team_leader_name',
    mobile: 'pmc_team_leader_mobile', email: 'pmc_team_leader_email' },
  { label: 'Design Consultant / Representative', name: 'design_consultant_name',
    mobile: 'design_consultant_mobile', email: 'design_consultant_email' },
] as const satisfies readonly {
  label: string
  name: keyof Project
  mobile: keyof Project
  email: keyof Project
}[]

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-4 py-2.5 border-b hairline border-b-[1px] last:border-0">
      <dt className="text-xs text-ink-muted w-1/2 shrink-0">{label}</dt>
      <dd className="text-xs text-ink font-medium min-w-0 break-words">
        {value ?? '—'}
      </dd>
    </div>
  )
}

const TABS = [
  ['details', 'Project Details', Info],
  ['documents', 'Documents', FileText],
  ['mail', 'Communication', Mail],
  ['deadlines', 'Deadlines & Obligations', CalendarClock],
  ['checklist', 'Status of Drawing & Design', ClipboardList],
  ['qa', 'Q & A', MessageSquare],
  ['email', 'Email Setup', AtSign],
] as const

type TabKey = (typeof TABS)[number][0]
const TAB_KEYS = TABS.map(([key]) => key) as readonly TabKey[]

export default function ProjectDetailPage() {
  const { id } = useParams()
  const projectId = Number(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can } = usePermission()

  // In the URL, so a refresh comes back to the tab that was open.
  const [tab, setTab] = useUrlTab('tab', TAB_KEYS, 'details')
  const [selectedFolder, setSelectedFolder] = useState<FolderNode | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [progressOpen, setProgressOpen] = useState(false)
  const [newFolderOpen, setNewFolderOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [preview, setPreview] = useState<{ doc: ProjectDocument; url: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProjectDocument | null>(null)
  const [editTarget, setEditTarget] = useState<ProjectDocument | null>(null)
  const [visualsOf, setVisualsOf] = useState<ProjectDocument | null>(null)

  const { data: project, isLoading } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectApi.get(projectId),
  })
  const { data: folders } = useQuery({
    queryKey: ['folders', projectId],
    queryFn: () => documentApi.folders(projectId),
  })
  const { data: documents, isFetching: docsFetching } = useQuery({
    queryKey: ['documents', projectId, selectedFolder?.id ?? null],
    queryFn: () => documentApi.list(projectId, {
      ...(selectedFolder ? { folder_id: selectedFolder.id } : {}),
    }),
  })

  const createFolder = useMutation({
    mutationFn: () =>
      documentApi.createFolder(projectId, newFolderName.trim(), selectedFolder?.id),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['folders', projectId] })
      toast.success('Folder created')
      setNewFolderOpen(false)
      setNewFolderName('')
    },
  })

  const reindex = useMutation({
    mutationFn: (docId: number) => documentApi.reindex(docId),
    onSuccess() {
      toast.success('Re-indexing queued')
      queryClient.invalidateQueries({ queryKey: ['documents', projectId] })
    },
  })

  const removeDoc = useMutation({
    mutationFn: (docId: number) => documentApi.remove(docId),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['documents', projectId] })
      queryClient.invalidateQueries({ queryKey: ['folders', projectId] })
      toast.success('Document deleted')
      setDeleteTarget(null)
    },
  })

  async function openDocument(doc: ProjectDocument, download = false) {
    try {
      const url = await documentApi.openBlob(doc.id, download)
      if (download) {
        const a = document.createElement('a')
        a.href = url
        a.download = doc.original_filename
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      } else {
        setPreview({ doc, url })
      }
    } catch {
      /* the interceptor already surfaced the error */
    }
  }

  const previewable = (doc: ProjectDocument) =>
    canPreview(doc.original_filename, doc.mime_type)

  // How many of the contacts are actually recorded. Shown on the folded
  // header so "is there anything in there?" does not need a click.
  const filledContacts = useMemo(
    () => CONTACT_ROWS.filter(
      (c) => project?.[c.name] || project?.[c.mobile] || project?.[c.email]).length,
    [project],
  )

  // A one-line summary for the header grid; the full list is a table below.
  const chainageSummary = useMemo(() => {
    const rows = project?.chainages ?? []
    if (!rows.length) return null
    return rows
      .map((c) => `${c.start_km ?? '?'} – ${c.end_km ?? '?'}`)
      .join(', ')
  }, [project])

  const totalLength = useMemo(() => {
    const values = (project?.chainages ?? [])
      .map((c) => parseFloat(String(c.length_km ?? '')))
      .filter((n) => Number.isFinite(n))
    if (!values.length) return null
    return `${Math.round(values.reduce((a, b) => a + b, 0) * 1000) / 1000} Km`
  }, [project])

  if (isLoading || !project) return <PageLoader label="Loading project" />

  return (
    <div className="space-y-5">
      {/*
        The hero. A contract's identity, worth and dates are what everything
        else on this page hangs off, so they sit on one dark surface above the
        detail rather than competing with it as equal cards.
      */}
      <section className="relative overflow-hidden rounded-3xl bg-hero
                          px-6 py-6 sm:px-8 sm:py-7">
        <div className="absolute inset-0 bg-mesh opacity-70" />
        <div className="absolute -top-20 -right-12 w-64 h-64 rounded-full
                        bg-brand-500/15 blur-3xl" />

        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <StatusBadge status={project.status} />
                {project.sector?.name && (
                  <span className="badge bg-white/10 text-onDark-muted">
                    {project.sector.name}
                  </span>
                )}
                {project.created_on_behalf && (
                  <span className="badge bg-accent-500/20 text-accent-200">
                    Created by admin on behalf
                  </span>
                )}
              </div>

              <h1 className="text-3xl font-semibold text-white tracking-tight">
                {project.abbreviated_title}
              </h1>
              <p className="mt-2 text-sm text-onDark-muted flex flex-wrap
                            items-center gap-x-2 gap-y-1">
                <span>{project.contractor?.name}</span>
                {project.project_code && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-2xs">{project.project_code}</span>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                className="btn bg-white/[0.08] text-onDark hover:bg-white/[0.14]
                           ring-1 ring-inset ring-white/[0.06]"
                onClick={() => navigate('/projects')}
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
              {project.progress_enabled && (
                <button
                  className="btn bg-white/[0.08] text-onDark hover:bg-white/[0.14]
                             ring-1 ring-inset ring-white/[0.06]"
                  onClick={() => setProgressOpen(true)}
                  title="Progress from Project Progress Monitoring"
                >
                  <Activity className="w-4 h-4" />
                  <span className="hidden sm:inline">Progress</span>
                </button>
              )}
              {can('project.update') && (
                <Link
                  to={`/projects/${projectId}/edit`}
                  className="btn bg-white/[0.08] text-onDark hover:bg-white/[0.14]
                             ring-1 ring-inset ring-white/[0.06]"
                >
                  <Pencil className="w-4 h-4" />
                  <span className="hidden sm:inline">Edit</span>
                </Link>
              )}
              {can('document.upload') && (
                <button
                  className="btn bg-white text-ink hover:bg-slate-100 shadow-lg"
                  onClick={() => setUploadOpen(true)}
                >
                  <Upload className="w-4 h-4" /> Upload
                </button>
              )}
            </div>
          </div>

          {/* The four numbers worth reading before anything else. */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: IndianRupee, label: 'Contract value',
                value: `₹${fmtCrore(project.contract_cost_crore)} Cr` },
              { icon: MapPin, label: 'Total length', value: totalLength || '—' },
              { icon: CalendarClock, label: 'Scheduled completion',
                value: fmtDate(project.scheduled_completion_date) },
              { icon: FileText, label: 'Documents',
                value: String(documents?.total ?? 0) },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-2xl bg-white/[0.05] px-4 py-3.5
                           ring-1 ring-inset ring-white/[0.07]"
              >
                <p className="flex items-center gap-1.5 text-2xs font-semibold
                              uppercase tracking-[0.07em] text-onDark-subtle">
                  <m.icon className="w-3 h-3" />{m.label}
                </p>
                <p className="text-lg font-semibold text-white mt-1.5 tabular-nums
                              truncate">
                  {m.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>


      {/*
        Tabs. The underline is a shared layout element, so switching slides it
        across rather than cutting — and the row scrolls sideways on a phone
        instead of wrapping into two ragged lines.
      */}
      <div role="tablist"
           className="flex gap-1 overflow-x-auto overscroll-x-contain
                      border-b hairline border-b-[1px] -mx-1 px-1">
        {TABS.map(([key, label, Icon]) => {
          const active = tab === key
          return (
            <button
              key={key}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`relative flex items-center gap-2 px-4 h-11 text-sm
                          font-medium whitespace-nowrap transition-colors ${
                active ? 'text-brand-700' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />{label}
              {active && (
                <motion.span
                  layoutId="detail-tab"
                  className="absolute inset-x-2 -bottom-px h-0.5 rounded-full
                             bg-brand-gradient"
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                />
              )}
            </button>
          )
        })}
      </div>

      {tab === 'details' ? (
        <div className="space-y-5">
          {/* The contract's own record: everything the form collected. */}
          <section className="card p-6">
            <header className="flex items-start gap-3.5 mb-5">
              <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-600
                              grid place-items-center shrink-0 ring-1 ring-brand-500/10">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-ink">Project Details</h2>
                {project.name_detail && (
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    {project.name_detail}
                  </p>
                )}
              </div>
            </header>
            <div className="space-y-6">

              {/* Everything the contract form collected, in the order it was
                  asked for. A field left blank shows as a dash rather than
                  vanishing, so "was this ever filled in?" is answerable. */}
              <div className="grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
                <dl>
                  <DetailRow label="Contractor" value={project.contractor?.name} />
                  <DetailRow label="Sector" value={project.sector?.name} />
                  <DetailRow label="Project code" value={project.project_code} />
                  <DetailRow label="Status" value={project.status?.replace('_', ' ')} />
                  <DetailRow label="Abbreviated title" value={project.abbreviated_title} />
                </dl>
                <dl>
                  <DetailRow
                    label="Zonal Railway / Division / Metro" value={project.zonal_railway}
                  />
                  <DetailRow
                    label="Type of Contract"
                    value={project.contract_type?.replace('_', ' ')}
                  />
                  <DetailRow
                    label="Cost of Awarded Contract"
                    value={project.contract_cost_crore != null
                      ? `₹ ${fmtCrore(project.contract_cost_crore)} Crore` : null}
                  />
                  <DetailRow label="Chainage" value={chainageSummary} />
                  <DetailRow label="Total length" value={totalLength} />
                </dl>
                <dl>
                  <DetailRow label="Date of Issue of LOA" value={fmtDate(project.loa_date)} />
                  <DetailRow
                    label="Date of Contract Agreement" value={fmtDate(project.agreement_date)}
                  />
                  <DetailRow
                    label="Start of CM Consultancy" value={fmtDate(project.cmc_start_date)}
                  />
                  <DetailRow
                    label="Appointed Date (D)" value={fmtDate(project.appointed_date)}
                  />
                  <DetailRow
                    label="Extended Completion"
                    value={fmtDate(project.extended_completion_date)}
                  />
                </dl>
              </div>

              {(project.chainages?.length ?? 0) > 0 && (
                <div>
                  <p className="section-title mb-2">Chainage</p>
                  <div className="table-wrap">
                    <table className="w-full">
                      <thead>
                        <tr>
                          <th className="th w-16">#</th>
                          <th className="th">Starting Chainage (Km)</th>
                          <th className="th">End Chainage (Km)</th>
                          <th className="th">Length (Km)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {project.chainages!.map((c, i) => (
                          <tr key={i} className="row-hover">
                            <td className="td text-ink-subtle">{i + 1}</td>
                            <td className="td">{c.start_km ?? '—'}</td>
                            <td className="td">{c.end_km ?? '—'}</td>
                            <td className="td font-medium">{c.length_km ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div>
                <p className="section-title mb-2">
                  Officers and representatives
                  <span className="ml-2 font-normal text-ink-subtle">
                    {filledContacts} of {CONTACT_ROWS.length} filled in
                  </span>
                </p>
                <div className="table-wrap">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="th">Role</th>
                        <th className="th">Name / Designation</th>
                        <th className="th w-44">Mobile</th>
                        <th className="th w-64">Email</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {CONTACT_ROWS.map((c) => (
                        <tr key={c.label} className="row-hover">
                          <td className="td text-slate-600">{c.label}</td>
                          <td className="td font-medium text-slate-800">
                            {project[c.name] || '—'}
                          </td>
                          <td className="td">{project[c.mobile] || '—'}</td>
                          <td className="td">
                            {project[c.email]
                              ? <a className="text-brand-700 hover:underline"
                                   href={`mailto:${project[c.email]}`}>
                                  {project[c.email]}
                                </a>
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
                <dl>
                  <DetailRow
                    label="Provisional Completion Certificate"
                    value={fmtDate(project.provisional_completion_date)}
                  />
                </dl>
                <dl>
                  <DetailRow
                    label="Completion Certificate"
                    value={fmtDate(project.completion_certificate_date)}
                  />
                </dl>
                <dl>
                  <DetailRow label="Remarks" value={project.remarks} />
                </dl>
              </div>
            </div>
          </section>

          <section className="card p-6">
              <p className="section-title mb-3.5">Milestones</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {project.milestones.map((m) => (
                  <div
                    key={m.label}
                    className="group rounded-2xl p-4 bg-slate-50/70 transition-colors
                               hover:bg-brand-50/60"
                  >
                    <p className="text-2xs font-semibold uppercase tracking-[0.06em]
                                  text-ink-muted truncate">
                      {m.label}
                    </p>
                    <p className="text-2xl font-semibold text-ink mt-1.5 tabular-nums">
                      {m.days ?? '—'}
                      <span className="text-2xs font-normal text-ink-subtle ml-1">
                        days
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 mt-1 tabular-nums">
                      {fmtDate(m.target_date)}
                    </p>
                    {m.financial_progress !== null && (
                      <div className="mt-2.5">
                        <ProgressBar
                          value={Number(m.financial_progress)} size="sm"
                          label={`${m.label} financial progress`}
                        />
                        <p className="text-2xs text-ink-subtle mt-1.5">
                          {m.financial_progress}% financial progress
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* The three dates a claim is argued over. Tinted, because which
                  one applies is the whole question. */}
              <div className="grid gap-3 sm:grid-cols-3 mt-3">
                {[
                  { label: 'Appointed Date (D)', value: project.appointed_date,
                    cls: 'bg-slate-50 text-slate-600', strong: 'text-ink' },
                  { label: 'Scheduled Completion',
                    value: project.scheduled_completion_date,
                    cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/10',
                    strong: 'text-emerald-900' },
                  { label: 'Extended Completion',
                    value: project.extended_completion_date,
                    cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/10',
                    strong: 'text-amber-900' },
                ].map((d) => (
                  <div key={d.label} className={`rounded-2xl px-4 py-3.5 ${d.cls}`}>
                    <p className="text-2xs font-semibold uppercase tracking-[0.06em]">
                      {d.label}
                    </p>
                    <p className={`text-base font-semibold mt-1 tabular-nums ${d.strong}`}>
                      {fmtDate(d.value)}
                    </p>
                  </div>
                ))}
              </div>
          </section>
        </div>
      ) : tab === 'mail' ? (
        <MailPanel projectId={projectId} project={project} />
      ) : tab === 'checklist' ? (
        <DrawingChecklistPanel project={project} />
      ) : tab === 'qa' ? (
        <QAPanel project={project} />
      ) : tab === 'email' ? (
        <ProjectEmailPanel project={project} />
      ) : tab === 'deadlines' ? (
        <ObligationsPanel projectId={projectId} project={project} />
      ) : project.templates && !project.templates.documents ? (
        // The sector has no document structure, so this project has only the
        // communication folders mail needs — nothing worth drawing a tree for.
        <NoSectorTemplate
          kind="document structure"
          sector={project.templates.sector_name ?? project.sector?.name}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          {/* Folder hierarchy */}
          <div className="card p-4 h-fit lg:sticky lg:top-20">
            <div className="flex items-center justify-between mb-3">
              <p className="section-title">Folders</p>
              {can('folder.manage') && (
                <button
                  className="btn-ghost btn-sm"
                  onClick={() => setNewFolderOpen(true)}
                  title="New sub-folder"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
              )}
            </div>
            {folders ? (
              <FolderTree
                folders={folders}
                selectedId={selectedFolder?.id ?? null}
                onSelect={setSelectedFolder}
              />
            ) : (
              <p className="text-sm text-ink-muted">Loading…</p>
            )}
          </div>

          {/* Document listing */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center
                            justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900 truncate">
                  {selectedFolder?.name ?? 'All documents'}
                </h3>
                <p className="text-xs text-ink-subtle">
                  {documents?.total ?? 0} document
                  {documents?.total === 1 ? '' : 's'}
                  {selectedFolder && ` · ${selectedFolder.path}`}
                </p>
              </div>
              {can('document.upload') && (
                <button
                  className="btn-secondary btn-sm shrink-0"
                  onClick={() => setUploadOpen(true)}
                >
                  <Upload className="w-3.5 h-3.5" /> Upload here
                </button>
              )}
            </div>

            {!documents || documents.items.length === 0 ? (
              <EmptyState
                icon={<FileText className="w-6 h-6" />}
                title="No documents in this folder"
                description="Upload contract documents, reference drawings or correspondence received by email, post or WhatsApp."
                action={
                  can('document.upload') && (
                    <button className="btn-primary" onClick={() => setUploadOpen(true)}>
                      <Upload className="w-4 h-4" /> Upload document
                    </button>
                  )
                }
              />
            ) : (
              <div className={`table-wrap ${docsFetching ? 'opacity-60' : ''}`}>
                {/* Fixed layout: every other column has a set width and the
                    document column takes all the rest, so a long title gets
                    the room instead of being squeezed by the metadata. Below
                    min-width the wrapper scrolls sideways. */}
                <table className="w-full table-fixed min-w-[1320px]">
                  <colgroup>
                    <col />
                    <col className="w-32" />
                    <col className="w-48" />
                    <col className="w-40" />
                    <col className="w-32" />
                    <col className="w-32" />
                    <col className="w-[18.5rem]" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="th">Document</th>
                      <th className="th">Sub type</th>
                      <th className="th">Drawaing/Doc/Letter No.</th>
                      <th className="th">Source channel</th>
                      <th className="th">Vector DB</th>
                      <th className="th">Uploaded</th>
                      <th className="th text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.items.map((doc) => (
                      <tr key={doc.id} className="row-hover">
                        <td className="td break-words">
                          <button
                            onClick={() => openDocument(doc)}
                            className="font-medium text-slate-900 hover:text-brand-700
                                       text-left"
                          >
                            {doc.title}
                          </button>
                          <p className="text-xs text-ink-muted truncate"
                             title={doc.original_filename}>
                            {doc.original_filename} · {fmtBytes(doc.file_size)}
                          </p>
                          {!selectedFolder && doc.folder_name && (
                            <p className="text-[11px] text-ink-muted">
                              in {doc.folder_name}
                            </p>
                          )}
                        </td>
                        <td className="td">
                          {doc.sub_type
                            ? <span className="badge bg-slate-100 text-slate-700
                                               inline-block max-w-full truncate
                                               align-middle"
                                    title={doc.sub_type}>
                                {doc.sub_type}
                              </span>
                            : '—'}
                        </td>
                        <td className="td text-sm">
                          {doc.letter_ref_no
                            ? <span className="block truncate"
                                    title={doc.letter_ref_no}>
                                {doc.letter_ref_no}
                              </span>
                            : '—'}
                        </td>
                        <td className="td">
                          <span className="text-sm">
                            {MEDIUM_LABELS[doc.medium] ?? doc.medium}
                          </span>
                          {doc.medium_reference && (
                            <p className="text-xs text-ink-muted truncate"
                               title={doc.medium_reference}>
                              {doc.medium_reference}
                            </p>
                          )}
                        </td>
                        <td className="td">
                          <VectorBadge
                            status={doc.vector_status} error={doc.vector_error}
                          />
                          {doc.chunk_count > 0 && (
                            <p className="text-[11px] text-ink-muted mt-0.5">
                              {doc.chunk_count} chunks
                            </p>
                          )}
                        </td>
                        <td className="td whitespace-nowrap text-ink-subtle">
                          {fmtDate(doc.created_at)}
                        </td>
                        <td className="td">
                          <div className="flex items-center justify-end gap-1">
                            {previewable(doc) && (
                              <button
                                className="btn-ghost btn-sm"
                                onClick={() => openDocument(doc)}
                                title="Preview"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              className="btn-ghost btn-sm"
                              onClick={() => openDocument(doc, true)}
                              title="Download"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            {doc.read_images && (
                              <button
                                className="btn-ghost btn-sm"
                                onClick={() => setVisualsOf(doc)}
                                title={doc.visual_note
                                  ?? 'Images & graphs read from this document'}
                              >
                                <BarChart3 className="w-4 h-4" />
                                {!!doc.visual_count && (
                                  <span className="text-2xs tabular-nums">
                                    {doc.visual_count}
                                  </span>
                                )}
                              </button>
                            )}
                            {can('document.update') && (
                              <button
                                className="btn-ghost btn-sm"
                                onClick={() => setEditTarget(doc)}
                                title="Edit document details"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {can('document.reindex') && doc.save_to_vector && (
                              <button
                                className="btn-ghost btn-sm"
                                onClick={() => reindex.mutate(doc.id)}
                                title="Re-index into the vector DB"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                            )}
                            {can('document.delete') && (
                              <button
                                className="btn-ghost btn-sm text-rose-600
                                           hover:bg-rose-50"
                                onClick={() => setDeleteTarget(doc)}
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ProgressReportDialog
        open={progressOpen}
        onClose={() => setProgressOpen(false)}
        projectId={projectId}
        projectTitle={project.abbreviated_title}
      />

      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        projectId={projectId}
        folder={selectedFolder}
        folders={folders ?? []}
      />

      <Modal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title="New folder"
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setNewFolderOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={!newFolderName.trim() || createFolder.isPending}
              onClick={() => createFolder.mutate()}
            >
              Create
            </button>
          </>
        }
      >
        <Field
          label="Folder name" required
          hint={selectedFolder
            ? `Will be created inside “${selectedFolder.name}”`
            : 'Will be created at the top level'}
        >
          <input
            className="input" value={newFolderName} autoFocus
            onChange={(e) => setNewFolderName(e.target.value)}
          />
        </Field>
      </Modal>

      <DocumentVisualsDialog doc={visualsOf} onClose={() => setVisualsOf(null)} />

      <EditDocumentDialog
        doc={editTarget}
        projectId={projectId}
        folders={folders ?? []}
        onClose={() => setEditTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete document"
        message={`Delete “${deleteTarget?.title}”? Its vectors will be removed from the search index.`}
        busy={removeDoc.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && removeDoc.mutate(deleteTarget.id)}
      />

      {/* Inline viewer for PDFs, images, text and KMZ/KML maps. */}
      <Modal
        open={Boolean(preview)}
        onClose={() => {
          if (preview) URL.revokeObjectURL(preview.url)
          setPreview(null)
        }}
        title={preview?.doc.title ?? ''}
        size="xl"
        footer={
          <button
            className="btn-secondary"
            onClick={() => preview && openDocument(preview.doc, true)}
          >
            <Download className="w-4 h-4" /> Download
          </button>
        }
      >
        {preview && (
          <FilePreview
            url={preview.url} fileName={preview.doc.original_filename}
            mime={preview.doc.mime_type} title={preview.doc.title}
          />
        )}
      </Modal>
    </div>
  )
}
