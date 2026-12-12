import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, Building2, Pencil, Plus, PlugZap } from 'lucide-react'
import toast from 'react-hot-toast'
import { contractorApi } from '@/api/endpoints'
import {
  Avatar, EmptyState, Field, Modal, PageHeader, PageLoader, Spinner,
} from '@/components/ui'
import type { Contractor } from '@/types'

const EMPTY = {
  code: '', name: '', address: '', authorized_rep_name: '',
  authorized_rep_mobile: '', email: '', gst_no: '', pan_no: '', is_active: true,
  progress_client_id: '', progress_client_secret: '',
}

export default function ContractorsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Contractor | null>(null)
  const [form, setForm] = useState({ ...EMPTY })
  const [q, setQ] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['contractors', q],
    queryFn: () => contractorApi.list({ q: q || undefined }),
  })

  const save = useMutation({
    mutationFn: () => {
      // The API rejects an empty string where it expects an email.
      const { progress_client_secret, ...rest } = form
      const payload: Partial<Contractor> = { ...rest, email: form.email || null }
      // A blank secret keeps the stored one, so it is only sent when typed.
      if (progress_client_secret.trim()) {
        payload.progress_client_secret = progress_client_secret.trim()
      }
      return editing
        ? contractorApi.update(editing.id, payload)
        : contractorApi.create(payload)
    },
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['contractors'] })
      toast.success(editing ? 'Contractor updated' : 'Contractor created')
      close()
    },
  })

  const checkProgress = useMutation({
    mutationFn: (id: number) => contractorApi.checkProgress(id),
    onSuccess(info) {
      toast.success(`Connected as ${info.client_name || info.client_id}`)
    },
  })

  function openNew() {
    setEditing(null)
    setForm({ ...EMPTY })
    setOpen(true)
  }

  function openEdit(c: Contractor) {
    setEditing(c)
    setForm({
      code: c.code, name: c.name, address: c.address ?? '',
      authorized_rep_name: c.authorized_rep_name ?? '',
      authorized_rep_mobile: c.authorized_rep_mobile ?? '',
      email: c.email ?? '', gst_no: c.gst_no ?? '', pan_no: c.pan_no ?? '',
      is_active: c.is_active,
      progress_client_id: c.progress_client_id ?? '', progress_client_secret: '',
    })
    setOpen(true)
  }

  function close() {
    setOpen(false)
    setEditing(null)
  }

  const set = (key: keyof typeof EMPTY, value: string | boolean) =>
    setForm((f) => ({ ...f, [key]: value }))

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Contractors"
        subtitle="Agencies executing contracts. Each contractor's data is isolated from the others."
        actions={
          <button className="btn-primary" onClick={openNew}>
            <Plus className="w-4 h-4" /> New contractor
          </button>
        }
      />

      <div className="card p-4">
        <input
          className="input max-w-sm" value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or code…"
        />
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <PageLoader />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<Building2 className="w-6 h-6" />}
            title="No contractors"
            description="Create a contractor before adding its projects and users."
            action={
              <button className="btn-primary" onClick={openNew}>
                <Plus className="w-4 h-4" /> New contractor
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Code</th>
                  <th className="th">Name</th>
                  <th className="th">Authorized representative</th>
                  <th className="th">Email</th>
                  <th className="th text-center">Projects</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((c) => (
                  <tr key={c.id} className="group row-hover">
                    <td className="td">
                      <span className="chip font-mono !text-2xs">{c.code}</span>
                    </td>
                    <td className="td td-primary">
                      <div className="flex items-center gap-3">
                        <Avatar name={c.name} size="sm" />
                        <span className="truncate">{c.name}</span>
                      </div>
                    </td>
                    <td className="td">
                      {c.authorized_rep_name ?? '—'}
                      {c.authorized_rep_mobile && (
                        <span className="td-sub tabular-nums">
                          {c.authorized_rep_mobile}
                        </span>
                      )}
                    </td>
                    <td className="td text-ink-muted">{c.email ?? '—'}</td>
                    <td className="td text-center">
                      <Link
                        to={`/projects?contractor_id=${c.id}`}
                        className="inline-flex items-center justify-center min-w-[1.75rem]
                                   h-7 px-2 rounded-lg text-xs font-semibold
                                   tabular-nums bg-slate-100 text-slate-700
                                   hover:bg-brand-50 hover:text-brand-800
                                   transition-colors"
                      >
                        {c.project_count}
                      </Link>
                    </td>
                    <td className="td">
                      <span className={`badge ${c.is_active
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
                        : 'bg-slate-100 text-slate-600'}`}>
                        {c.is_active ? 'Active' : 'Inactive'}
                      </span>
                      {c.progress_configured && (
                        <span
                          className="badge bg-brand-50 text-brand-700 ml-1.5"
                          title="Progress monitoring credentials are set"
                        >
                          <Activity className="w-3 h-3" /> Progress
                        </span>
                      )}
                    </td>
                    <td className="td text-right">
                      <div className="row-actions inline-flex">
                      <button className="btn-ghost btn-sm" onClick={() => openEdit(c)}>
                        <Pencil className="w-4 h-4" />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={open} onClose={close}
        title={editing ? `Edit ${editing.name}` : 'New contractor'}
        footer={
          <>
            <button className="btn-secondary" onClick={close}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!form.name.trim() || !form.code.trim() || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending && <Spinner className="w-4 h-4" />} Save
            </button>
          </>
        }
      >
        <div className="field-group">
          <span className="field-group-title">The firm</span>
          <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" required hint="Short unique identifier">
            <input
              className="input font-mono" value={form.code} disabled={Boolean(editing)}
              onChange={(e) => set('code', e.target.value.toUpperCase())}
              placeholder="ECOSPACE"
            />
          </Field>
          <Field label="Name" required>
            <input
              className="input" value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <textarea
              className="input" rows={2} value={form.address}
              onChange={(e) => set('address', e.target.value)}
            />
          </Field>
          </div>
        </div>

        <div className="field-group">
          <span className="field-group-title">Contact</span>
          <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Authorized representative"
            hint="With whom the Authority will communicate"
          >
            <input
              className="input" value={form.authorized_rep_name}
              onChange={(e) => set('authorized_rep_name', e.target.value)}
            />
          </Field>
          <Field label="Representative mobile">
            <input
              className="input" value={form.authorized_rep_mobile}
              onChange={(e) => set('authorized_rep_mobile', e.target.value)}
            />
          </Field>
          <Field label="Email">
            <input
              type="email" className="input" value={form.email}
              onChange={(e) => set('email', e.target.value)}
            />
          </Field>
          </div>
        </div>

        <div className="field-group">
          <span className="field-group-title">Statutory</span>
          <div className="grid gap-4 sm:grid-cols-2">
          <Field label="GST no.">
            <input
              className="input" value={form.gst_no}
              onChange={(e) => set('gst_no', e.target.value)}
            />
          </Field>
          <Field label="PAN no.">
            <input
              className="input" value={form.pan_no}
              onChange={(e) => set('pan_no', e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-slate-300 text-brand-600"
              checked={form.is_active}
              onChange={(e) => set('is_active', e.target.checked)}
            />
            <span className="text-sm text-slate-700">Active</span>
          </label>
          </div>
        </div>

        <div className="field-group">
          <span className="field-group-title">Project progress monitoring</span>
          <p className="text-xs text-ink-muted -mt-1 mb-3">
            The client id and secret this contractor was issued by the Project
            Progress Monitoring application. With both set, its projects show a
            progress popup. Clear the client id to switch it off.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client ID">
            <input
              className="input font-mono" value={form.progress_client_id}
              onChange={(e) => set('progress_client_id', e.target.value)}
              autoComplete="off" spellCheck={false}
            />
          </Field>
          <Field
            label="Client secret"
            hint={editing?.progress_configured
              ? 'Stored — leave blank to keep it'
              : undefined}
          >
            <input
              type="password" className="input font-mono"
              value={form.progress_client_secret}
              onChange={(e) => set('progress_client_secret', e.target.value)}
              placeholder={editing?.progress_configured ? '••••••••••••' : ''}
              autoComplete="new-password" spellCheck={false}
            />
          </Field>
          </div>
          {editing?.progress_configured && (
            <button
              type="button" className="btn-secondary btn-sm mt-3"
              disabled={checkProgress.isPending}
              onClick={() => checkProgress.mutate(editing.id)}
              title="Checks the saved credentials, not unsaved edits"
            >
              {checkProgress.isPending
                ? <Spinner className="w-3.5 h-3.5" />
                : <PlugZap className="w-3.5 h-3.5" />}
              Test saved credentials
            </button>
          )}
        </div>
      </Modal>
    </div>
  )
}
