import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { templateAdminApi } from '@/api/endpoints'
import { ConfirmDialog, Drawer, Field, Modal, PageLoader } from '@/components/ui'
import type { TemplateColumn, TemplateRowValues } from '@/types'

/**
 * The rows of one obligation template.
 *
 * Nothing here knows what a physical milestone is. The server sends the
 * columns along with the rows, so the same screen edits all four kinds and a
 * column added to a template row on the server appears here without a change.
 *
 * The formula column is the one that matters: it is what turns a template row
 * into a dated deadline on every project built from it.
 */
export default function ObligationTemplateEditor({
  templateId, open, onClose,
}: {
  templateId: number | null
  open: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<TemplateRowValues & { id?: number } | null>(null)
  const [deleting, setDeleting] = useState<{ id: number; label: string } | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['template-rows', templateId],
    queryFn: () => templateAdminApi.contractRows(templateId!),
    enabled: open && templateId !== null,
  })

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['template-rows', templateId] })
    queryClient.invalidateQueries({ queryKey: ['template-overview'] })
  }

  const save = useMutation({
    async mutationFn(values: TemplateRowValues & { id?: number }) {
      const { id, ...rest } = values
      return id
        ? templateAdminApi.updateRow(templateId!, id, rest)
        : templateAdminApi.createRow(templateId!, rest)
    },
    onSuccess(_, values) {
      toast.success(values.id ? 'Row updated' : 'Row added')
      setEditing(null)
      refresh()
    },
  })

  const remove = useMutation({
    mutationFn: (rowId: number) => templateAdminApi.deleteRow(templateId!, rowId),
    onSuccess() {
      toast.success('Row deleted')
      setDeleting(null)
      refresh()
    },
  })

  /** The first two text columns, which is what makes a row recognisable. */
  const summaryColumns = useMemo(() => {
    const columns = data?.columns ?? []
    const required = columns.filter((c) => c.required)
    const rest = columns.filter((c) => !c.required && c.type !== 'number')
    return [...required, ...rest].slice(0, 3)
  }, [data])

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        size="xl"
        title={data?.template.label ?? 'Template rows'}
        subtitle={
          data
            ? `${data.rows.length} row${data.rows.length === 1 ? '' : 's'} · `
              + `every project created in this sector is built from them`
            : undefined
        }
        footer={
          <div className="flex items-center justify-between w-full">
            <p className="text-xs text-ink-subtle">
              Editing these changes what the next project is built from.
              Projects already created keep the terms copied onto them.
            </p>
            <button className="btn-secondary" onClick={onClose}>Close</button>
          </div>
        }
      >
        {isLoading || !data ? (
          <PageLoader label="Loading the template" />
        ) : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                className="btn-primary btn-sm"
                onClick={() => setEditing({})}
              >
                <Plus className="w-4 h-4" />Add row
              </button>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="th w-14">#</th>
                    {summaryColumns.map((c) => (
                      <th key={c.name} className="th">{c.label}</th>
                    ))}
                    <th className="th w-24" />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id} className="row-hover">
                      <td className="td tabular-nums text-ink-subtle">{row.row_no}</td>
                      {summaryColumns.map((c) => (
                        <td key={c.name} className="td max-w-xs truncate">
                          {String(row[c.name] ?? '—')}
                        </td>
                      ))}
                      <td className="td text-right whitespace-nowrap">
                        <button
                          className="btn-ghost btn-sm"
                          title="Edit this row"
                          onClick={() => setEditing({ ...row })}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          className="btn-ghost btn-sm text-rose-600"
                          title="Delete this row"
                          onClick={() => setDeleting({
                            id: row.id,
                            label: String(row[summaryColumns[0]?.name] ?? `Row ${row.row_no}`),
                          })}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {data.rows.length === 0 && (
                    <tr>
                      <td className="td text-ink-muted" colSpan={summaryColumns.length + 2}>
                        No rows yet. Add one, or copy this template from another
                        sector and edit what differs.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Drawer>

      <RowForm
        columns={data?.columns ?? []}
        value={editing}
        busy={save.isPending}
        onCancel={() => setEditing(null)}
        onSave={(values) => save.mutate(values)}
      />

      <ConfirmDialog
        open={deleting !== null}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        busy={remove.isPending}
        title="Delete this row?"
        confirmLabel="Delete row"
        message={`"${deleting?.label ?? ''}" will no longer be created on new `
          + 'projects. Obligations already built from it are not touched.'}
      />
    </>
  )
}

/** One row's form, laid out from the column spec. */
function RowForm({
  columns, value, busy, onCancel, onSave,
}: {
  columns: TemplateColumn[]
  value: (TemplateRowValues & { id?: number }) | null
  busy: boolean
  onCancel: () => void
  onSave: (values: TemplateRowValues & { id?: number }) => void
}) {
  const [draft, setDraft] = useState<TemplateRowValues & { id?: number }>({})
  const [openedFor, setOpenedFor] = useState<unknown>(null)

  // Reset when a different row is opened, without an effect: the row being
  // edited is the only thing that changes what the form should hold.
  if (value !== null && openedFor !== value) {
    setOpenedFor(value)
    setDraft({ ...value })
  }

  return (
    <Modal
      open={value !== null}
      onClose={onCancel}
      size="lg"
      title={value?.id ? 'Edit row' : 'Add row'}
      description="A formula such as D+30 is what gives this row a real date on
                   each project. D is the appointed date, DLOA the LOA date,
                   DS a drawing's submission."
      footer={
        <>
          <button className="btn-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => onSave(draft)}
          >
            {busy ? 'Saving…' : 'Save row'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        {columns.map((column) => {
          const wide = column.type === 'textarea'
          return (
            <Field
              key={column.name}
              label={column.label}
              required={column.required}
              hint={column.hint ?? undefined}
              className={wide ? 'md:col-span-2' : undefined}
            >
              {wide ? (
                <textarea
                  className="input min-h-[72px]"
                  value={String(draft[column.name] ?? '')}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [column.name]: e.target.value }))}
                />
              ) : (
                <input
                  className={column.type === 'formula' ? 'input font-mono' : 'input'}
                  type={column.type === 'number' ? 'number' : 'text'}
                  step={column.type === 'number' ? 'any' : undefined}
                  value={String(draft[column.name] ?? '')}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      [column.name]: e.target.value === '' ? null : e.target.value,
                    }))}
                />
              )}
            </Field>
          )
        })}
      </div>
    </Modal>
  )
}
