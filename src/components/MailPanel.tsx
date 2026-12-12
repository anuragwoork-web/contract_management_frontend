import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bot, Download, Eye, FileUp, Inbox, Mailbox, MailOpen, Paperclip, PenLine,
  Plus, Send,
  Sparkles, Trash2, Wand2,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import {
  documentApi, downloadLetterDocx, mailAccountApi, mailApi, mailUnread,
} from '@/api/endpoints'
import {
  ConfirmDialog, EmptyState, Field, Modal, Spinner, VectorBadge,
} from '@/components/ui'
import ComposeDialog from '@/components/ComposeDialog'
import ImportMailDialog from '@/components/ImportMailDialog'
import { usePermission } from '@/store/auth'
import { MEDIUM_OPTIONS, fmtBytes, fmtDate, fmtDateTime } from '@/utils/format'
import type { MailAttachment, MailBox, MailMessage, Project } from '@/types'

/**
 * What the browser can draw for us. Anything else — a Word file, a zip — is
 * offered as a download instead, rather than an empty frame.
 */
const canPreview = (mime?: string | null) =>
  Boolean(mime && (mime.startsWith('image/') || mime === 'application/pdf'
                   || mime.startsWith('text/')))

type Box = 'inbox' | 'client_draft' | 'draft' | 'outbox'

/** The server names the boxes; the tabs are just a shorter spelling. */
const BOX_KEY: Record<Box, MailBox> = {
  inbox: 'INBOX',
  client_draft: 'CLIENT_DRAFT_OUTBOX',
  draft: 'DRAFT_OUTBOX',
  outbox: 'OUTBOX',
}

const BOX_TAB: Record<Box, string> = {
  inbox: 'Inbox',
  client_draft: 'Draft Outbox',
  draft: 'Draft',
  outbox: 'Outbox',
}

const BOX_LABEL: Record<Box, string> = {
  inbox: 'Inbox — letters from the Authority',
  client_draft: 'Draft Outbox — draft letters for client',
  draft: 'Draft — our own drafts',
  outbox: 'Outbox — signed letters sent to the Authority',
}

/**
 * Where a letter can be *uploaded*. A draft of our own is written here with
 * Compose, so there is nothing to import into the Draft box; the server
 * refuses it too.
 */
const UPLOADABLE: Record<Box, boolean> = {
  inbox: true, client_draft: true, draft: false, outbox: true,
}

export default function MailPanel({
  projectId, project,
}: { projectId: number; project: Project }) {
  const queryClient = useQueryClient()
  const { can, isAdminSide } = usePermission()

  const [box, setBox] = useState<Box>('inbox')

  // The Draft box is ours, not the agency's: the server never returns it
  // to a contractor, so the tab would be permanently empty for them.
  const visibleBoxes = useMemo(
    () => (Object.keys(BOX_KEY) as Box[])
      .filter((k) => k !== 'draft' || isAdminSide),
    [isAdminSide])

  const { data: unread } = useQuery({
    queryKey: ['mail-unread', projectId],
    queryFn: () => mailUnread.counts(projectId),
  })
  const [selected, setSelected] = useState<MailMessage | null>(null)

  const markRead = useMutation({
    mutationFn: ({ id, read }: { id: number; read: boolean }) =>
      mailUnread.markRead(id, read),
    onSuccess: (updated) => {
      // The open letter is held in state, so it keeps the flag it had when it
      // was picked from the list. Without this the "Unread" control never
      // appears on the letter you just opened.
      setSelected((cur) => (cur && cur.id === updated.id ? updated : cur))
      queryClient.invalidateQueries({ queryKey: ['mail-unread'] })
      queryClient.invalidateQueries({ queryKey: ['mail-messages', projectId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const markAllRead = useMutation({
    mutationFn: () => mailUnread.markAllRead(projectId, BOX_KEY[box]),
    onSuccess: (r) => {
      toast.success(r.detail)
      queryClient.invalidateQueries({ queryKey: ['mail-unread'] })
      queryClient.invalidateQueries({ queryKey: ['mail-messages', projectId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  /** Opening a letter is what marks it read — nobody clicks a tick as well. */
  function open(message: MailMessage) {
    setSelected(message)
    if (!message.is_read) markRead.mutate({ id: message.id, read: true })
  }
  const [logOpen, setLogOpen] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [refineOpen, setRefineOpen] = useState(false)
  const [sendTarget, setSendTarget] = useState<MailMessage | null>(null)
  // The attachment currently being looked at, with the blob URL it is drawn
  // from. Revoked when the viewer closes, so nothing is held after reading.
  const [preview, setPreview] =
    useState<{ att: MailAttachment; url: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MailMessage | null>(null)

  const { data: aiStatus } = useQuery({
    queryKey: ['ai-status'], queryFn: mailApi.aiStatus,
  })
  const { data: mailboxes } = useQuery({
    queryKey: ['mail-accounts'], queryFn: () => mailAccountApi.list(),
    enabled: can('mail_account.view'),
  })
  const hasSmtp = Boolean(mailboxes?.items.some((a) => a.smtp_configured
                                                      && a.is_active))

  const { data, isLoading } = useQuery({
    queryKey: ['mail', projectId, box],
    queryFn: () => mailApi.messages({
      project_id: projectId, box: BOX_KEY[box], page_size: 100 }),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['mail', projectId] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const send = useMutation({
    mutationFn: (payload: { id: number; body: Record<string, unknown> }) =>
      mailApi.send(payload.id, payload.body),
    onSuccess() {
      invalidate()
      toast.success('Marked as sent and filed in the outbox')
      setSendTarget(null)
      setSelected(null)
    },
  })

  async function downloadLetter(messageId: number) {
    try {
      const { url, filename } = await downloadLetterDocx(messageId)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      toast.error('Could not build the Word file')
    }
  }

  const sendEmail = useMutation({
    mutationFn: (id: number) => mailApi.sendEmail(id),
    onSuccess(sent) {
      invalidate()
      toast.success(`Sent to ${sent.recipient}`)
      setBox('outbox')
      setSelected(sent)
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => mailApi.remove(id),
    onSuccess() {
      invalidate()
      toast.success('Message deleted')
      setDeleteTarget(null)
      setSelected(null)
    },
  })

  return (
    <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
      {/* Box switcher + list */}
      <div className="space-y-3">
        <div className="card p-2 space-y-1">
          {visibleBoxes.map((key) => {
            const pending = unread?.boxes?.[BOX_KEY[key]] ?? 0
            return (
              <button
                key={key}
                onClick={() => { setBox(key); setSelected(null) }}
                className={clsx(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm',
                  box === key
                    ? 'bg-brand-100 text-brand-900 font-medium'
                    : 'text-slate-600 hover:bg-slate-100',
                )}
              >
                {key === 'inbox' && <Inbox className="w-4 h-4" />}
                {key === 'client_draft' && <FileUp className="w-4 h-4" />}
                {key === 'draft' && <PenLine className="w-4 h-4" />}
                {key === 'outbox' && <Send className="w-4 h-4" />}
                <span className="flex-1 text-left">{BOX_TAB[key]}</span>
                {pending > 0 && (
                  <span className="badge bg-brand-600 text-white tabular-nums"
                        title={`${pending} unread`}>
                    {pending}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="space-y-2">
          {can('mail.create') && (
            <button className="btn-primary btn-sm w-full"
                    onClick={() => setComposeOpen(true)}>
              <Sparkles className="w-3.5 h-3.5" /> Compose / Reply
            </button>
          )}
          <div className="flex gap-2">
            {/* Nothing is uploaded into the Draft box: a draft of ours is
                written here with Compose. */}
            {can('mail.import') && UPLOADABLE[box] && (
              <button className="btn-secondary btn-sm flex-1"
                      onClick={() => setImportOpen(true)}
                      title="Upload .eml files or attachments">
                <FileUp className="w-3.5 h-3.5" /> Import
              </button>
            )}
            {can('mail.create') && (
              <button className="btn-secondary btn-sm flex-1"
                      onClick={() => setLogOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> Log letter
              </button>
            )}
          </div>
          {!aiStatus?.available && (
            <p className="text-2xs text-ink-subtle px-1">
              AI drafting is off until OPENAI_API_KEY is configured. Writing by
              hand and importing still work.
            </p>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="px-4 py-2.5 border-b hairline border-b-[1px] bg-slate-50
                          flex items-center gap-2">
            <p className="text-xs text-ink-muted flex-1">{BOX_LABEL[box]}</p>
            {(unread?.boxes?.[BOX_KEY[box]] ?? 0) > 0 && (
              <button className="text-xs text-brand-700 hover:underline shrink-0"
                      disabled={markAllRead.isPending}
                      onClick={() => markAllRead.mutate()}>
                Mark all read
              </button>
            )}
          </div>
          {isLoading ? (
            <p className="p-4 text-sm text-ink-subtle">Loading…</p>
          ) : !data || data.items.length === 0 ? (
            <p className="p-6 text-sm text-ink-subtle text-center">
              Nothing here yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto
                            overscroll-contain">
              {data.items.map((m) => (
                <button
                  key={m.id}
                  onClick={() => open(m)}
                  className={clsx(
                    'w-full text-left px-4 py-3 hover:bg-slate-50',
                    selected?.id === m.id && 'bg-brand-50',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={clsx('text-sm line-clamp-2',
                      // Unread reads as unread: heavier, and a dot in the
                      // margin, the way every mail client does it.
                      m.is_read ? 'text-slate-700' : 'font-semibold text-ink')}>
                      {!m.is_read && (
                        <span className="inline-block w-1.5 h-1.5 rounded-full
                                         bg-brand-600 mr-1.5 align-middle" />
                      )}
                      {m.subject}
                    </p>
                    {m.is_ai_generated && (
                      <Bot className="w-3.5 h-3.5 text-brand-500 shrink-0 mt-0.5" />
                    )}
                  </div>
                  <p className="text-xs text-ink-muted mt-1 line-clamp-1">
                    {m.direction === 'INBOUND'
                      ? `From ${m.sender ?? 'Authority'}`
                      : `To ${m.recipient ?? 'Authority'}`}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="text-2xs text-ink-subtle">
                      {fmtDate(m.letter_date ?? m.created_at)}
                    </span>
                    {m.letter_ref_no && (
                      <span className="text-2xs text-ink-subtle truncate">
                        · {m.letter_ref_no}
                      </span>
                    )}
                    {m.revision > 1 && (
                      <span className="badge bg-brand-100 text-brand-700 !text-[10px]">
                        rev {m.revision}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Reader */}
      <div className="card overflow-hidden">
        {!selected ? (
          <EmptyState
            icon={<Inbox className="w-6 h-6" />}
            title="Select a letter"
            description="Pick a message from the list to read it, refine it with AI, or mark it sent."
          />
        ) : (
          <>
            <div className="px-5 py-4 border-b hairline border-b-[1px]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-ink">{selected.subject}</h3>
                  <p className="text-xs text-ink-muted mt-1">
                    {selected.direction === 'INBOUND' ? 'From' : 'To'}:{' '}
                    {selected.direction === 'INBOUND'
                      ? selected.sender ?? '—'
                      : selected.recipient ?? '—'}
                    {' · '}{fmtDateTime(selected.created_at)}
                    {selected.letter_ref_no && ` · Ref ${selected.letter_ref_no}`}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {selected.is_ai_generated ? (
                      <span className="badge bg-brand-100 text-brand-700">
                        <Bot className="w-3 h-3" />
                        {selected.compose_mode === 'HYBRID' ? 'Hybrid'
                          : selected.compose_mode === 'BULLETS' ? 'From bullets'
                          : 'AI drafted'}
                        {selected.tone && ` · ${selected.tone.replace('_', ' ').toLowerCase()}`}
                        {` · rev ${selected.revision}`}
                      </span>
                    ) : selected.direction === 'OUTBOUND' ? (
                      <span className="badge bg-slate-100 text-slate-600">
                        <PenLine className="w-3 h-3" /> Written by hand
                      </span>
                    ) : null}
                    {selected.delivered_via_smtp && (
                      <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                        <Mailbox className="w-3 h-3" /> Delivered by email
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {selected.is_read && (
                    <button
                      className="btn-secondary btn-sm"
                      title="Put this letter back to unread"
                      onClick={() => markRead.mutate({ id: selected.id, read: false })}
                    >
                      <MailOpen className="w-3.5 h-3.5" /> Unread
                    </button>
                  )}
                  {/* Any letter, in any box, can leave as a Word file. */}
                  <button
                    className="btn-secondary btn-sm"
                    title="Download this letter as a Word document"
                    onClick={() => downloadLetter(selected.id)}
                  >
                    <Download className="w-3.5 h-3.5" /> Word
                  </button>
                  {selected.status === 'DRAFT' && can('mail.ai_refine')
                    && aiStatus?.available && (
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => setRefineOpen(true)}
                    >
                      <Wand2 className="w-3.5 h-3.5" /> Refine
                    </button>
                  )}
                  {selected.status === 'DRAFT' && can('mail.send_email') && (
                    <button
                      className="btn-primary btn-sm"
                      disabled={!hasSmtp || sendEmail.isPending}
                      title={hasSmtp
                        ? 'Send this reply from your configured mailbox'
                        : 'Configure a mailbox with SMTP to send from the app'}
                      onClick={() => sendEmail.mutate(selected.id)}
                    >
                      {sendEmail.isPending
                        ? <Spinner className="w-3.5 h-3.5" />
                        : <Mailbox className="w-3.5 h-3.5" />}
                      Send email
                    </button>
                  )}
                  {selected.status === 'DRAFT' && can('mail.send') && (
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => setSendTarget(selected)}
                    >
                      <Send className="w-3.5 h-3.5" /> Mark sent
                    </button>
                  )}
                  {can('mail.delete') && (
                    <button
                      className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                      onClick={() => setDeleteTarget(selected)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-5">
              <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700
                              leading-relaxed">
                {selected.body}
              </pre>
            </div>

            {selected.attachments.length > 0 && (
              <div className="px-5 pb-5">
                <p className="section-title mb-2 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" />
                  {selected.attachments.length} attachment
                  {selected.attachments.length === 1 ? '' : 's'}
                </p>
                <div className="space-y-2">
                  {selected.attachments.map((a) => (
                    <div key={a.id}
                         className="flex items-center gap-3 rounded-lg border
                                    border-slate-200 p-3">
                      <Paperclip className="w-4 h-4 text-ink-subtle shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {a.file_name}
                        </p>
                        <p className="text-xs text-ink-subtle">{fmtBytes(a.size)}</p>
                      </div>
                      <VectorBadge status={a.vector_status} />
                      <button
                        className="btn-ghost btn-sm shrink-0"
                        title="Preview"
                        onClick={async () => {
                          try {
                            const url = canPreview(a.mime_type)
                              ? await documentApi.openBlob(a.id)
                              : ''
                            setPreview({ att: a, url })
                          } catch {
                            /* the interceptor already reported it */
                          }
                        }}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        className="btn-ghost btn-sm shrink-0"
                        title="Download"
                        onClick={async () => {
                          const url = await documentApi.openBlob(a.id, true)
                          const link = document.createElement('a')
                          link.href = url
                          link.download = a.file_name
                          link.click()
                          setTimeout(() => URL.revokeObjectURL(url), 20000)
                        }}
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.delivery_error && (
              <div className="mx-5 mb-5 rounded-xl bg-rose-50 border border-rose-200 p-3">
                <p className="text-xs text-rose-700">
                  Last send attempt failed: {selected.delivery_error}
                </p>
              </div>
            )}

            {selected.references.length > 0 && (
              <div className="px-5 pb-5">
                <p className="section-title mb-2">
                  References used from the project documents
                </p>
                <div className="space-y-2">
                  {selected.references.map((r) => (
                    <div
                      key={`${r.ref}-${r.document_id}`}
                      className="rounded-lg hairline border bg-slate-50 p-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="badge bg-brand-100 text-brand-700">
                          [{r.ref}]
                        </span>
                        <span className="text-sm font-medium text-slate-700 truncate">
                          {r.file_name ?? r.title}
                        </span>
                        {r.sub_type && (
                          <span className="badge bg-slate-200 text-slate-600">
                            {r.sub_type}
                          </span>
                        )}
                      </div>
                      {r.excerpt && (
                        <p className="text-xs text-ink-muted mt-1.5 line-clamp-3">
                          {r.excerpt}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <LogLetterDialog
        open={logOpen} onClose={() => setLogOpen(false)}
        projectId={projectId} onSaved={invalidate}
      />

      <ComposeDialog
        open={composeOpen} onClose={() => setComposeOpen(false)}
        projectId={projectId} project={project}
        replyTo={box === 'inbox' ? selected : null}
        onSaved={(msg) => { invalidate(); setBox('draft'); setSelected(msg) }}
      />

      <ImportMailDialog
        open={importOpen} onClose={() => setImportOpen(false)}
        projectId={projectId}
        defaultBox={BOX_KEY[box]}
        onImported={(imported) => {
          invalidate()
          // Land the user in the box the letter actually went to, rather than
          // the Inbox — otherwise a filed outgoing letter looks like it
          // vanished.
          setBox(imported === 'DRAFT_OUTBOX' ? 'draft'
               : imported === 'CLIENT_DRAFT_OUTBOX' ? 'client_draft'
               : imported === 'OUTBOX' ? 'outbox' : 'inbox')
        }}
      />

      <RefineDialog
        open={refineOpen} onClose={() => setRefineOpen(false)}
        message={selected}
        onSaved={(msg) => { invalidate(); setSelected(msg) }}
      />

      <MarkSentDialog
        message={sendTarget}
        onClose={() => setSendTarget(null)}
        busy={send.isPending}
        onConfirm={(body) => sendTarget && send.mutate({ id: sendTarget.id, body })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete message"
        message={`Delete “${deleteTarget?.subject}”? This cannot be undone.`}
        busy={remove.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />

      {/* Reading an attachment without leaving the letter. The same viewer
          serves every box, so an inbox scan, a client draft and a signed
          outgoing letter all open the same way. */}
      <Modal
        open={Boolean(preview)}
        onClose={() => {
          if (preview?.url) URL.revokeObjectURL(preview.url)
          setPreview(null)
        }}
        title={preview?.att.file_name ?? ''}
        size="xl"
        footer={
          <button
            className="btn-secondary"
            onClick={async () => {
              if (!preview) return
              const url = await documentApi.openBlob(preview.att.id, true)
              const link = document.createElement('a')
              link.href = url
              link.download = preview.att.file_name
              link.click()
              setTimeout(() => URL.revokeObjectURL(url), 20000)
            }}
          >
            <Download className="w-4 h-4" /> Download
          </button>
        }
      >
        {preview && (
          !canPreview(preview.att.mime_type) ? (
            <div className="py-10 text-center">
              <Paperclip className="w-8 h-8 mx-auto text-slate-300" />
              <p className="mt-3 text-sm text-slate-600">
                A {preview.att.file_name.split('.').pop()?.toUpperCase()} file
                cannot be shown in the browser.
              </p>
              <p className="hint mt-1">
                Download it to open it in Word or its own reader.
              </p>
            </div>
          ) : preview.att.mime_type?.startsWith('image/') ? (
            <img
              src={preview.url} alt={preview.att.file_name}
              className="max-w-full mx-auto rounded-lg"
            />
          ) : (
            <iframe
              src={preview.url}
              title={preview.att.file_name}
              className="w-full h-[65vh] rounded-lg hairline border"
            />
          )
        )}
      </Modal>
    </div>
  )
}

/* ------------------------------------------------------- log a real letter */
function LogLetterDialog({
  open, onClose, projectId, onSaved,
}: {
  open: boolean; onClose: () => void; projectId: number; onSaved: () => void
}) {
  const [direction, setDirection] = useState<'INBOUND' | 'OUTBOUND'>('INBOUND')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sender, setSender] = useState('')
  const [recipient, setRecipient] = useState('')
  const [letterRef, setLetterRef] = useState('')
  const [letterDate, setLetterDate] = useState('')
  const [medium, setMedium] = useState('EMAIL')
  const [mediumReference, setMediumReference] = useState('')

  const save = useMutation({
    mutationFn: () => mailApi.create({
      project_id: projectId, direction, status: 'SENT',
      subject, body, sender: sender || null, recipient: recipient || null,
      letter_ref_no: letterRef || null, letter_date: letterDate || null,
      medium, medium_reference: mediumReference || null,
    }),
    onSuccess() {
      toast.success('Letter logged')
      onSaved()
      onClose()
      setSubject(''); setBody(''); setLetterRef(''); setMediumReference('')
    },
  })

  return (
    <Modal
      open={open} onClose={onClose} title="Log a letter"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            disabled={!subject.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending && <Spinner className="w-4 h-4" />} Save
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Direction" required>
          <select
            className="input" value={direction}
            onChange={(e) =>
              setDirection(e.target.value as 'INBOUND' | 'OUTBOUND')}
          >
            <option value="INBOUND">Inbound — from the Authority</option>
            <option value="OUTBOUND">Outbound — to the Authority</option>
          </select>
        </Field>

        <Field label="Received / sent via" hint="Email, post, WhatsApp…">
          <select
            className="input" value={medium}
            onChange={(e) => setMedium(e.target.value)}
          >
            {MEDIUM_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </Field>

        <Field label="Subject" required className="sm:col-span-2">
          <input
            className="input" value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </Field>

        <Field label="From">
          <input
            className="input" value={sender}
            onChange={(e) => setSender(e.target.value)}
            placeholder="CE, Central Railway"
          />
        </Field>

        <Field label="To">
          <input
            className="input" value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
          />
        </Field>

        <Field label="Letter reference no.">
          <input
            className="input" value={letterRef}
            onChange={(e) => setLetterRef(e.target.value)}
          />
        </Field>

        <Field label="Letter date">
          <input
            type="date" className="input" value={letterDate}
            onChange={(e) => setLetterDate(e.target.value)}
          />
        </Field>

        <Field label="Medium reference" className="sm:col-span-2">
          <input
            className="input" value={mediumReference}
            onChange={(e) => setMediumReference(e.target.value)}
            placeholder="Mail subject line, speed post number, WhatsApp sender…"
          />
        </Field>

        <Field label="Body / content" className="sm:col-span-2">
          <textarea
            className="input min-h-[160px]" rows={7} value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Paste the letter text so it can be used as an AI reference."
          />
        </Field>
      </div>
    </Modal>
  )
}

/* --------------------------------------------------------- AI refinement */
function RefineDialog({
  open, onClose, message, onSaved,
}: {
  open: boolean; onClose: () => void; message: MailMessage | null
  onSaved: (m: MailMessage) => void
}) {
  const [instruction, setInstruction] = useState('')
  const [useReferences, setUseReferences] = useState(true)

  const refine = useMutation({
    mutationFn: () => mailApi.aiRefine({
      message_id: message!.id, instruction, use_references: useReferences, save: true,
    }),
    onSuccess(res) {
      toast.success('Refined into a new revision')
      if (res.message) onSaved(res.message)
      onClose()
      setInstruction('')
    },
  })

  return (
    <Modal
      open={open && Boolean(message)} onClose={onClose}
      title="Refine this draft with AI"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            disabled={refine.isPending}
            onClick={() => refine.mutate()}
          >
            {refine.isPending
              ? <Spinner className="w-4 h-4" />
              : <Wand2 className="w-4 h-4" />}
            Refine
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          A new revision is created; the current draft is kept for audit.
        </p>

        <Field
          label="How should it change?"
          hint="Leave blank for a general clarity and tone pass"
        >
          <textarea
            className="input min-h-[110px]" rows={4} value={instruction} autoFocus
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Make it shorter, add the contract clause reference, soften the closing paragraph…"
          />
        </Field>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="w-4 h-4 rounded border-slate-300 text-brand-600"
            checked={useReferences}
            onChange={(e) => setUseReferences(e.target.checked)}
          />
          <span className="text-sm text-slate-700">
            Re-consult the project documents while refining
          </span>
        </label>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------- mark sent */
function MarkSentDialog({
  message, onClose, onConfirm, busy,
}: {
  message: MailMessage | null; onClose: () => void
  onConfirm: (body: Record<string, unknown>) => void; busy: boolean
}) {
  const [sentAt, setSentAt] = useState(new Date().toISOString().slice(0, 10))
  const [letterRef, setLetterRef] = useState('')
  const [medium, setMedium] = useState('EMAIL')
  const [mediumReference, setMediumReference] = useState('')

  return (
    <Modal
      open={Boolean(message)} onClose={onClose} title="Mark as sent"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            className="btn-primary" disabled={busy}
            onClick={() => onConfirm({
              sent_at: sentAt || null,
              letter_ref_no: letterRef || null,
              medium,
              medium_reference: mediumReference || null,
            })}
          >
            {busy && <Spinner className="w-4 h-4" />} Confirm
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          The signed letter is filed in the outbox and stays linked to this draft.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sent on">
            <input
              type="date" className="input" value={sentAt}
              onChange={(e) => setSentAt(e.target.value)}
            />
          </Field>
          <Field label="Letter reference no.">
            <input
              className="input" value={letterRef}
              onChange={(e) => setLetterRef(e.target.value)}
              placeholder="ECO/CR/2025/0031"
            />
          </Field>
          <Field label="Sent via">
            <select
              className="input" value={medium}
              onChange={(e) => setMedium(e.target.value)}
            >
              {MEDIUM_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Medium reference">
            <input
              className="input" value={mediumReference}
              onChange={(e) => setMediumReference(e.target.value)}
              placeholder="Speed post no., mail thread…"
            />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
