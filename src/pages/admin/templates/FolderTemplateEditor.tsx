import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CornerDownRight, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { templateAdminApi } from '@/api/endpoints'
import { ConfirmDialog, Drawer, Field, Modal, PageLoader } from '@/components/ui'
import type { FolderItemInput, FolderTemplateItem } from '@/types'

/**
 * The document folders a sector's projects are created with.
 *
 * Two things are worth knowing while editing here. The key is what code finds
 * a folder by — the communication folders are looked up by `inbox`, `outbox`
 * and so on, and are provisioned into every project whether or not they
 * appear below. And a folder removed here stays on every project that already
 * has it, documents and all; this only changes what the next project is given.
 */

/** What a folder holds, which decides how its documents are indexed. */
const DOC_TYPES = [
  { value: 'contract_doc', label: 'Contract document' },
  { value: 'reference_drawing', label: 'Drawing' },
  { value: 'mail_communication', label: 'Communication' },
  { value: 'other_doc', label: 'Other document' },
]

const BLANK: FolderItemInput = {
  folder_key: '', name: '', parent_key: null, doc_type: 'other_doc',
  sub_type: '', display_order: 0, is_internal: false,
}

export default function FolderTemplateEditor({
  templateId, sectorName, open, onClose,
}: {
  templateId: number | null
  sectorName: string
  open: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<
    (FolderItemInput & { id?: number }) | null>(null)
  const [deleting, setDeleting] = useState<FolderTemplateItem | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['folder-template', templateId],
    queryFn: () => templateAdminApi.folders(templateId!),
    enabled: open && templateId !== null,
  })

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['folder-template', templateId] })
    queryClient.invalidateQueries({ queryKey: ['template-overview'] })
  }

  const save = useMutation({
    async mutationFn(values: FolderItemInput & { id?: number }) {
      const { id, ...rest } = values
      return id
        ? templateAdminApi.updateFolderItem(templateId!, id, rest)
        : templateAdminApi.createFolderItem(templateId!, rest)
    },
    onSuccess(_, values) {
      toast.success(values.id ? 'Folder updated' : 'Folder added')
      setEditing(null)
      refresh()
    },
  })

  const remove = useMutation({
    mutationFn: (itemId: number) =>
      templateAdminApi.deleteFolderItem(templateId!, itemId),
    onSuccess() {
      toast.success('Folder removed from the structure')
      setDeleting(null)
      refresh()
    },
  })

  /** Parents first, each followed by its children — the tree, flattened. */
  const ordered = useMemo(() => {
    const items = data?.items ?? []
    const roots = items.filter((i) => !i.parent_key)
    const out: { item: FolderTemplateItem; depth: number }[] = []
    const walk = (parent: FolderTemplateItem, depth: number) => {
      out.push({ item: parent, depth })
      items
        .filter((i) => i.parent_key === parent.folder_key)
        .forEach((child) => walk(child, depth + 1))
    }
    roots.forEach((root) => walk(root, 0))
    // Anything whose parent is missing would otherwise vanish from the screen.
    items
      .filter((i) => !out.some((o) => o.item.id === i.id))
      .forEach((orphan) => out.push({ item: orphan, depth: 0 }))
    return out
  }, [data])

  const parentOptions = (data?.items ?? []).filter(
    (i) => i.folder_key !== editing?.folder_key)

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        size="lg"
        title={`${sectorName} document structure`}
        subtitle={data
          ? `${data.items.length} folder${data.items.length === 1 ? '' : 's'}`
          : undefined}
        footer={
          <div className="flex items-center justify-between w-full">
            <p className="text-xs text-ink-subtle">
              The communication folders are added to every project regardless,
              because incoming letters are filed into them.
            </p>
            <button className="btn-secondary" onClick={onClose}>Close</button>
          </div>
        }
      >
        {isLoading || !data ? (
          <PageLoader label="Loading the structure" />
        ) : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                className="btn-primary btn-sm"
                onClick={() => setEditing({ ...BLANK })}
              >
                <Plus className="w-4 h-4" />Add folder
              </button>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="th">Folder</th>
                    <th className="th">Key</th>
                    <th className="th">Holds</th>
                    <th className="th text-right">Order</th>
                    <th className="th w-24" />
                  </tr>
                </thead>
                <tbody>
                  {ordered.map(({ item, depth }) => (
                    <tr key={item.id} className="row-hover">
                      <td className="td td-primary">
                        <span
                          className="inline-flex items-center gap-1.5"
                          style={{ paddingLeft: depth * 18 }}
                        >
                          {depth > 0 && (
                            <CornerDownRight className="w-3.5 h-3.5 text-ink-subtle" />
                          )}
                          {item.name}
                          {item.is_internal && (
                            <span title="Hidden from contractor accounts">
                              <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                            </span>
                          )}
                        </span>
                        {item.sub_type && (
                          <span className="td-sub">{item.sub_type}</span>
                        )}
                      </td>
                      <td className="td font-mono text-2xs">{item.folder_key}</td>
                      <td className="td text-xs text-ink-muted">
                        {DOC_TYPES.find((t) => t.value === item.doc_type)?.label
                          ?? item.doc_type ?? '—'}
                      </td>
                      <td className="td text-right tabular-nums">
                        {item.display_order}
                      </td>
                      <td className="td text-right whitespace-nowrap">
                        <button
                          className="btn-ghost btn-sm"
                          title="Edit this folder"
                          onClick={() => setEditing({ ...item })}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          className="btn-ghost btn-sm text-rose-600"
                          title="Remove this folder"
                          onClick={() => setDeleting(item)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {ordered.length === 0 && (
                    <tr>
                      <td className="td text-ink-muted" colSpan={5}>
                        No folders yet. Add the first, or start this sector from
                        a copy of another.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        size="md"
        title={editing?.id ? 'Edit folder' : 'Add folder'}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={save.isPending}
              onClick={() => editing && save.mutate(editing)}
            >
              {save.isPending ? 'Saving…' : 'Save folder'}
            </button>
          </>
        }
      >
        {editing && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Folder name" required className="md:col-span-2">
              <input
                className="input"
                value={editing.name ?? ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Approved Drawing - Flyover"
              />
            </Field>

            <Field
              label="Key"
              required
              hint="Lower case, underscores. Code finds the folder by this, so
                    it does not change once projects have been created."
            >
              <input
                className="input font-mono"
                value={editing.folder_key ?? ''}
                onChange={(e) =>
                  setEditing({ ...editing, folder_key: e.target.value })}
                placeholder="approved_flyover"
              />
            </Field>

            <Field label="Inside" hint="Leave empty for a top-level folder">
              <select
                className="input select"
                value={editing.parent_key ?? ''}
                onChange={(e) => setEditing({
                  ...editing, parent_key: e.target.value || null })}
              >
                <option value="">— top level —</option>
                {parentOptions.map((item) => (
                  <option key={item.id} value={item.folder_key}>{item.name}</option>
                ))}
              </select>
            </Field>

            <Field label="Holds">
              <select
                className="input select"
                value={editing.doc_type ?? 'other_doc'}
                onChange={(e) =>
                  setEditing({ ...editing, doc_type: e.target.value })}
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </Field>

            <Field
              label="Default document type"
              hint="Stamped on anything dropped straight into this folder"
            >
              <input
                className="input"
                value={editing.sub_type ?? ''}
                onChange={(e) =>
                  setEditing({ ...editing, sub_type: e.target.value })}
                placeholder="Flyover"
              />
            </Field>

            <Field
              label="Order"
              hint="Lower numbers come first"
              /*
               * Two folders sharing a number are ordered by their names, so
               * the position you set is not the position you get — and a
               * later rename would move one of them for no visible reason.
               */
              error={(data?.items ?? []).some(
                (other) => other.id !== editing.id
                  && (other.parent_key ?? null) === (editing.parent_key ?? null)
                  && other.display_order === (editing.display_order ?? 0))
                ? 'Another folder here already has this number — they will be '
                  + 'ordered by name. Pick a free one to be sure of the position.'
                : undefined}
            >
              <input
                className="input" type="number"
                value={editing.display_order ?? 0}
                onChange={(e) => setEditing({
                  ...editing, display_order: Number(e.target.value) || 0 })}
              />
            </Field>

            <label className={clsx('flex items-start gap-2.5 md:col-span-2',
                                   'text-sm text-ink cursor-pointer')}>
              <input
                type="checkbox" className="checkbox mt-0.5"
                checked={Boolean(editing.is_internal)}
                onChange={(e) =>
                  setEditing({ ...editing, is_internal: e.target.checked })}
              />
              <span>
                Hide from contractor accounts
                <span className="block text-xs text-ink-muted">
                  For the agency's own working folders, like unissued drafts.
                </span>
              </span>
            </label>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        busy={remove.isPending}
        title="Remove this folder?"
        confirmLabel="Remove folder"
        message={`"${deleting?.name ?? ''}" will not be created on new projects. `
          + 'Projects that already have it keep it, and everything filed in it.'}
      />
    </>
  )
}
