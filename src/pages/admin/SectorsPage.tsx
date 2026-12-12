import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { sectorApi } from '@/api/endpoints'
import {
  Field, Modal, PageHeader, PageLoader, SectorPill, Spinner,
} from '@/components/ui'
import type { Sector } from '@/types'

const EMPTY = {
  slug: '', name: '', display_order: 0, color: '#10b981', is_active: true,
}

export default function SectorsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Sector | null>(null)
  const [form, setForm] = useState({ ...EMPTY })

  const { data, isLoading } = useQuery({
    queryKey: ['sectors', 'all'], queryFn: () => sectorApi.list(true),
  })

  const save = useMutation({
    mutationFn: () =>
      editing
        ? sectorApi.update(editing.id, {
            name: form.name, display_order: form.display_order,
            color: form.color, is_active: form.is_active,
          })
        : sectorApi.create(form),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['sectors'] })
      toast.success(editing ? 'Sector updated' : 'Sector created')
      setOpen(false)
      setEditing(null)
    },
  })

  function openNew() {
    setEditing(null)
    setForm({ ...EMPTY, display_order: (data?.length ?? 0) + 1 })
    setOpen(true)
  }

  function openEdit(s: Sector) {
    setEditing(s)
    setForm({
      slug: s.slug, name: s.name, display_order: s.display_order,
      color: s.color, is_active: s.is_active,
    })
    setOpen(true)
  }

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Sectors"
        subtitle="The sector bar shown after login: Railway, Highway, Metro, Buildings — and anything else you add."
        actions={
          <button className="btn-primary" onClick={openNew}>
            <Plus className="w-4 h-4" /> New sector
          </button>
        }
      />

      <div className="card p-5">
        <p className="section-title mb-3">Preview</p>
        <div className="flex flex-wrap gap-3">
          {data?.filter((s) => s.is_active).map((s) => (
            <SectorPill
              key={s.id} name={s.name} color={s.color} count={s.project_count}
            />
          ))}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="table-wrap">
          <table className="w-full">
            <thead>
              <tr>
                <th className="th">Order</th>
                <th className="th">Name</th>
                <th className="th">Slug</th>
                <th className="th">Colour</th>
                <th className="th text-center">Projects</th>
                <th className="th">Status</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.map((s) => (
                <tr key={s.id} className="group row-hover">
                  <td className="td text-ink-subtle tabular-nums">
                    {s.display_order}
                  </td>
                  {/* Name and colour read as one thing — the swatch is the
                      sector's identity, not a separate attribute. */}
                  <td className="td td-primary">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: s.color,
                          boxShadow: `0 0 0 3px ${s.color}22`,
                        }}
                      />
                      {s.name}
                    </div>
                  </td>
                  <td className="td font-mono text-xs text-ink-muted">{s.slug}</td>
                  <td className="td">
                    <span className="chip font-mono !text-2xs">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.color}
                    </span>
                  </td>
                  <td className="td text-center tabular-nums font-medium">
                    {s.project_count}
                  </td>
                  <td className="td">
                    <span className={`badge ${s.is_active
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
                      : 'bg-slate-100 text-slate-600'}`}>
                      {s.is_active ? 'Active' : 'Hidden'}
                    </span>
                  </td>
                  <td className="td text-right">
                    <div className="row-actions inline-flex">
                    <button className="btn-ghost btn-sm" onClick={() => openEdit(s)}>
                      <Pencil className="w-4 h-4" />
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={open} onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'New sector'} size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={!form.name.trim() || (!editing && !form.slug.trim())
                        || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending && <Spinner className="w-4 h-4" />} Save
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name" required>
            <input
              className="input" value={form.name}
              onChange={(e) => {
                const name = e.target.value
                setForm((f) => ({
                  ...f,
                  name,
                  // Derive the slug from the name until the sector exists;
                  // afterwards it is immutable because paths depend on it.
                  slug: editing
                    ? f.slug
                    : name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, ''),
                }))
              }}
              placeholder="Railway"
            />
          </Field>
          <Field
            label="Slug" required
            hint={editing
              ? 'Fixed after creation — storage paths depend on it'
              : 'Used in URLs and in the storage folder path'}
          >
            <input
              className="input font-mono" value={form.slug} disabled={Boolean(editing)}
              onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Display order">
              <input
                type="number" className="input" value={form.display_order}
                onChange={(e) =>
                  setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              />
            </Field>
            <Field label="Colour">
              <input
                type="color" className="input !p-1 h-[38px]" value={form.color}
                onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-slate-300 text-brand-600"
              checked={form.is_active}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            <span className="text-sm text-slate-700">Show in the sector bar</span>
          </label>
        </div>
      </Modal>
    </div>
  )
}
