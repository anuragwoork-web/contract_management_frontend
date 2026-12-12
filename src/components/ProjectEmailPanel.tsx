import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock, Inbox,
  Mail, Paperclip, Pencil, Plug, Plus, RefreshCw, Search, Send, Trash2,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { mailAccountApi, projectMailApi } from '@/api/endpoints'
import {
  ConfirmDialog, EmptyState, Field, Modal, PageLoader,
} from '@/components/ui'
import { usePermission } from '@/store/auth'
import { fmtBytes, fmtDate, fmtDateTime } from '@/utils/format'
import type {
  ClientAddress, ConnectionTestResult, MailHistoryItem, Project, SyncStatus,
} from '@/types'

const SYNC_STYLE: Record<SyncStatus, string> = {
  NEVER_RUN: 'bg-slate-100 text-slate-600',
  RUNNING: 'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15',
  OK: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
  FAILED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15',
  DISABLED: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15',
}

/** Ports nobody should have to look up. */
const PRESETS: Record<string, Record<string, string | number | boolean>> = {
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

const EMPTY_BOX = {
  label: '', email_address: '', display_name: '',
  imap_host: '', imap_port: 993, imap_ssl: true, imap_username: '',
  imap_password: '', imap_folder: 'INBOX',
  smtp_host: '', smtp_port: 587, smtp_tls: true, smtp_username: '',
  smtp_password: '',
  restrict_to_known_senders: true, index_attachments: true,
  sync_since_days: 30, is_active: true, sync_enabled: true,
}

function DirectionBadge({ direction }: { direction: 'INBOUND' | 'OUTBOUND' }) {
  const inbound = direction === 'INBOUND'
  return (
    <span className={clsx('badge', inbound
      ? 'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-600/15' : 'bg-violet-100 text-violet-800')}>
      {inbound
        ? <><ArrowDownLeft className="w-3 h-3" />From client</>
        : <><ArrowUpRight className="w-3 h-3" />To client</>}
    </span>
  )
}

export default function ProjectEmailPanel({ project }: { project: Project }) {
  const projectId = project.id
  const queryClient = useQueryClient()
  const { can } = usePermission()
  const canManage = can('mail_account.manage')

  const [boxOpen, setBoxOpen] = useState(false)
  const [box, setBox] = useState({ ...EMPTY_BOX })
  const [editingBox, setEditingBox] = useState<number | null>(null)
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)

  const [addrOpen, setAddrOpen] = useState(false)
  const [addrForm, setAddrForm] = useState({ email: '', label: '' })
  const [editingAddr, setEditingAddr] = useState<ClientAddress | null>(null)
  const [deleteAddr, setDeleteAddr] = useState<ClientAddress | null>(null)

  const [direction, setDirection] = useState<'' | 'INBOUND' | 'OUTBOUND'>('')
  const [search, setSearch] = useState('')
  const [openMessage, setOpenMessage] = useState<MailHistoryItem | null>(null)

  const { data: config, isLoading } = useQuery({
    queryKey: ['project-mail-config', projectId],
    queryFn: () => projectMailApi.config(projectId),
  })
  const { data: history, isFetching: historyFetching } = useQuery({
    queryKey: ['project-mail-history', projectId, direction],
    queryFn: () => projectMailApi.history(projectId, {
      ...(direction ? { direction } : {}),
    }),
  })
  const { data: scheduler } = useQuery({
    queryKey: ['mail-scheduler'],
    queryFn: () => projectMailApi.scheduler(),
    refetchInterval: 60_000,
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['project-mail-config', projectId] })
    queryClient.invalidateQueries({ queryKey: ['project-mail-history', projectId] })
  }

  const saveBox = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = { ...box }
      // A blank password on edit means "leave the stored one alone".
      if (editingBox) {
        if (!box.imap_password) delete payload.imap_password
        if (!box.smtp_password) delete payload.smtp_password
        delete payload.email_address
      } else {
        payload.contractor_id = project.contractor_id
        payload.project_id = projectId
        payload.default_project_id = projectId
      }
      return editingBox
        ? mailAccountApi.update(editingBox, payload)
        : mailAccountApi.create(payload)
    },
    onSuccess: () => {
      toast.success(editingBox ? 'Mailbox updated' : 'Mailbox configured')
      setBoxOpen(false)
      invalidate()
    },
    onError: () => toast.error('Could not save the mailbox'),
  })

  const testBox = useMutation({
    mutationFn: (id: number) => mailAccountApi.test(id),
    onSuccess: (r) => setTestResult(r),
    onError: () => toast.error('Could not reach the mailbox'),
  })

  const syncNow = useMutation({
    mutationFn: () => projectMailApi.sync(projectId, true),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success(`Checked — ${r.imported ?? 0} new, ${r.skipped ?? 0} skipped`)
      } else {
        toast.error(r.error || 'The mailbox could not be reached')
      }
      invalidate()
    },
    onError: () => toast.error('Could not check the mailbox'),
  })

  const saveAddr = useMutation({
    mutationFn: () => editingAddr
      ? projectMailApi.updateAddress(projectId, editingAddr.id, {
        email: addrForm.email.trim().toLowerCase(),
        label: addrForm.label || null,
      })
      : projectMailApi.addAddress(projectId, {
        email: addrForm.email.trim().toLowerCase(),
        label: addrForm.label || null,
      }),
    onSuccess: () => {
      toast.success(editingAddr ? 'Address updated' : 'Client address added')
      setAddrOpen(false)
      invalidate()
    },
    onError: (e: { response?: { status?: number; data?: { detail?: string } } }) =>
      toast.error(e.response?.status === 409
        ? 'That address is already on this project'
        : typeof e.response?.data?.detail === 'string'
          ? e.response.data.detail
          : 'That does not look like an address or @domain'),
  })

  const toggleAddr = useMutation({
    mutationFn: (a: ClientAddress) =>
      projectMailApi.updateAddress(projectId, a.id, { is_active: !a.is_active }),
    onSuccess: () => invalidate(),
    onError: () => toast.error('Could not update the address'),
  })

  const removeAddr = useMutation({
    mutationFn: (id: number) => projectMailApi.removeAddress(projectId, id),
    onSuccess: () => { toast.success('Address removed'); setDeleteAddr(null); invalidate() },
    onError: () => toast.error('Could not remove the address'),
  })

  const filtered = useMemo(() => {
    if (!history) return []
    const q = search.trim().toLowerCase()
    if (!q) return history
    return history.filter((m) => [
      m.subject, m.body, m.from_email, m.to_email, m.sender, m.recipient,
    ].filter(Boolean).join(' ').toLowerCase().includes(q))
  }, [history, search])

  if (isLoading) return <PageLoader label="Loading email settings" />

  const account = config?.mail_account ?? null
  const addresses = config?.client_addresses ?? []

  return (
    <div className="space-y-5">
      {/* ---------------------------------------------------------- mailbox */}
      <div className="card">
        <div className="px-5 py-4 border-b hairline border-b-[1px] flex flex-wrap
                        items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink flex items-center gap-2">
              <Mail className="w-4 h-4 text-brand-600" />
              Project mailbox
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              The address this project corresponds with its client from.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {account && can('mail.sync') && (
              <button className="btn-secondary btn-sm"
                      disabled={syncNow.isPending}
                      onClick={() => syncNow.mutate()}>
                <RefreshCw className={clsx('w-4 h-4',
                  syncNow.isPending && 'animate-spin')} />
                Check now
              </button>
            )}
            {account && canManage && (
              <button className="btn-secondary btn-sm"
                      disabled={testBox.isPending}
                      onClick={() => { setTestResult(null); testBox.mutate(account.id) }}>
                <Plug className="w-4 h-4" />Test
              </button>
            )}
            {canManage && (
              <button
                className={account ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                onClick={() => {
                  setTestResult(null)
                  if (account && config?.is_dedicated) {
                    setEditingBox(account.id)
                    setBox({
                      ...EMPTY_BOX,
                      label: account.label ?? '',
                      email_address: account.email_address,
                      display_name: account.display_name ?? '',
                      imap_host: account.imap_host ?? '',
                      imap_port: account.imap_port,
                      imap_ssl: account.imap_ssl,
                      imap_username: account.imap_username ?? '',
                      imap_folder: account.imap_folder,
                      smtp_host: account.smtp_host ?? '',
                      smtp_port: account.smtp_port,
                      smtp_tls: account.smtp_tls,
                      smtp_username: account.smtp_username ?? '',
                      imap_password: '', smtp_password: '',
                      restrict_to_known_senders: account.restrict_to_known_senders,
                      index_attachments: account.index_attachments,
                      sync_since_days: account.sync_since_days,
                      is_active: account.is_active,
                      sync_enabled: account.sync_enabled,
                    })
                  } else {
                    setEditingBox(null)
                    setBox({ ...EMPTY_BOX })
                  }
                  setBoxOpen(true)
                }}
              >
                {account && config?.is_dedicated
                  ? <><Pencil className="w-4 h-4" />Edit</>
                  : <><Plus className="w-4 h-4" />Configure</>}
              </button>
            )}
          </div>
        </div>

        <div className="p-5">
          {!account ? (
            <EmptyState
              icon={<Mail className="w-6 h-6" />}
              title="No mailbox configured"
              description="Configure the email account this project uses to
                           correspond with its client. Incoming mail is filed
                           against this project and its attachments are saved
                           and indexed automatically."
            />
          ) : (
            <>
              {!config?.is_dedicated && (
                <p className="text-xs text-amber-800 bg-amber-50 border
                              border-amber-200 rounded-lg px-3 py-2 mb-4
                              flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  This is the contractor's shared mailbox, not one of this
                  project's own. Mail only reaches this project when the subject
                  happens to match it. Configure a mailbox here to have every
                  message filed against this contract.
                </p>
              )}
              <div className="grid gap-x-8 gap-y-1 md:grid-cols-2 text-sm">
                <div className="flex justify-between py-1.5 border-b hairline border-b-[1px]">
                  <span className="text-ink-muted">Address</span>
                  <span className="font-medium">{account.email_address}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b hairline border-b-[1px]">
                  <span className="text-ink-muted">Status</span>
                  <span className={clsx('badge', SYNC_STYLE[account.sync_status])}>
                    {account.sync_status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b hairline border-b-[1px]">
                  <span className="text-ink-muted">Reading (IMAP)</span>
                  <span>{account.imap_configured
                    ? `${account.imap_host}:${account.imap_port}`
                    : <span className="text-amber-700">not configured</span>}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b hairline border-b-[1px]">
                  <span className="text-ink-muted">Sending (SMTP)</span>
                  <span>{account.smtp_configured
                    ? `${account.smtp_host}:${account.smtp_port}`
                    : <span className="text-amber-700">not configured</span>}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b hairline border-b-[1px]">
                  <span className="text-ink-muted">Last checked</span>
                  <span>{fmtDateTime(account.last_synced_at)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b hairline border-b-[1px]">
                  <span className="text-ink-muted">Imported so far</span>
                  <span>{account.total_imported}</span>
                </div>
              </div>

              {/* A mailbox nobody has filled in yet is not a failure — the
                  server skips it on purpose and says what is missing, so it
                  reads as guidance rather than as something that broke. */}
              {account.last_error && (
                account.sync_status === 'DISABLED' ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border
                                border-amber-200 rounded-lg px-3 py-2 mt-3">
                    Not syncing: {account.last_error}
                  </p>
                ) : (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200
                                rounded-lg px-3 py-2 mt-3">
                    Last error: {account.last_error}
                  </p>
                )
              )}
              {testResult && (
                <div className="text-xs mt-3 space-y-1">
                  {(['imap', 'smtp'] as const).map((k) => testResult[k] && (
                    <p key={k} className={clsx('flex items-center gap-1.5',
                      testResult[k]!.ok ? 'text-emerald-700' : 'text-rose-700')}>
                      {testResult[k]!.ok
                        ? <CheckCircle2 className="w-3.5 h-3.5" />
                        : <AlertTriangle className="w-3.5 h-3.5" />}
                      <b className="uppercase">{k}</b> {testResult[k]!.message}
                    </p>
                  ))}
                </div>
              )}

              {scheduler && (
                <p className="text-xs text-ink-muted mt-4 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {scheduler.enabled
                    ? `Mailboxes are checked automatically every
                       ${scheduler.interval_minutes} minute${
                      scheduler.interval_minutes === 1 ? '' : 's'}.`
                    : 'Automatic checking is switched off on this server; mail '
                      + 'is fetched by a scheduled job or by Check now.'}
                  {scheduler.last_run_at && ` Last sweep ${fmtDateTime(scheduler.last_run_at)}.`}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* -------------------------------------------------- client addresses */}
      <div className="card">
        <div className="px-5 py-4 border-b hairline border-b-[1px] flex flex-wrap
                        items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink flex items-center gap-2">
              <Inbox className="w-4 h-4 text-brand-600" />
              Client email addresses
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Mail from these addresses is filed against this project. Anything
              else is left in the mailbox.
            </p>
          </div>
          {canManage && (
            <button className="btn-secondary btn-sm" onClick={() => {
              setEditingAddr(null)
              setAddrForm({ email: '', label: '' })
              setAddrOpen(true)
            }}>
              <Plus className="w-4 h-4" />Add address
            </button>
          )}
        </div>

        {addresses.length === 0 ? (
          <div className="p-5">
            <p className="text-sm text-slate-600">
              No addresses configured, so <b>every sender</b> is accepted for
              this project. Add the client's addresses to keep unrelated mail
              out of the contract record.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Address</th>
                  <th className="th w-56">Label</th>
                  <th className="th w-28">Matches</th>
                  <th className="th w-24">State</th>
                  {canManage && <th className="th w-28 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {addresses.map((a) => (
                  <tr key={a.id} className={clsx('row-hover',
                    !a.is_active && 'opacity-50')}>
                    <td className="td font-medium">{a.email}</td>
                    <td className="td text-ink-muted">{a.label || '—'}</td>
                    <td className="td text-xs text-ink-muted">
                      {a.email.startsWith('@')
                        ? 'anyone at this domain' : 'this address'}
                    </td>
                    <td className="td">
                      <span className={clsx('badge', a.is_active
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
                        : 'bg-slate-100 text-slate-600')}>
                        {a.is_active ? 'Active' : 'Off'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="td text-right whitespace-nowrap">
                        <button className="btn-ghost btn-sm"
                                title={a.is_active ? 'Stop accepting' : 'Accept again'}
                                onClick={() => toggleAddr.mutate(a)}>
                          {a.is_active
                            ? <Clock className="w-4 h-4" />
                            : <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                        </button>
                        <button className="btn-ghost btn-sm" title="Edit"
                                onClick={() => {
                                  setEditingAddr(a)
                                  setAddrForm({ email: a.email, label: a.label ?? '' })
                                  setAddrOpen(true)
                                }}>
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button className="btn-ghost btn-sm text-rose-600"
                                title="Remove"
                                onClick={() => setDeleteAddr(a)}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------------------------------------------------------- history */}
      <div className="card">
        <div className="px-5 py-4 border-b hairline border-b-[1px] flex flex-wrap
                        items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink flex items-center gap-2">
              <Send className="w-4 h-4 text-brand-600" />
              Email history
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              {config?.incoming_count ?? 0} received · {config?.outgoing_count ?? 0} sent
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2
                                 text-ink-subtle" />
              <input className="input pl-9 w-56" placeholder="Search…"
                     value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input w-auto" value={direction}
                    onChange={(e) => setDirection(e.target.value as typeof direction)}>
              <option value="">Both directions</option>
              <option value="INBOUND">From client</option>
              <option value="OUTBOUND">To client</option>
            </select>
          </div>
        </div>

        <div className={clsx('table-wrap', historyFetching && 'opacity-60')}>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Mail className="w-6 h-6" />}
              title="No email yet"
              description="Once the mailbox is configured and the client writes
                           in, messages appear here with their attachments."
            />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th w-32">Direction</th>
                  <th className="th">Subject</th>
                  <th className="th w-56">Correspondent</th>
                  <th className="th w-32">Date</th>
                  <th className="th w-28">Attachments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr key={m.id} className="row-hover cursor-pointer"
                      onClick={() => setOpenMessage(m)}>
                    <td className="td"><DirectionBadge direction={m.direction} /></td>
                    <td className="td">
                      <span className="block max-w-[420px] truncate font-medium"
                            title={m.subject}>{m.subject}</span>
                      <span className="text-2xs text-ink-subtle block max-w-[420px]
                                       truncate">
                        {m.body.slice(0, 120)}
                      </span>
                    </td>
                    <td className="td text-xs text-slate-600">
                      <span className="block truncate max-w-[220px]">
                        {m.direction === 'INBOUND'
                          ? (m.from_email || m.sender || '—')
                          : (m.to_email || m.recipient || '—')}
                      </span>
                    </td>
                    <td className="td text-xs text-ink-muted">
                      {fmtDate(m.received_at || m.sent_at)}
                    </td>
                    <td className="td">
                      {m.attachment_count > 0 ? (
                        <span className="badge bg-slate-100 text-slate-700">
                          <Paperclip className="w-3 h-3" />{m.attachment_count}
                        </span>
                      ) : <span className="text-ink-subtle text-xs">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ----------------------------------------------------------- modals */}
      <Modal
        open={boxOpen} onClose={() => setBoxOpen(false)} size="lg"
        title={editingBox ? 'Edit project mailbox' : 'Configure project mailbox'}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setBoxOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={saveBox.isPending}
                    onClick={() => saveBox.mutate()}>
              Save mailbox
            </button>
          </>
        }
      >
        <p className="text-xs text-ink-muted mb-4">
          This mailbox belongs to <b>{project.abbreviated_title}</b>. Everything
          it receives from the configured client addresses is filed against this
          project, and replies are sent from it.
        </p>

        <div className="flex items-center gap-2 mb-4">
          <span className="text-xs text-ink-muted">Quick setup:</span>
          {Object.keys(PRESETS).map((key) => (
            <button key={key} type="button" className="btn-secondary btn-sm"
                    onClick={() => setBox((f) => ({ ...f, ...PRESETS[key] }))}>
              {key === 'gmail' ? 'Gmail'
                : key === 'outlook' ? 'Microsoft 365' : 'Zoho'}
            </button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Mailbox name" hint="How it appears in listings">
            <input className="input" value={box.label}
                   onChange={(e) => setBox({ ...box, label: e.target.value })} />
          </Field>
          <Field label="Email address" required>
            <input type="email" className="input" value={box.email_address}
                   disabled={!!editingBox}
                   onChange={(e) => setBox({ ...box, email_address: e.target.value })} />
          </Field>

          <div className="md:col-span-2 pt-2">
            <p className="section-title">Reading (IMAP)</p>
          </div>
          <Field label="IMAP host">
            <input className="input" value={box.imap_host}
                   onChange={(e) => setBox({ ...box, imap_host: e.target.value })} />
          </Field>
          <Field label="Port">
            <input type="number" className="input" value={box.imap_port}
                   onChange={(e) => setBox({ ...box, imap_port: Number(e.target.value) })} />
          </Field>
          <Field label="Username">
            <input className="input" value={box.imap_username}
                   onChange={(e) => setBox({ ...box, imap_username: e.target.value })} />
          </Field>
          <Field label={editingBox ? 'Password (blank = unchanged)' : 'Password'}
                 hint="Gmail and Microsoft 365 need an app password">
            <input type="password" className="input" value={box.imap_password}
                   onChange={(e) => setBox({ ...box, imap_password: e.target.value })} />
          </Field>
          <Field label="Folder">
            <input className="input" value={box.imap_folder}
                   onChange={(e) => setBox({ ...box, imap_folder: e.target.value })} />
          </Field>
          <Field label="Only import mail newer than" hint="days">
            <input type="number" className="input" value={box.sync_since_days}
                   onChange={(e) => setBox({ ...box, sync_since_days: Number(e.target.value) })} />
          </Field>

          <div className="md:col-span-2 pt-2">
            <p className="section-title">Sending (SMTP)</p>
          </div>
          <Field label="SMTP host">
            <input className="input" value={box.smtp_host}
                   onChange={(e) => setBox({ ...box, smtp_host: e.target.value })} />
          </Field>
          <Field label="Port">
            <input type="number" className="input" value={box.smtp_port}
                   onChange={(e) => setBox({ ...box, smtp_port: Number(e.target.value) })} />
          </Field>
          <Field label="Username">
            <input className="input" value={box.smtp_username}
                   onChange={(e) => setBox({ ...box, smtp_username: e.target.value })} />
          </Field>
          <Field label={editingBox ? 'Password (blank = unchanged)' : 'Password'}>
            <input type="password" className="input" value={box.smtp_password}
                   onChange={(e) => setBox({ ...box, smtp_password: e.target.value })} />
          </Field>

          <div className="md:col-span-2 space-y-2 pt-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={box.restrict_to_known_senders}
                     onChange={(e) => setBox({
                       ...box, restrict_to_known_senders: e.target.checked })} />
              Only import mail from this project's client addresses
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={box.index_attachments}
                     onChange={(e) => setBox({
                       ...box, index_attachments: e.target.checked })} />
              Save attachments to the vector database for search and AI
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={box.sync_enabled}
                     onChange={(e) => setBox({ ...box, sync_enabled: e.target.checked })} />
              Check this mailbox on the schedule
            </label>
          </div>
        </div>
      </Modal>

      <Modal
        open={addrOpen} onClose={() => setAddrOpen(false)}
        title={editingAddr ? 'Edit client address' : 'Add client address'}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setAddrOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary"
                    disabled={!addrForm.email.trim() || saveAddr.isPending}
                    onClick={() => saveAddr.mutate()}>
              Save
            </button>
          </>
        }
      >
        <Field
          label="Email address or domain" required
          hint="A full address such as cpm@railway.gov.in, or @railway.gov.in to
                accept anyone writing from that domain."
        >
          <input className="input" placeholder="cpm@railway.gov.in"
                 value={addrForm.email}
                 onChange={(e) => setAddrForm({ ...addrForm, email: e.target.value })} />
        </Field>
        <Field label="Label" className="mt-3"
               hint="Optional — who this is, for the people reading the list">
          <input className="input" placeholder="CPM, Bhusaval Division"
                 value={addrForm.label}
                 onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} />
        </Field>
      </Modal>

      <Modal
        open={openMessage !== null} onClose={() => setOpenMessage(null)} size="lg"
        title={openMessage?.subject ?? ''}
      >
        {openMessage && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <DirectionBadge direction={openMessage.direction} />
              <span className="text-xs text-ink-muted">
                {fmtDateTime(openMessage.received_at) !== '—'
                  ? fmtDateTime(openMessage.received_at)
                  : fmtDate(openMessage.sent_at)}
              </span>
              {openMessage.delivered_via_smtp && (
                <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                  <CheckCircle2 className="w-3 h-3" />Sent by email
                </span>
              )}
            </div>
            <div className="text-sm space-y-1">
              <p><span className="text-ink-muted">From </span>
                {openMessage.from_email || openMessage.sender || '—'}</p>
              <p><span className="text-ink-muted">To </span>
                {openMessage.to_email || openMessage.recipient || '—'}</p>
              {openMessage.cc && (
                <p><span className="text-ink-muted">Cc </span>{openMessage.cc}</p>
              )}
            </div>
            <div className="text-sm whitespace-pre-wrap bg-slate-50 rounded-lg
                            p-4 hairline border max-h-80 overflow-y-auto
                            overscroll-contain">
              {openMessage.body}
            </div>
            {openMessage.attachments.length > 0 && (
              <div>
                <p className="section-title mb-2">
                  Attachments ({openMessage.attachments.length})
                </p>
                <ul className="space-y-1.5">
                  {openMessage.attachments.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 text-sm">
                      <Paperclip className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                      <span className="font-medium truncate">{a.filename}</span>
                      {a.file_size ? (
                        <span className="text-xs text-ink-subtle">
                          {fmtBytes(a.file_size)}
                        </span>
                      ) : null}
                      {a.vector_status === 'INDEXED' && (
                        <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                          in vector DB
                        </span>
                      )}
                      {a.folder_path && (
                        <span className="text-2xs text-ink-subtle truncate"
                              title={a.folder_path}>
                          {a.folder_path}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteAddr !== null}
        title="Remove client address"
        message={`Stop accepting mail from ${deleteAddr?.email}? Messages
                  already filed against this project are kept.`}
        confirmLabel="Remove"
        onCancel={() => setDeleteAddr(null)}
        onConfirm={() => deleteAddr && removeAddr.mutate(deleteAddr.id)}
      />
    </div>
  )
}
