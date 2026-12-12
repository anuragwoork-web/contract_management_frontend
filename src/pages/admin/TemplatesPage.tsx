import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Copy, Database,
  FolderTree, Pencil, Plus, RefreshCw, Trash2,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { templateAdminApi, templateApi } from '@/api/endpoints'
import {
  Collapsible, ConfirmDialog, Field, Modal, PageHeader, PageLoader, Spinner,
} from '@/components/ui'
import { fmtDateTime } from '@/utils/format'
import type { SectorTemplateRow } from '@/types'
import ChecklistTemplateEditor from './templates/ChecklistTemplateEditor'
import FolderTemplateEditor from './templates/FolderTemplateEditor'
import ObligationTemplateEditor from './templates/ObligationTemplateEditor'

/**
 * Templates, by sector.
 *
 * The application was built for railway contracts and shipped with one set of
 * everything. A highway or a building contract shares almost none of it — not
 * the folders, not Schedule I's milestones, not the drawing types — so this
 * screen is where a sector's own set is authored, usually by copying
 * Railway's and editing what differs.
 *
 * A sector with nothing here is a valid state: its projects show empty pages
 * rather than the wrong sector's paperwork.
 */

type CreateWhat = 'folders' | 'checklist' | 'obligations'

interface CreateTarget {
  what: CreateWhat
  sector: SectorTemplateRow
}

export default function TemplatesPage() {
  const queryClient = useQueryClient()
  const [repopulateOpen, setRepopulateOpen] = useState(false)
  const [creating, setCreating] = useState<CreateTarget | null>(null)
  const [deleting, setDeleting] = useState<
    { what: CreateWhat; id: number; label: string; note: string } | null>(null)

  const [folderEditor, setFolderEditor] = useState<
    { id: number; sector: string } | null>(null)
  const [checklistEditor, setChecklistEditor] = useState<
    { id: number; sector: string } | null>(null)
  const [rowsEditor, setRowsEditor] = useState<number | null>(null)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['template-overview'],
    queryFn: () => templateAdminApi.overview(),
  })
  const { data: shipped } = useQuery({
    queryKey: ['template-status'],
    queryFn: () => templateApi.status(),
  })

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['template-overview'] })
    queryClient.invalidateQueries({ queryKey: ['template-status'] })
    // A project page shows which of its sector's templates exist.
    queryClient.invalidateQueries({ queryKey: ['project'] })
  }

  const repopulate = useMutation({
    mutationFn: () => templateApi.repopulate(),
    onSuccess: (result) => {
      queryClient.setQueryData(['template-status'], result.status)
      queryClient.invalidateQueries({ queryKey: ['drawing-checklist'] })
      refresh()
      setRepopulateOpen(false)
      toast.success(result.message)
    },
  })

  const remove = useMutation({
    async mutationFn(target: { what: CreateWhat; id: number }) {
      if (target.what === 'folders') return templateAdminApi.deleteFolders(target.id)
      if (target.what === 'checklist') return templateAdminApi.deleteChecklist(target.id)
      return templateAdminApi.deleteContract(target.id)
    },
    onSuccess(result) {
      toast.success(result.detail ?? 'Deleted')
      setDeleting(null)
      refresh()
    },
  })

  if (isLoading || !data) return <PageLoader label="Loading templates" />

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Templates"
        subtitle="What each sector's projects are built from: their document
                  structure, their obligations and their drawing checklist."
        actions={isFetching ? <Spinner className="w-4 h-4" /> : undefined}
      />

      <div className="space-y-5">
        {data.sectors.map((sector) => (
          <section key={sector.sector_id} className="card overflow-hidden">
            <header className="px-5 py-4 border-b hairline border-b-[1px]
                               flex items-center gap-3">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: sector.color }}
              />
              <h2 className="font-semibold text-ink">{sector.sector_name}</h2>
              {!sector.folders && !sector.checklist
                && sector.obligations.length === 0 && (
                <span className="badge bg-slate-100 text-slate-600">
                  nothing set up
                </span>
              )}
            </header>

            <div className="divide-y divide-slate-100">
              {/* ----------------------------------------------- documents */}
              <Line
                icon={FolderTree}
                title="Document structure"
                detail={sector.folders
                  ? `${sector.folders.folder_count} folder`
                    + `${sector.folders.folder_count === 1 ? '' : 's'}`
                  : 'Projects get only the communication folders'}
                empty={!sector.folders}
                onCreate={() => setCreating({ what: 'folders', sector })}
                onEdit={sector.folders ? () => setFolderEditor({
                  id: sector.folders!.id, sector: sector.sector_name }) : undefined}
                onDelete={sector.folders ? () => setDeleting({
                  what: 'folders', id: sector.folders!.id,
                  label: `${sector.sector_name} document structure`,
                  note: 'Folders already created on projects are untouched.',
                }) : undefined}
              />

              {/* --------------------------------------------- obligations */}
              <div className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <CalendarClock className="w-4 h-4 text-ink-muted mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink text-sm">
                      Deadlines &amp; obligations
                    </p>
                    {sector.obligations.length === 0 ? (
                      <p className="text-xs text-ink-muted mt-0.5">
                        No obligation templates — projects in this sector are
                        created with no deadlines.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {sector.obligations.map((t) => (
                          <li key={t.id}
                              className="flex items-center gap-2 text-sm">
                            <span className="text-ink truncate">{t.label}</span>
                            <span className="badge bg-slate-100 text-slate-600
                                             shrink-0">
                              {t.row_count} row{t.row_count === 1 ? '' : 's'}
                            </span>
                            <span className="flex-1" />
                            {t.editable && (
                              <button
                                className="btn-ghost btn-sm shrink-0"
                                title="Edit the rows"
                                onClick={() => setRowsEditor(t.id)}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              className="btn-ghost btn-sm text-rose-600 shrink-0"
                              title="Delete this template"
                              onClick={() => setDeleting({
                                what: 'obligations', id: t.id, label: t.label,
                                note: 'Obligations already built from it keep '
                                  + 'every term copied onto them.',
                              })}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button
                    className="btn-secondary btn-sm shrink-0"
                    onClick={() => setCreating({ what: 'obligations', sector })}
                  >
                    <Plus className="w-4 h-4" />Add
                  </button>
                </div>
              </div>

              {/* ----------------------------------------------- checklist */}
              <Line
                icon={ClipboardList}
                title="Status of Drawing & Design"
                detail={sector.checklist
                  ? `v${sector.checklist.version} · `
                    + `${sector.checklist.drawing_type_count} drawing types, `
                    + `${sector.checklist.checkpoint_count} checkpoints`
                  : 'Projects in this sector have no checklist'}
                empty={!sector.checklist}
                onCreate={() => setCreating({ what: 'checklist', sector })}
                onEdit={sector.checklist ? () => setChecklistEditor({
                  id: sector.checklist!.id, sector: sector.sector_name }) : undefined}
                onDelete={sector.checklist ? () => setDeleting({
                  what: 'checklist', id: sector.checklist!.id,
                  label: `${sector.sector_name} drawing checklist`,
                  note: 'Projects keep the grids they have already filled in.',
                }) : undefined}
              />
            </div>
          </section>
        ))}
      </div>

      {/* The shipped railway data, which is now one sector's set among others. */}
      {shipped && (
        <div className="mt-6">
          <Collapsible
            title="Data that ships with the application"
            subtitle={shipped.complete
              ? `${shipped.template_rows} railway obligation rows and the `
                + `${shipped.checklist.drawing_types}-type checklist are loaded`
              : 'Some of the shipped railway data is missing or out of date'}
          >
            <div className="space-y-4">
              <div className={clsx('flex items-start gap-3 rounded-xl px-4 py-3',
                shipped.complete ? 'bg-emerald-50/60' : 'bg-amber-50/60')}>
                {shipped.complete
                  ? <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                  : <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />}
                <p className="text-sm text-slate-700">
                  Repopulating reloads the railway templates from the data built
                  into the application. It restores anything deleted from the
                  Railway sector and leaves every other sector alone. Projects
                  keep their own obligations and checklist answers.
                </p>
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="th">Shipped template</th>
                      <th className="th text-right w-28">Rows</th>
                      <th className="th w-44">Last loaded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shipped.templates.map((t) => (
                      <tr key={t.key} className="row-hover">
                        <td className="td td-primary">
                          {t.label}
                          <span className="td-sub font-mono">{t.key}</span>
                        </td>
                        <td className="td text-right tabular-nums">
                          {t.row_count}
                          {t.expected_row_count != null
                            && t.expected_row_count !== t.row_count && (
                            <span className="text-ink-subtle">
                              {' '}/ {t.expected_row_count}
                            </span>
                          )}
                        </td>
                        <td className="td text-xs text-ink-muted">
                          {t.imported_at ? fmtDateTime(t.imported_at) : 'never'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-ink-muted flex items-start gap-1.5">
                  <Database className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  The same in every environment, so no spreadsheet has to be
                  present on the server.
                </p>
                <button
                  className="btn-secondary shrink-0"
                  disabled={repopulate.isPending}
                  onClick={() => setRepopulateOpen(true)}
                >
                  {repopulate.isPending
                    ? <Spinner className="w-4 h-4" />
                    : <RefreshCw className="w-4 h-4" />}
                  Repopulate railway data
                </button>
              </div>
            </div>
          </Collapsible>
        </div>
      )}

      <CreateDialog
        target={creating}
        sectors={data.sectors}
        kinds={data.kinds}
        onClose={() => setCreating(null)}
        onDone={refresh}
      />

      <FolderTemplateEditor
        open={folderEditor !== null}
        templateId={folderEditor?.id ?? null}
        sectorName={folderEditor?.sector ?? ''}
        onClose={() => setFolderEditor(null)}
      />
      <ChecklistTemplateEditor
        open={checklistEditor !== null}
        templateId={checklistEditor?.id ?? null}
        sectorName={checklistEditor?.sector ?? ''}
        onClose={() => setChecklistEditor(null)}
      />
      <ObligationTemplateEditor
        open={rowsEditor !== null}
        templateId={rowsEditor}
        onClose={() => setRowsEditor(null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.label ?? ''}?`}
        message={`New projects in this sector will no longer be built from it. `
          + `${deleting?.note ?? ''}`}
        confirmLabel="Delete"
        busy={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />

      <ConfirmDialog
        open={repopulateOpen}
        title="Repopulate the railway templates"
        message="Reloads the railway obligation templates and drawing checklist
                 from the data that ships with the application. Other sectors
                 are not touched, and existing projects keep their own
                 obligations, progress and checklist answers."
        confirmLabel="Repopulate"
        busy={repopulate.isPending}
        onCancel={() => setRepopulateOpen(false)}
        onConfirm={() => repopulate.mutate()}
      />
    </div>
  )
}

/** One template kind's row on a sector card. */
function Line({
  icon: Icon, title, detail, empty, onCreate, onEdit, onDelete,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  detail: string
  empty: boolean
  onCreate: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <div className="px-5 py-4 flex items-start gap-3">
      <Icon className="w-4 h-4 text-ink-muted mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink text-sm">{title}</p>
        <p className={clsx('text-xs mt-0.5',
                           empty ? 'text-ink-muted' : 'text-ink-subtle')}>
          {detail}
        </p>
      </div>
      {empty ? (
        <button className="btn-secondary btn-sm shrink-0" onClick={onCreate}>
          <Plus className="w-4 h-4" />Set up
        </button>
      ) : (
        <div className="flex gap-1 shrink-0">
          <button className="btn-ghost btn-sm" title="Edit" onClick={onEdit}>
            <Pencil className="w-4 h-4" />
          </button>
          <button className="btn-ghost btn-sm text-rose-600" title="Delete"
                  onClick={onDelete}>
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Creating a template. Copying is offered first and defaulted to, because
 * editing a copy of Railway's sixty rows is an afternoon and writing them
 * from nothing is not.
 */
function CreateDialog({
  target, sectors, kinds, onClose, onDone,
}: {
  target: CreateTarget | null
  sectors: SectorTemplateRow[]
  kinds: { kind: string; label: string }[]
  onClose: () => void
  onDone: () => void
}) {
  const [copyFrom, setCopyFrom] = useState<string>('')
  const [kind, setKind] = useState<string>('')
  const [openedFor, setOpenedFor] = useState<CreateTarget | null>(null)

  if (target !== null && openedFor !== target) {
    setOpenedFor(target)
    setCopyFrom('')
    setKind('')
  }

  const what = target?.what
  /** Sectors that have the thing being created, so there is something to copy. */
  const sources = sectors.filter((s) => {
    if (s.sector_id === target?.sector.sector_id) return false
    if (what === 'folders') return s.folders !== null
    if (what === 'checklist') return s.checklist !== null
    return s.obligations.some((t) => t.kind === kind)
  })

  const create = useMutation({
    async mutationFn() {
      const sectorId = target!.sector.sector_id
      if (what === 'folders') {
        return templateAdminApi.createFolders({
          sector_id: sectorId,
          copy_from_sector_id: copyFrom ? Number(copyFrom) : null,
        })
      }
      if (what === 'checklist') {
        return templateAdminApi.createChecklist({
          sector_id: sectorId,
          copy_from_sector_id: copyFrom ? Number(copyFrom) : null,
        })
      }
      const source = sectors.find((s) => String(s.sector_id) === copyFrom)
      return templateAdminApi.createContract({
        sector_id: sectorId,
        kind,
        copy_from_id: source?.obligations.find((t) => t.kind === kind)?.id ?? null,
      })
    },
    onSuccess() {
      toast.success('Template created')
      onClose()
      onDone()
    },
  })

  const titles: Record<CreateWhat, string> = {
    folders: 'Set up the document structure',
    checklist: 'Set up the drawing checklist',
    obligations: 'Add an obligation template',
  }

  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      size="sm"
      title={target ? `${titles[target.what]} for ${target.sector.sector_name}` : ''}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            disabled={create.isPending || (what === 'obligations' && !kind)}
            onClick={() => create.mutate()}
          >
            {create.isPending ? 'Creating…' : 'Create'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {what === 'obligations' && (
          <Field label="Which table" required>
            <select className="input select" value={kind}
                    onChange={(e) => { setKind(e.target.value); setCopyFrom('') }}>
              <option value="">Choose…</option>
              {kinds
                .filter((k) => !target?.sector.obligations.some(
                  (t) => t.kind === k.kind))
                .map((k) => (
                  <option key={k.kind} value={k.kind}>{k.label}</option>
                ))}
            </select>
          </Field>
        )}

        <Field
          label="Start from"
          hint="Copying another sector and editing what differs is usually
                faster than writing every row."
        >
          <select
            className="input select"
            value={copyFrom}
            onChange={(e) => setCopyFrom(e.target.value)}
            disabled={what === 'obligations' && !kind}
          >
            <option value="">Empty — I will add everything myself</option>
            {sources.map((s) => (
              <option key={s.sector_id} value={s.sector_id}>
                A copy of {s.sector_name}
              </option>
            ))}
          </select>
        </Field>

        {copyFrom && (
          <p className="text-xs text-ink-muted flex items-start gap-1.5">
            <Copy className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            The copy is independent from the moment it is made — editing it
            never changes the sector it came from.
          </p>
        )}
      </div>
    </Modal>
  )
}
