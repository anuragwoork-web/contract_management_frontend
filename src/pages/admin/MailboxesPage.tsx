import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle, CheckCircle2, Inbox, Mail, Pencil, Plug, Plus, RefreshCw,
  Trash2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { contractorApi, mailAccountApi, projectApi } from '@/api/endpoints'
import {
  ConfirmDialog, EmptyState, Field, Modal, PageHeader, PageLoader, Spinner,
} from '@/components/ui'
import { usePermission } from '@/store/auth'
import { fmtDateTime } from '@/utils/format'
import type { ConnectionTestResult, MailAccount, SyncStatus } from '@/types'

const EMPTY = {
  label: '', email_address: '', display_name: '',
  imap_host: '', imap_port: 993, imap_ssl: true, imap_username: '',
  imap_password: '', imap_folder: 'INBOX',
  smtp_host: '', smtp_port: 587, smtp_tls: true, smtp_username: '',
  smtp_password: '',
  default_project_id: '' as number | '',
  contractor_id: '' as number | '',
  auto_match_project: true, index_attachments: true, sync_since_days: 30,
  is_active: true, sync_enabled: true,
}

const SYNC_STYLE: Record<SyncStatus, string> = {
  NEVER_RUN: 'bg-slate-100 text-slate-600',
  RUNNING: 'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15',
  OK: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
  FAILED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15',
  DISABLED: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15',
}

/** Common providers, so nobody has to look up port numbers. */
const PRESETS: Record<string, Partial<typeof EMPTY>> = {
  gmail: {
    imap_host: 'imap.gmail.com', imap_port: 993, imap_ssl: true,
    smtp_host: 'smtp.gmail.com', smtp_port: 587, smtp_tls: true,
  },
  outlook: {
    imap_host: 'outlook.office365.com', imap_port: 993, imap_ssl: true,
    smtp_host: 'smtp.office365.com', smtp_port: 587, smtp_tls: true,
  },
  zoho: {
    imap_host: 'imap.zoho.in', imap_port: 993, imap_ssl: true,
    smtp_host: 'smtp.zoho.in', smtp_port: 587, smtp_tls: true,
  },
}

export default function MailboxesPage() {
  const queryClient = useQueryClient()
  const { can, isAdminSide } = usePermission()

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<MailAccount | null>(null)
  const [form, setForm] = useState({ ...EMPTY })
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MailAccount | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['mail-accounts'], queryFn: () => mailAccountApi.list(),
  })
  const { data: projects } = useQuery({
    queryKey: ['projects', 'picker'],
    queryFn: () => projectApi.list({ page_size: 200,
                                     sort_by: 'abbreviated_title',
                                     sort_dir: 'asc' }),
  })
  const { data: contractors } = useQuery({
    queryKey: ['contractors'], queryFn: () => contractorApi.list(),
    enabled: isAdminSide,
  })

  const set = <K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const applyPreset = (name: string) => {
    const preset = PRESETS[name]
    if (preset) setForm((f) => ({ ...f, ...preset }))
  }

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        ...form,
        default_project_id: Number(form.default_project_id),
        contractor_id: form.contractor_id === '' ? undefined
                                                 : Number(form.contractor_id),
      }
      // Blank password means "keep the stored one" on an edit.
      if (editing && !form.imap_password) delete payload.imap_password
      if (editing && !form.smtp_password) delete payload.smtp_password
      if (editing) delete payload.email_address
      return editing
        ? mailAccountApi.update(editing.id, payload)
        : mailAccountApi.create(payload)
    },
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['mail-accounts'] })
      toast.success(editing ? 'Mailbox updated' : 'Mailbox registered')
      close()
    },
  })

  const test = useMutation({
    mutationFn: (id: number) => mailAccountApi.test(id),
    onSuccess(result) {
      setTestResult(result)
      const ok = result.imap?.ok && result.smtp?.ok
      if (ok) toast.success('Both IMAP and SMTP connected')
      else toast('Connection check finished — see the details', { icon: 'ℹ️' })
    },
  })

  const sync = useMutation({
    mutationFn: (id: number) => mailAccountApi.sync(id, true),
    onSuccess(result) {
      queryClient.invalidateQueries({ queryKey: ['mail-accounts'] })
      queryClient.invalidateQueries({ queryKey: ['mail'] })
      if (result.ok) {
        toast.success(result.imported
          ? `Imported ${result.imported} new message${result.imported === 1 ? '' : 's'}`
          : 'Mailbox is up to date — nothing new')
      } else {
        toast.error(result.error ?? 'Sync failed')
      }
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => mailAccountApi.remove(id),
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: ['mail-accounts'] })
      toast.success('Mailbox removed. Imported mail is retained.')
      setDeleteTarget(null)
    },
  })

  function openNew() {
    setEditing(null)
    setTestResult(null)
    setForm({ ...EMPTY })
    setOpen(true)
  }

  function openEdit(account: MailAccount) {
    setEditing(account)
    setTestResult(null)
    setForm({
      ...EMPTY,
      label: account.label, email_address: account.email_address,
      display_name: account.display_name ?? '',
      imap_host: account.imap_host ?? '', imap_port: account.imap_port,
      imap_ssl: account.imap_ssl, imap_username: account.imap_username ?? '',
      imap_password: '', imap_folder: account.imap_folder,
      smtp_host: account.smtp_host ?? '', smtp_port: account.smtp_port,
      smtp_tls: account.smtp_tls, smtp_username: account.smtp_username ?? '',
      smtp_password: '',
      default_project_id: account.default_project_id,
      contractor_id: account.contractor_id,
      auto_match_project: account.auto_match_project,
      index_attachments: account.index_attachments,
      sync_since_days: account.sync_since_days,
      is_active: account.is_active, sync_enabled: account.sync_enabled,
    })
    setOpen(true)
  }

  function close() { setOpen(false); setEditing(null); setTestResult(null) }

  const canSubmit = Boolean(
    form.email_address.trim() && form.default_project_id !== ''
    && (isAdminSide ? form.contractor_id !== '' || !isAdminSide : true),
  )

  if (isLoading) return <PageLoader label="Loading mailboxes" />

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Mailboxes"
        subtitle="Connect a mailbox and incoming client mail is imported automatically — body into the mailbox, attachments into the project folders and the vector database."
        actions={
          can('mail_account.manage') && (
            <button className="btn-primary" onClick={openNew}>
              <Plus className="w-4 h-4" /> Register mailbox
            </button>
          )
        }
      />

      {(!data || data.items.length === 0) ? (
        <div className="card">
          <EmptyState
            icon={<Mail className="w-6 h-6" />}
            title="No mailbox connected"
            description="Register one to pull client mail in automatically. Without a mailbox you can still import .eml files or attachments by hand from a project's Mail Communication tab."
            action={
              can('mail_account.manage') && (
                <button className="btn-primary" onClick={openNew}>
                  <Plus className="w-4 h-4" /> Register mailbox
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.items.map((account) => (
            <div key={account.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Inbox className="w-4 h-4 text-brand-600 shrink-0" />
                    <p className="font-semibold text-ink truncate">
                      {account.label || account.email_address}
                    </p>
                  </div>
                  <p className="text-sm text-ink-muted mt-0.5 truncate">
                    {account.email_address}
                  </p>
                </div>
                <span className={`badge shrink-0 ${SYNC_STYLE[account.sync_status]}`}>
                  {account.sync_status.replace('_', ' ')}
                </span>
              </div>

              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Reading (IMAP)</dt>
                  <dd className="text-slate-800 text-right truncate">
                    {account.imap_configured
                      ? `${account.imap_host}:${account.imap_port}`
                      : <span className="text-amber-600">not configured</span>}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Sending (SMTP)</dt>
                  <dd className="text-slate-800 text-right truncate">
                    {account.smtp_configured
                      ? `${account.smtp_host}:${account.smtp_port}`
                      : <span className="text-amber-600">not configured</span>}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Default project</dt>
                  <dd className="text-slate-800 text-right truncate">
                    {account.default_project_title ?? `#${account.default_project_id}`}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Imported so far</dt>
                  <dd className="text-slate-800">{account.total_imported}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Last sync</dt>
                  <dd className="text-slate-800">
                    {fmtDateTime(account.last_synced_at)}
                  </dd>
                </div>
              </dl>

              {account.last_error && (
                <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                  <p className="text-xs text-rose-700 flex gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    {account.last_error}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t hairline border-t-[1px]">
                {can('mail.sync') && (
                  <button
                    className="btn-primary btn-sm"
                    disabled={!account.imap_configured
                              || (sync.isPending && sync.variables === account.id)}
                    onClick={() => sync.mutate(account.id)}
                  >
                    {sync.isPending && sync.variables === account.id
                      ? <Spinner className="w-3.5 h-3.5" />
                      : <RefreshCw className="w-3.5 h-3.5" />}
                    Sync now
                  </button>
                )}
                {can('mail_account.manage') && (
                  <>
                    <button
                      className="btn-secondary btn-sm"
                      disabled={test.isPending && test.variables === account.id}
                      onClick={() => { setEditing(account); test.mutate(account.id) }}
                    >
                      {test.isPending && test.variables === account.id
                        ? <Spinner className="w-3.5 h-3.5" />
                        : <Plug className="w-3.5 h-3.5" />}
                      Test connection
                    </button>
                    <button className="btn-secondary btn-sm"
                            onClick={() => openEdit(account)}>
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                      onClick={() => setDeleteTarget(account)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {testResult && editing?.id === account.id && !open && (
                <div className="mt-3 space-y-1.5">
                  {(['imap', 'smtp'] as const).map((kind) => {
                    const check = testResult[kind]
                    if (!check) return null
                    return (
                      <p key={kind}
                         className={`text-xs flex gap-1.5 ${check.ok
                           ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {check.ok
                          ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" />
                          : <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />}
                        <span><strong>{kind.toUpperCase()}:</strong> {check.message}</span>
                      </p>
                    )
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open} onClose={close} size="lg"
        title={editing ? `Edit ${editing.email_address}` : 'Register a mailbox'}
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
        <div className="space-y-5">
          <div className="rounded-xl bg-brand-50 border border-brand-200 p-3">
            <p className="text-sm text-brand-900">
              Passwords are encrypted before they are stored. For Gmail and
              Outlook use an <strong>app password</strong>, not your login
              password.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mailbox name" hint="How it appears in this list">
              <input className="input" value={form.label}
                     onChange={(e) => set('label', e.target.value)}
                     placeholder="Project correspondence" />
            </Field>
            <Field label="Email address" required>
              <input type="email" className="input" value={form.email_address}
                     disabled={Boolean(editing)}
                     onChange={(e) => set('email_address', e.target.value)}
                     placeholder="contracts@ecospace.co.in" />
            </Field>
            <Field label="Display name" hint="Shown as the sender on replies">
              <input className="input" value={form.display_name}
                     onChange={(e) => set('display_name', e.target.value)}
                     placeholder="Ecospace Infra — Contracts" />
            </Field>
            {isAdminSide && (
              <Field label="Contractor" required>
                <select className="input" value={form.contractor_id}
                        disabled={Boolean(editing)}
                        onChange={(e) => set('contractor_id',
                                              Number(e.target.value) || '')}>
                  <option value="">Select…</option>
                  {contractors?.items.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          <div>
            <p className="label">Quick setup</p>
            <div className="flex flex-wrap gap-2">
              {Object.keys(PRESETS).map((name) => (
                <button key={name} type="button" className="btn-secondary btn-sm"
                        onClick={() => applyPreset(name)}>
                  {name === 'gmail' ? 'Gmail' :
                   name === 'outlook' ? 'Outlook / Microsoft 365' : 'Zoho (India)'}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t hairline border-t-[1px] pt-4">
            <p className="section-title mb-1">Reading — IMAP</p>
            <p className="hint mb-3">Used to pull incoming client mail.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="IMAP host">
                <input className="input" value={form.imap_host}
                       onChange={(e) => set('imap_host', e.target.value)}
                       placeholder="imap.gmail.com" />
              </Field>
              <Field label="Port">
                <input type="number" className="input" value={form.imap_port}
                       onChange={(e) => set('imap_port', Number(e.target.value))} />
              </Field>
              <Field label="Username">
                <input className="input" value={form.imap_username}
                       autoComplete="off"
                       onChange={(e) => set('imap_username', e.target.value)} />
              </Field>
              <Field label={editing ? 'Password (blank = unchanged)' : 'Password'}>
                <input type="password" className="input" value={form.imap_password}
                       autoComplete="new-password"
                       onChange={(e) => set('imap_password', e.target.value)} />
              </Field>
              <Field label="Folder">
                <input className="input" value={form.imap_folder}
                       onChange={(e) => set('imap_folder', e.target.value)} />
              </Field>
              <label className="flex items-center gap-2 cursor-pointer mt-7">
                <input type="checkbox"
                       className="w-4 h-4 rounded border-slate-300 text-brand-600"
                       checked={form.imap_ssl}
                       onChange={(e) => set('imap_ssl', e.target.checked)} />
                <span className="text-sm text-slate-700">Use SSL</span>
              </label>
            </div>
          </div>

          <div className="border-t hairline border-t-[1px] pt-4">
            <p className="section-title mb-1">Sending — SMTP</p>
            <p className="hint mb-3">Used when you send a reply from the app.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SMTP host">
                <input className="input" value={form.smtp_host}
                       onChange={(e) => set('smtp_host', e.target.value)}
                       placeholder="smtp.gmail.com" />
              </Field>
              <Field label="Port">
                <input type="number" className="input" value={form.smtp_port}
                       onChange={(e) => set('smtp_port', Number(e.target.value))} />
              </Field>
              <Field label="Username">
                <input className="input" value={form.smtp_username}
                       autoComplete="off"
                       onChange={(e) => set('smtp_username', e.target.value)} />
              </Field>
              <Field label={editing ? 'Password (blank = unchanged)' : 'Password'}>
                <input type="password" className="input" value={form.smtp_password}
                       autoComplete="new-password"
                       onChange={(e) => set('smtp_password', e.target.value)} />
              </Field>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox"
                       className="w-4 h-4 rounded border-slate-300 text-brand-600"
                       checked={form.smtp_tls}
                       onChange={(e) => set('smtp_tls', e.target.checked)} />
                <span className="text-sm text-slate-700">Use STARTTLS</span>
              </label>
            </div>
          </div>

          <div className="border-t hairline border-t-[1px] pt-4">
            <p className="section-title mb-3">Filing rules</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Default project" required
                hint="Where mail lands when its subject names no project"
              >
                <select className="input" value={form.default_project_id}
                        onChange={(e) => set('default_project_id',
                                              Number(e.target.value) || '')}>
                  <option value="">Select a project…</option>
                  {projects?.items.map((p) => (
                    <option key={p.id} value={p.id}>{p.abbreviated_title}</option>
                  ))}
                </select>
              </Field>
              <Field label="Import mail newer than (days)">
                <input type="number" min={1} className="input"
                       value={form.sync_since_days}
                       onChange={(e) => set('sync_since_days',
                                             Number(e.target.value))} />
              </Field>
            </div>

            <div className="space-y-2 mt-3">
              {([
                ['auto_match_project', 'Match the project from the subject line',
                 'Falls back to the default project when nothing matches'],
                ['index_attachments', 'Index attachments into the vector database',
                 'Makes them searchable and usable as AI references'],
                ['sync_enabled', 'Fetch new mail from this box', ''],
                ['is_active', 'Mailbox is active', ''],
              ] as const).map(([key, label, hint]) => (
                <label key={key} className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox"
                         className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
                         checked={form[key] as boolean}
                         onChange={(e) => set(key, e.target.checked as never)} />
                  <span className="text-sm text-slate-700">
                    {label}
                    {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove mailbox"
        confirmLabel="Remove"
        message={`Stop syncing ${deleteTarget?.email_address}? Mail already imported stays in the project.`}
        busy={remove.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  )
}
