import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, Pencil, Plus, ShieldCheck, UserX, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import { contractorApi, roleApi, userApi } from '@/api/endpoints'
import {
  Avatar, ConfirmDialog, EmptyState, Field, Modal, PageHeader, PageLoader,
  Pagination, Spinner,
} from '@/components/ui'
import { usePermission } from '@/store/auth'
import type { Role, UserListItem } from '@/types'

const EMPTY = {
  email: '', username: '', password: '', full_name: '', mobile: '',
  designation: '', contractor_id: '' as string | number, role_ids: [] as number[],
  is_active: true,
}

export default function UsersPage() {
  const queryClient = useQueryClient()
  const { can, isAdminSide } = usePermission()

  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [contractorFilter, setContractorFilter] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<UserListItem | null>(null)
  const [form, setForm] = useState({ ...EMPTY })
  const [deactivateTarget, setDeactivateTarget] = useState<UserListItem | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['users', page, q, contractorFilter],
    queryFn: () => userApi.list({
      page, page_size: 20,
      ...(q ? { q } : {}),
      ...(contractorFilter ? { contractor_id: Number(contractorFilter) } : {}),
    }),
  })
  const { data: roles } = useQuery({ queryKey: ['roles'], queryFn: roleApi.list })
  const { data: contractors } = useQuery({
    queryKey: ['contractors'], queryFn: () => contractorApi.list(),
    enabled: isAdminSide,
  })

  const save = useMutation({
    mutationFn: () => {
      const base = {
        email: form.email, full_name: form.full_name,
        mobile: form.mobile || null, designation: form.designation || null,
        contractor_id: form.contractor_id === '' ? null : Number(form.contractor_id),
        role_ids: form.role_ids, is_active: form.is_active,
      }
      if (editing) {
        // Only send a password when the admin actually typed a new one.
        return userApi.update(editing.id, {
          ...base, ...(form.password ? { password: form.password } : {}),
        })
      }
      return userApi.create({
        ...base, username: form.username, password: form.password,
      })
    },
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success(editing ? 'User updated' : 'User created')
      close()
    },
  })

  const deactivate = useMutation({
    mutationFn: (id: number) => userApi.deactivate(id),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success('User deactivated')
      setDeactivateTarget(null)
    },
  })

  function openNew() {
    setEditing(null)
    setForm({ ...EMPTY })
    setOpen(true)
  }

  function openEdit(u: UserListItem) {
    setEditing(u)
    setForm({
      email: u.email, username: u.username, password: '',
      full_name: u.full_name, mobile: u.mobile ?? '',
      designation: u.designation ?? '',
      contractor_id: u.contractor_id ?? '',
      role_ids: u.roles.map((r) => r.id), is_active: u.is_active,
    })
    setOpen(true)
  }

  function close() { setOpen(false); setEditing(null) }

  const toggleRole = (id: number) =>
    setForm((f) => ({
      ...f,
      role_ids: f.role_ids.includes(id)
        ? f.role_ids.filter((r) => r !== id)
        : [...f.role_ids, id],
    }))

  /**
   * A contractor admin may only grant roles scoped to their own contractor —
   * handing out a cross-contractor role such as SUPER_ADMIN would let their
   * staff read every other contractor's contracts, and the API refuses it.
   * Roles the user already holds stay listed but locked, so editing such a
   * user never silently strips them.
   */
  const heldRoleIds = useMemo(
    () => new Set(editing?.roles.map((r) => r.id) ?? []),
    [editing],
  )
  const isLocked = (r: Role) => !isAdminSide && !r.is_contractor_scope
  const visibleRoles = useMemo(
    () => (roles ?? []).filter(
      (r) => isAdminSide || r.is_contractor_scope || heldRoleIds.has(r.id),
    ),
    [roles, isAdminSide, heldRoleIds],
  )

  const canSubmit = editing
    ? form.email.trim() !== ''
    : form.email.trim() !== '' && form.username.trim() !== ''
      && form.password.length >= 8

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Users"
        subtitle="Login accounts and the roles that decide what each one can do."
        actions={
          can('user.create') && (
            <button className="btn-primary" onClick={openNew}>
              <Plus className="w-4 h-4" /> New user
            </button>
          )
        }
      />

      <div className="card p-4 flex flex-wrap gap-4">
        <input
          className="input max-w-xs" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1) }}
          placeholder="Search name, email or username…"
        />
        {isAdminSide && (
          <select
            className="input max-w-xs" value={contractorFilter}
            onChange={(e) => { setContractorFilter(e.target.value); setPage(1) }}
          >
            <option value="">All contractors</option>
            <option value="0">Admin side (no contractor)</option>
            {contractors?.items.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <PageLoader />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<Users className="w-6 h-6" />} title="No users found"
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="th">Name</th>
                    <th className="th">Email / username</th>
                    <th className="th">Roles</th>
                    <th className="th">Contractor</th>
                    <th className="th">Status</th>
                    <th className="th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((u) => (
                    <tr key={u.id} className="group row-hover">
                      <td className="td td-primary">
                        {/* The avatar carries the row: at a glance a list of
                            names becomes a list of people. */}
                        <div className="flex items-center gap-3">
                          <Avatar name={u.full_name || u.username} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate">{u.full_name || '—'}</p>
                            {u.designation && (
                              <span className="td-sub">{u.designation}</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="td">
                        <p className="truncate">{u.email}</p>
                        <span className="td-sub font-mono">{u.username}</span>
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap gap-1">
                          {u.is_superadmin && (
                            <span className="badge bg-brand-gradient text-white">
                              <ShieldCheck className="w-3 h-3" />
                              Super admin
                            </span>
                          )}
                          {u.roles.map((r) => (
                            <span
                              key={r.id}
                              className="badge bg-slate-100 text-slate-600"
                            >
                              {r.name.toLowerCase().replace(/_/g, ' ')}
                            </span>
                          ))}
                          {!u.is_superadmin && u.roles.length === 0 && (
                            <span className="text-xs text-ink-subtle">No role</span>
                          )}
                        </div>
                      </td>
                      <td className="td text-ink-muted">
                        <span className="truncate block max-w-[14rem]">
                          {contractors?.items.find((c) => c.id === u.contractor_id)?.name
                            ?? (u.contractor_id ? `#${u.contractor_id}` : 'Admin side')}
                        </span>
                      </td>
                      <td className="td">
                        <span className={`badge ${u.is_active
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
                          : 'bg-slate-100 text-slate-600'}`}>
                          {u.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="td text-right">
                        <div className="row-actions flex justify-end gap-1">
                          {can('user.update') && (
                            <button
                              className="btn-ghost btn-sm" onClick={() => openEdit(u)}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {can('user.delete') && u.is_active && (
                            <button
                              className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                              onClick={() => setDeactivateTarget(u)}
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page} pages={data.pages} total={data.total}
              pageSize={data.page_size} onPage={setPage}
            />
          </>
        )}
      </div>

      <Modal
        open={open} onClose={close}
        title={editing ? `Edit ${editing.full_name || editing.username}` : 'New user'}
        footer={
          <>
            <button className="btn-secondary" onClick={close}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!canSubmit || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending && <Spinner className="w-4 h-4" />} Save
            </button>
          </>
        }
      >
        <div className="field-group">
          <span className="field-group-title">Identity</span>
          <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input
              className="input" value={form.full_name}
              onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
            />
          </Field>
          <Field label="Designation">
            <input
              className="input" value={form.designation}
              onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
              placeholder="Site Engineer, Contract Head…"
            />
          </Field>
          </div>
        </div>

        <div className="field-group">
          <span className="field-group-title">Sign-in</span>
          <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" required>
            <input
              type="email" className="input" value={form.email}
              autoComplete="off"
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field>
          <Field label="Username" required>
            <input
              className="input font-mono" value={form.username}
              disabled={Boolean(editing)} autoComplete="off"
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
            />
          </Field>
          <Field
            label={editing ? 'New password' : 'Password'}
            required={!editing}
            hint={editing
              ? 'Leave blank to keep the current password'
              : 'At least 8 characters'}
          >
            {/* autoComplete="new-password" stops the browser from silently
                autofilling a saved credential here — without it, opening the
                edit dialog and saving would overwrite the account's password. */}
            <input
              type="password" className="input" value={form.password}
              autoComplete="new-password"
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          </Field>
          <Field label="Mobile">
            <input
              className="input" value={form.mobile}
              onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
            />
          </Field>
          </div>
        </div>

        <div className="field-group">
          <span className="field-group-title">Access</span>
          <div className="grid gap-4 sm:grid-cols-2">
          {isAdminSide && (
            <Field
              label="Contractor" className="sm:col-span-2"
              hint="Leave empty for an admin-side account that sees every contractor"
            >
              <select
                className="input" value={form.contractor_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, contractor_id: e.target.value }))}
              >
                <option value="">Admin side — no contractor</option>
                {contractors?.items.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
          )}

          <div className="sm:col-span-2">
            <label className="label">Roles</label>
            {!isAdminSide && (
              <p className="hint !mt-0 mb-2">
                Only roles scoped to your own contractor can be granted.
                Cross-contractor roles are reserved for administrators.
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {visibleRoles.map((r) => {
                const locked = isLocked(r)
                return (
                  <label
                    key={r.id}
                    className={`flex items-start gap-2 p-2.5 rounded-lg border
                                border-slate-200 ${locked
                      ? 'bg-slate-50 cursor-not-allowed'
                      : 'cursor-pointer hover:border-brand-300'}`}
                    title={locked
                      ? 'This role is managed by an administrator'
                      : undefined}
                  >
                    <input
                      type="checkbox"
                      className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
                      checked={form.role_ids.includes(r.id)}
                      disabled={locked}
                      onChange={() => toggleRole(r.id)}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800
                                    flex items-center gap-1.5">
                        {r.name}
                        {locked && <Lock className="w-3 h-3 text-ink-subtle" />}
                      </p>
                      <p className="text-xs text-ink-muted line-clamp-2">
                        {r.description}
                      </p>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-slate-300 text-brand-600"
              checked={form.is_active}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            <span className="text-sm text-slate-700">Account is active</span>
          </label>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate user"
        confirmLabel="Deactivate"
        message={`${deactivateTarget?.full_name || deactivateTarget?.username} will no longer be able to sign in.`}
        busy={deactivate.isPending}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => deactivateTarget && deactivate.mutate(deactivateTarget.id)}
      />
    </div>
  )
}
