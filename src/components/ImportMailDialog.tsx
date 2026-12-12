import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { FileUp, Paperclip, X } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { mailApi } from '@/api/endpoints'
import { Field, Modal, Spinner } from '@/components/ui'
import { MEDIUM_OPTIONS, fmtBytes } from '@/utils/format'
import type { DocumentMedium, MailBox } from '@/types'

/**
 * The fallback for contractors who have not connected a mailbox: upload the
 * mail files themselves, or plain attachments described by Subject, Source
 * channel and Sender name.
 */

const BOXES: { value: MailBox; label: string; hint: string }[] = [
  { value: 'INBOX', label: 'Inbox',
    hint: 'A letter received from the Authority or the client.' },
  { value: 'CLIENT_DRAFT_OUTBOX', label: 'Draft Outbox',
    hint: 'A draft letter received from the client for comment.' },
  { value: 'OUTBOX', label: 'Outbox',
    hint: 'A letter already sent — filing it for the record.' },
]

export default function ImportMailDialog({
  open, onClose, projectId, onImported,
  defaultBox = 'INBOX',
}: {
  open: boolean
  onClose: () => void
  projectId: number
  onImported: (box: MailBox) => void
  /** The box the panel is showing — where the letter most likely goes. */
  defaultBox?: MailBox
}) {
  const [files, setFiles] = useState<File[]>([])
  const [subject, setSubject] = useState('')
  const [sourceChannel, setSourceChannel] = useState<DocumentMedium>('EMAIL')
  const [senderName, setSenderName] = useState('')
  const [receivedDate, setReceivedDate] = useState('')
  const [letterRef, setLetterRef] = useState('')
  const [body, setBody] = useState('')
  const [indexAttachments, setIndexAttachments] = useState(true)
  // Importing is not only for mail that arrived: a letter typed outside
  // the system, or one already sent, belongs on the record too.
  const [box, setBox] = useState<MailBox>(defaultBox)

  // A .eml carries its own subject and sender; anything else needs ours.
  const emlCount = files.filter((f) => /\.(eml|msg)$/i.test(f.name)).length
  const plainCount = files.length - emlCount
  const subjectRequired = plainCount > 0

  // Follow the box the user is looking at, every time the dialog opens.
  useEffect(() => {
    if (open) setBox(defaultBox)
  }, [open, defaultBox])

  const importMail = useMutation({
    mutationFn: () => mailApi.importMail({
      files, project_id: projectId,
      subject: subject || undefined,
      source_channel: sourceChannel,
      sender_name: senderName || undefined,
      received_date: receivedDate || undefined,
      letter_ref_no: letterRef || undefined,
      body: body || undefined,
      index_attachments: indexAttachments,
      box,
    }),
    onSuccess(result) {
      if (result.errors.length) {
        result.errors.forEach((e) => toast.error(e))
      }
      if (result.imported) {
        toast.success(
          `Imported ${result.imported} message${result.imported === 1 ? '' : 's'}`
          + (result.skipped ? ` · ${result.skipped} already present` : ''),
        )
        onImported(box)
        reset()
        onClose()
      } else if (result.skipped) {
        toast('Those messages were already imported', { icon: 'ℹ️' })
      }
    },
  })

  function reset() {
    setFiles([]); setSubject(''); setSenderName(''); setReceivedDate('')
    setLetterRef(''); setBody(''); setBox(defaultBox)
  }

  const canSubmit = files.length > 0 && (!subjectRequired || subject.trim())

  return (
    <Modal
      open={open}
      onClose={() => { if (!importMail.isPending) { reset(); onClose() } }}
      title="Import mail" size="lg"
      footer={
        <>
          <button className="btn-secondary" disabled={importMail.isPending}
                  onClick={() => { reset(); onClose() }}>
            Cancel
          </button>
          <button className="btn-primary"
                  disabled={!canSubmit || importMail.isPending}
                  onClick={() => importMail.mutate()}>
            {importMail.isPending
              ? <Spinner className="w-4 h-4" />
              : <FileUp className="w-4 h-4" />}
            Import
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 hairline border p-3">
          <p className="text-sm text-slate-700">
            No mailbox connected? Upload the mail here instead. A{' '}
            <code className="bg-white px-1 rounded">.eml</code> file is read in
            full — subject, sender, date, body and its own attachments. Any other
            file is filed as an attachment of one new message using the details
            you give below.
          </p>
        </div>

        <div>
          <label className="label">
            Files <span className="text-rose-500">*</span>
          </label>
          <label className="flex items-center gap-2 px-3 py-4 rounded-lg border-2
                            border-dashed border-slate-300 bg-slate-50 cursor-pointer
                            hover:border-brand-400 text-sm">
            <Paperclip className="w-4 h-4 text-ink-subtle shrink-0" />
            <span className="text-slate-600">
              Choose .eml files, scanned letters or attachments — multiple allowed
            </span>
            <input
              type="file" multiple className="hidden"
              onChange={(e) => {
                const chosen = Array.from(e.target.files ?? [])
                setFiles((prev) => [...prev, ...chosen])
                e.target.value = ''
              }}
            />
          </label>

          {files.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {files.map((file, index) => (
                <div key={`${file.name}-${index}`}
                     className="flex items-center gap-2 px-3 py-2 rounded-lg
                                bg-white hairline border">
                  <span className={`badge shrink-0 ${/\.(eml|msg)$/i.test(file.name)
                    ? 'bg-brand-100 text-brand-700'
                    : 'bg-slate-100 text-slate-600'}`}>
                    {/\.(eml|msg)$/i.test(file.name) ? 'mail file' : 'attachment'}
                  </span>
                  <span className="text-sm text-slate-700 truncate flex-1">
                    {file.name}
                  </span>
                  <span className="text-xs text-ink-subtle shrink-0">
                    {fmtBytes(file.size)}
                  </span>
                  <button type="button"
                          className="btn-ghost btn-sm text-rose-600 shrink-0"
                          onClick={() => setFiles((f) =>
                            f.filter((_, i) => i !== index))}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <p className="hint">
                {emlCount > 0 && `${emlCount} mail file${emlCount === 1 ? '' : 's'}`}
                {emlCount > 0 && plainCount > 0 && ' · '}
                {plainCount > 0 &&
                  `${plainCount} attachment${plainCount === 1 ? '' : 's'} ` +
                  'will become one message'}
              </p>
            </div>
          )}
        </div>

        {/* Where it goes. Asked first, because it changes what the rest of
            the form means — a sent letter has no "received date". */}
        <div>
          <label className="label">File it in</label>
          <div className="grid gap-2 sm:grid-cols-3">
            {BOXES.map((b) => {
              const active = box === b.value
              return (
                <button
                  key={b.value} type="button" onClick={() => setBox(b.value)}
                  className={clsx(
                    'text-left px-3 py-2.5 rounded-lg border-2 transition-colors',
                    active ? 'border-brand-500 bg-brand-50'
                           : 'border-slate-200 hover:border-brand-300',
                  )}
                >
                  <span className={clsx('block font-medium text-sm',
                    active ? 'text-brand-800' : 'text-slate-700')}>
                    {b.label}
                  </span>
                  <span className="block text-xs text-ink-muted mt-1 leading-snug">
                    {b.hint}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="hint mt-1.5">
            The attachments are filed in the matching folder, so an outgoing
            letter&rsquo;s enclosures do not land under &ldquo;From Client&rdquo;.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Subject" required={Boolean(subjectRequired)}
            className="sm:col-span-2"
            hint={emlCount > 0 && plainCount === 0
              ? 'Optional — taken from the mail file when left blank'
              : 'Required, because plain attachments carry no subject'}
          >
            <input className="input" value={subject}
                   onChange={(e) => setSubject(e.target.value)}
                   placeholder="Letter regarding delay in land handover" />
          </Field>

          <Field label="Source channel" required
                 hint="How this reached you">
            <select className="input" value={sourceChannel}
                    onChange={(e) =>
                      setSourceChannel(e.target.value as DocumentMedium)}>
              {MEDIUM_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </Field>

          <Field label="Sender name" hint="Who it came from">
            <input className="input" value={senderName}
                   onChange={(e) => setSenderName(e.target.value)}
                   placeholder="CPM, Central Railway" />
          </Field>

          <Field label={box === 'INBOX' ? 'Received date' : 'Letter date'}>
            <input type="date" className="input" value={receivedDate}
                   onChange={(e) => setReceivedDate(e.target.value)} />
          </Field>

          <Field label="Letter reference no.">
            <input className="input" value={letterRef}
                   onChange={(e) => setLetterRef(e.target.value)}
                   placeholder="CR/BSL/2026/0311" />
          </Field>

          <Field label="Message text" className="sm:col-span-2"
                 hint="Optional. Paste the letter text so the AI can cite it later.">
            <textarea className="input min-h-[90px]" rows={3} value={body}
                      onChange={(e) => setBody(e.target.value)} />
          </Field>
        </div>

        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox"
                 className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
                 checked={indexAttachments}
                 onChange={(e) => setIndexAttachments(e.target.checked)} />
          <span className="text-sm text-slate-700">
            Save attachments in the vector DB
            <span className="block text-xs text-ink-muted">
              Makes them searchable and usable as AI references
            </span>
          </span>
        </label>
      </div>
    </Modal>
  )
}
