import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, Plus, Save, Shield, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { roleApi } from '@/api/endpoints'
import {
  ConfirmDialog, Field, Modal, PageHeader, PageLoader, Spinner,
} from '@/components/ui'
import { usePermission } from '@/store/auth'
import type { Role } from '@/types'

/**
 * "Access of all role should be configurable" — every role, including the
 * system ones, has an editable permission matrix here.
 */
export default function RolesPage() {
  const queryClient = useQueryClient()
  const { can } = usePermission()

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [description, setDescription] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [newRole, setNewRole] = useState({ name: '', description: '', scope: false })
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null)

  const { data: roles, isLoading } = useQuery({
    queryKey: ['roles'], queryFn: roleApi.list,
  })
  const { data: permissions } = useQuery({
    queryKey: ['permissions'], queryFn: roleApi.permissions,
  })

  const selected = roles?.find((r) => r.id === selectedId) ?? null

  useEffect(() => {
    if (!selectedId && roles?.length) setSelectedId(roles[0].id)
  }, [roles, selectedId])

  useEffect(() => {
    if (selected) {
      setChecked(new Set(selected.permissions.map((p) => p.code)))
      setDescription(selected.description)
    }
  }, [selected])

  const byModule = useMemo(() => {
    const groups: Record<string, typeof permissions> = {}
    permissions?.forEach((p) => {
      ;(groups[p.module] ??= []).push(p)
    })
    return groups
  }, [permissions])

  const dirty = useMemo(() => {
    if (!selected) return false
    const current = new Set(selected.permissions.map((p) => p.code))
    if (current.size !== checked.size) return true
    for (const code of checked) if (!current.has(code)) return true
    return description !== selected.description
  }, [selected, checked, description])

  const save = useMutation({
    mutationFn: () => roleApi.update(selectedId!, {
      description, permission_codes: [...checked],
    }),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Role access updated')
    },
  })

  const create = useMutation({
    mutationFn: () => roleApi.create({
      name: newRole.name, description: newRole.description,
      is_contractor_scope: newRole.scope, permission_codes: [],
    }),
    onSuccess(role) {
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Role created — now assign its permissions')
      setCreateOpen(false)
      setNewRole({ name: '', description: '', scope: false })
      setSelectedId(role.id)
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => roleApi.remove(id),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      toast.success('Role deleted')
      setDeleteTarget(null)
      setSelectedId(null)
    },
  })

  function toggle(code: string) {
    setChecked((prev) => {
      const next = new Set(prev)
      next.has(code) ? next.delete(code) : next.add(code)
      return next
    })
  }

  function toggleModule(module: string) {
    const codes = (byModule[module] ?? []).map((p) => p.code)
    const allOn = codes.every((c) => checked.has(c))
    setChecked((prev) => {
      const next = new Set(prev)
      codes.forEach((c) => (allOn ? next.delete(c) : next.add(c)))
      return next
    })
  }

  if (isLoading) return <PageLoader />

  const editable = can('role.manage')

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title="Roles & Access"
        subtitle="Every role is a bundle of permissions. Change any role's access here — system roles included."
        actions={
          editable && (
            <button className="btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> New role
            </button>
          )
        }
      />

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <div className="card p-2 h-fit">
          {roles?.map((r) => (
            <button
              key={r.id}
              onClick={() => setSelectedId(r.id)}
              className={clsx(
                'w-full text-left px-3 py-2.5 rounded-lg mb-0.5',
                selectedId === r.id ? 'bg-brand-100' : 'hover:bg-slate-100',
              )}
            >
              <div className="flex items-center gap-2">
                <Shield className={clsx('w-4 h-4 shrink-0',
                  selectedId === r.id ? 'text-brand-700' : 'text-ink-subtle')} />
                <span className={clsx('text-sm font-medium truncate',
                  selectedId === r.id ? 'text-brand-900' : 'text-slate-700')}>
                  {r.name}
                </span>
                {r.is_system && <Lock className="w-3 h-3 text-ink-subtle shrink-0" />}
              </div>
              <p className="text-xs text-ink-muted mt-0.5 ml-6">
                {r.permissions.length} permission{r.permissions.length === 1 ? '' : 's'}
                {r.is_contractor_scope && ' · contractor scope'}
              </p>
            </button>
          ))}
        </div>

        {selected && (
          <div className="card">
            <div className="px-5 py-4 border-b hairline border-b-[1px] flex flex-wrap
                            items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold text-ink flex items-center gap-2">
                  {selected.name}
                  {selected.is_system && (
                    <span className="badge bg-slate-100 text-slate-600">
                      <Lock className="w-3 h-3" /> System role
                    </span>
                  )}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {checked.size} of {permissions?.length ?? 0} permissions granted
                </p>
              </div>
              <div className="flex gap-2">
                {editable && !selected.is_system && (
                  <button
                    className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                    onClick={() => setDeleteTarget(selected)}
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                )}
                {editable && (
                  <button
                    className="btn-primary btn-sm"
                    disabled={!dirty || save.isPending}
                    onClick={() => save.mutate()}
                  >
                    {save.isPending
                      ? <Spinner className="w-3.5 h-3.5" />
                      : <Save className="w-3.5 h-3.5" />}
                    Save changes
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 space-y-5">
              <Field label="Description">
                <input
                  className="input" value={description} disabled={!editable}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>

              {Object.entries(byModule).map(([module, perms]) => {
                const codes = (perms ?? []).map((p) => p.code)
                const allOn = codes.every((c) => checked.has(c))
                const someOn = codes.some((c) => checked.has(c))
                return (
                  <div key={module} className="rounded-lg hairline border">
                    <div className="flex items-center justify-between px-4 py-2.5
                                    bg-slate-50 rounded-t-lg">
                      <p className="section-title">{module}</p>
                      {editable && (
                        <button
                          onClick={() => toggleModule(module)}
                          className="text-xs font-medium text-brand-700 hover:underline"
                        >
                          {allOn ? 'Clear all' : someOn ? 'Select all' : 'Select all'}
                        </button>
                      )}
                    </div>
                    <div className="p-3 grid gap-2 sm:grid-cols-2">
                      {perms?.map((p) => (
                        <label
                          key={p.id}
                          className={clsx(
                            'flex items-start gap-2 p-2 rounded-lg',
                            editable ? 'cursor-pointer hover:bg-slate-50'
                                     : 'cursor-default',
                          )}
                        >
                          <input
                            type="checkbox"
                            className="w-4 h-4 mt-0.5 rounded border-slate-300
                                       text-brand-600"
                            checked={checked.has(p.code)}
                            disabled={!editable}
                            onChange={() => toggle(p.code)}
                          />
                          <div className="min-w-0">
                            <p className="text-sm text-slate-700">{p.description}</p>
                            <p className="text-2xs font-mono text-ink-subtle">
                              {p.code}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <Modal
        open={createOpen} onClose={() => setCreateOpen(false)} title="New role"
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={newRole.name.trim().length < 2 || create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending && <Spinner className="w-4 h-4" />} Create
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Role name" required hint="Stored uppercase with underscores">
            <input
              className="input font-mono" value={newRole.name} autoFocus
              onChange={(e) => setNewRole((r) => ({ ...r, name: e.target.value }))}
              placeholder="PROJECT_REVIEWER"
            />
          </Field>
          <Field label="Description">
            <input
              className="input" value={newRole.description}
              onChange={(e) =>
                setNewRole((r) => ({ ...r, description: e.target.value }))}
            />
          </Field>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
              checked={newRole.scope}
              onChange={(e) => setNewRole((r) => ({ ...r, scope: e.target.checked }))}
            />
            <span className="text-sm text-slate-700">
              Contractor scope
              <span className="block text-xs text-ink-muted">
                Holders only ever see their own contractor's data.
              </span>
            </span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete role"
        message={`Delete the role ${deleteTarget?.name}? This fails if any user still holds it.`}
        busy={remove.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  )
}
