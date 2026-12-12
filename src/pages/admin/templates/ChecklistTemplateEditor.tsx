import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, GripVertical, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { templateAdminApi } from '@/api/endpoints'
import { Drawer, Field, PageLoader } from '@/components/ui'
import type { ChecklistTemplateEdit } from '@/types'

/**
 * The shape of a sector's drawing checklist: the bands of checkpoints across
 * the top, and the drawing types down the side.
 *
 * Only the shape is edited here. Every project keeps its own answers, and
 * saving bumps the template's version so a project built from the old shape
 * is flagged as out of date rather than quietly re-read against the new one.
 */

interface DraftGroup {
  key?: string
  label: string
  checkpoints: { key?: string; label: string; type?: string }[]
}
interface DraftType { key?: string; label: string; item_prefix?: string }

export default function ChecklistTemplateEditor({
  templateId, sectorName, open, onClose,
}: {
  templateId: number | null
  sectorName: string
  open: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<{
    label: string; note: string; groups: DraftGroup[]; drawing_types: DraftType[]
  } | null>(null)
  const [loadedId, setLoadedId] = useState<number | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['checklist-template', templateId],
    queryFn: () => templateAdminApi.checklist(templateId!),
    enabled: open && templateId !== null,
  })

  // Take a copy to edit once, when a different template is opened.
  if (data && loadedId !== data.id) {
    setLoadedId(data.id)
    setDraft({
      label: data.label,
      note: data.note ?? '',
      groups: data.groups.map((g) => ({
        key: g.key, label: g.label,
        checkpoints: g.checkpoints.map((c) => ({
          key: c.key, label: c.label, type: c.type ?? 'status',
        })),
      })),
      drawing_types: data.drawing_types.map((t) => ({
        key: t.key, label: t.label, item_prefix: t.item_prefix,
      })),
    })
  }

  const save = useMutation({
    mutationFn: (body: Partial<ChecklistTemplateEdit>) =>
      templateAdminApi.saveChecklist(templateId!, body),
    onSuccess(saved) {
      toast.success(`Checklist saved as version ${saved.version}`)
      queryClient.invalidateQueries({ queryKey: ['checklist-template', templateId] })
      queryClient.invalidateQueries({ queryKey: ['template-overview'] })
      onClose()
    },
  })

  function patch(next: Partial<NonNullable<typeof draft>>) {
    setDraft((d) => (d ? { ...d, ...next } : d))
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title={`${sectorName} drawing checklist`}
      subtitle={data ? `Version ${data.version}` : undefined}
      footer={
        <div className="flex items-center justify-between w-full gap-4">
          <p className="text-xs text-ink-subtle">
            Saving affects new projects. Grids already being filled in keep
            their own shape and every answer in them.
          </p>
          <div className="flex gap-2 shrink-0">
            <button className="btn-secondary" onClick={onClose}>Cancel</button>
            <button
              className="btn-primary"
              disabled={save.isPending || !draft}
              onClick={() => draft && save.mutate({
                label: draft.label,
                title: draft.label,
                note: draft.note,
                groups: draft.groups as ChecklistTemplateEdit['groups'],
                drawing_types: draft.drawing_types as
                  ChecklistTemplateEdit['drawing_types'],
              })}
            >
              {save.isPending ? 'Saving…' : 'Save checklist'}
            </button>
          </div>
        </div>
      }
    >
      {isLoading || !draft ? (
        <PageLoader label="Loading the checklist" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Name" required>
              <input
                className="input" value={draft.label}
                onChange={(e) => patch({ label: e.target.value })}
              />
            </Field>
            <Field label="Note" hint="Shown above the grid on the project">
              <input
                className="input" value={draft.note}
                onChange={(e) => patch({ note: e.target.value })}
              />
            </Field>
          </div>

          {/* ------------------------------------------------ checkpoints */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="section-title">Checkpoints</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  The columns across the grid, in bands. A date checkpoint
                  holds a date; the rest hold one of the status words.
                </p>
              </div>
              <button
                className="btn-secondary btn-sm"
                onClick={() => patch({
                  groups: [...draft.groups, { label: '', checkpoints: [] }] })}
              >
                <Plus className="w-4 h-4" />Add band
              </button>
            </div>

            <div className="space-y-3">
              {draft.groups.map((group, gi) => (
                <div key={gi} className="card p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <GripVertical className="w-4 h-4 text-ink-subtle shrink-0" />
                    <input
                      className="input"
                      placeholder="Band heading, for example Drawing"
                      value={group.label}
                      onChange={(e) => {
                        const groups = [...draft.groups]
                        groups[gi] = { ...group, label: e.target.value }
                        patch({ groups })
                      }}
                    />
                    <button
                      className="btn-ghost btn-sm text-rose-600 shrink-0"
                      title="Remove this band"
                      onClick={() => patch({
                        groups: draft.groups.filter((_, i) => i !== gi) })}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2 pl-6">
                    {group.checkpoints.map((checkpoint, ci) => (
                      <div key={ci} className="flex items-center gap-2">
                        <input
                          className="input"
                          placeholder="Checkpoint label"
                          value={checkpoint.label}
                          onChange={(e) => {
                            const groups = [...draft.groups]
                            const checkpoints = [...group.checkpoints]
                            checkpoints[ci] = { ...checkpoint, label: e.target.value }
                            groups[gi] = { ...group, checkpoints }
                            patch({ groups })
                          }}
                        />
                        <select
                          className="input select w-36 shrink-0"
                          value={checkpoint.type ?? 'status'}
                          onChange={(e) => {
                            const groups = [...draft.groups]
                            const checkpoints = [...group.checkpoints]
                            checkpoints[ci] = { ...checkpoint, type: e.target.value }
                            groups[gi] = { ...group, checkpoints }
                            patch({ groups })
                          }}
                        >
                          <option value="status">Status word</option>
                          <option value="date">Date</option>
                        </select>
                        <button
                          className="btn-ghost btn-sm text-rose-600 shrink-0"
                          title="Remove this checkpoint"
                          onClick={() => {
                            const groups = [...draft.groups]
                            groups[gi] = {
                              ...group,
                              checkpoints: group.checkpoints.filter((_, i) => i !== ci),
                            }
                            patch({ groups })
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        const groups = [...draft.groups]
                        groups[gi] = {
                          ...group,
                          checkpoints: [...group.checkpoints,
                                        { label: '', type: 'status' }],
                        }
                        patch({ groups })
                      }}
                    >
                      <Plus className="w-4 h-4" />Add checkpoint
                    </button>
                  </div>
                </div>
              ))}
              {draft.groups.length === 0 && (
                <p className="text-sm text-ink-muted">
                  No checkpoints yet. A band groups the columns — "Drawing" and
                  "Design" on the railway sheet.
                </p>
              )}
            </div>
          </section>

          {/* ----------------------------------------------- drawing types */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="section-title">Drawing types</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  The rows down the side. Each starts a project with one row,
                  and people add more as the work goes on.
                </p>
              </div>
              <button
                className="btn-secondary btn-sm"
                onClick={() => patch({
                  drawing_types: [...draft.drawing_types, { label: '' }] })}
              >
                <Plus className="w-4 h-4" />Add type
              </button>
            </div>

            <div className="space-y-2">
              {draft.drawing_types.map((type, ti) => (
                <div key={ti} className="flex items-center gap-2">
                  <input
                    className="input"
                    placeholder="Flyover"
                    value={type.label}
                    onChange={(e) => {
                      const types = [...draft.drawing_types]
                      types[ti] = { ...type, label: e.target.value }
                      patch({ drawing_types: types })
                    }}
                  />
                  <input
                    className="input w-40 shrink-0"
                    placeholder="Row prefix"
                    title="How rows of this type are numbered: mB 1, mB 2…"
                    value={type.item_prefix ?? ''}
                    onChange={(e) => {
                      const types = [...draft.drawing_types]
                      types[ti] = { ...type, item_prefix: e.target.value }
                      patch({ drawing_types: types })
                    }}
                  />
                  <button
                    className="btn-ghost btn-sm text-rose-600 shrink-0"
                    title="Remove this drawing type"
                    onClick={() => patch({
                      drawing_types: draft.drawing_types.filter((_, i) => i !== ti) })}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {draft.drawing_types.length === 0 && (
                /*
                 * Not a hint but a warning: the grid is rows by columns, and
                 * a checklist with checkpoints and no drawing types shows a
                 * project nothing at all. It is the one way to save a
                 * checklist that cannot work.
                 */
                <div className="flex items-start gap-2.5 rounded-xl px-4 py-3
                                bg-amber-50/70 text-sm text-amber-900">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                  <p>
                    No drawing types yet — bridges, culverts, buildings,
                    whatever this sector reports on. Until there is at least
                    one, projects in this sector open the checklist tab and
                    find it empty, because there are no rows to show.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  )
}
