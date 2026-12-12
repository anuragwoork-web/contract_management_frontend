import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Bot, Ban, BookOpen, CornerUpLeft, Download, FileText, FileUp, Layers, ListChecks,
  Mails, Paperclip, PenLine, Plus, Sparkles, Split, Trash2, Wand2, X,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { downloadLetterDocx, mailApi } from '@/api/endpoints'
import { Field, Modal, Spinner } from '@/components/ui'
import { fmtDate } from '@/utils/format'
import type {
  ComposeMode, MailMessage, MailTone, Project, RetrievalScope,
} from '@/types'

const MODES: {
  value: ComposeMode
  label: string
  hint: string
  icon: typeof PenLine
  needsAI: boolean
}[] = [
  { value: 'MANUAL', label: 'Write it myself', icon: PenLine, needsAI: false,
    hint: 'Nothing is sent to the AI. Type the letter exactly as you want it.' },
  { value: 'AI', label: 'Let AI draft it', icon: Sparkles, needsAI: true,
    hint: 'Describe what the letter must achieve; the AI writes the whole thing.' },
  { value: 'HYBRID', label: 'Hybrid', icon: Split, needsAI: true,
    hint: 'Your own paragraphs are kept word for word; the AI writes around them.' },
  { value: 'BULLETS', label: 'From bullet points', icon: ListChecks, needsAI: true,
    hint: 'Give the points to make; the AI turns them into a finished letter.' },
]

/**
 * What the model is allowed to read before drafting.
 *
 * These are genuinely different jobs: answering a running argument needs the
 * letters, quoting an obligation needs the contract, and most replies need
 * both. Narrowing also sharpens retrieval — eight chunks drawn only from
 * letters beat eight split across drawings.
 *
 * And sometimes the right answer is nothing at all. For a covering note or a
 * routine forwarding letter, retrieved chunks are not context — they are an
 * invitation to pad the letter with references nobody asked for.
 */
const SCOPES: {
  value: RetrievalScope
  label: string
  hint: string
  icon: typeof PenLine
}[] = [
  { value: 'CORRESPONDENCE', label: 'All letters', icon: Mails,
    hint: 'Every letter on this project, in and out, with their attachments.' },
  { value: 'DOCUMENTS', label: 'Contract documents', icon: FileText,
    hint: 'The LOA, agreement, work order, drawings and other filed papers.' },
  { value: 'BOTH', label: 'Both', icon: Layers,
    hint: 'The contract documents and the full correspondence together.' },
  { value: 'KNOWLEDGE', label: 'Manuals', icon: BookOpen,
    hint: "The sector's codes, specifications, standards and manuals — "
        + 'general reference, not this contract.' },
  { value: 'NONE', label: 'Nothing — my instruction only', icon: Ban,
    hint: 'No project material is read. The letter comes from what you write '
        + 'here, so the AI cannot cite a clause or a past letter.' },
]

export default function ComposeDialog({
  open, onClose, projectId, project, replyTo, onSaved,
}: {
  open: boolean
  onClose: () => void
  projectId: number
  project: Project
  replyTo: MailMessage | null
  onSaved: (m: MailMessage) => void
}) {
  const [mode, setMode] = useState<ComposeMode>('AI')
  const [scope, setScope] = useState<RetrievalScope>('BOTH')
  const [tone, setTone] = useState<MailTone>('FORMAL')
  const [subject, setSubject] = useState('')
  const [instruction, setInstruction] = useState('')
  const [body, setBody] = useState('')
  const [userContent, setUserContent] = useState('')
  const [bullets, setBullets] = useState<string[]>([''])
  const [recipient, setRecipient] = useState('')
  // A new letter, or a reply to one already on the record. When replying, the
  // model is given the whole chain for that subject rather than the single
  // letter — see _thread_block on the server.
  const [kind, setKind] = useState<'NEW' | 'REPLY'>('NEW')
  const [replyToId, setReplyToId] = useState<number | null>(null)
  const [attachDocx, setAttachDocx] = useState(false)
  const [downloadDocx, setDownloadDocx] = useState(false)
  // A letter whose layout this draft should copy. Held as text: the file is
  // read on the server and thrown away, never filed against the contract.
  const [format, setFormat] = useState<
    { file_name: string; characters: number; excerpt: string; text: string } | null
  >(null)

  const { data: aiStatus } = useQuery({
    queryKey: ['ai-status'], queryFn: mailApi.aiStatus,
  })

  // Every letter received on this contract, newest first — what a reply can
  // be written against.
  const { data: inbox } = useQuery({
    queryKey: ['mail-inbox-for-reply', projectId],
    queryFn: () => mailApi.messages({
      project_id: projectId, direction: 'INBOUND', page_size: 100 }),
    enabled: open,
  })
  const inboxItems = inbox?.items ?? []
  const chosenReply = useMemo(
    () => inboxItems.find((m) => m.id === replyToId) ?? null,
    [inboxItems, replyToId])
  // How many letters share the chosen letter's thread — that is what the AI
  // will read, so say the number rather than leaving it to be assumed.
  const chainLength = useMemo(() => {
    if (!chosenReply) return 0
    return inboxItems.filter((m) => m.thread_id === chosenReply.thread_id).length
  }, [inboxItems, chosenReply])

  // Prefill for a reply, and default to writing by hand when AI is unavailable.
  useEffect(() => {
    if (!open) return
    if (replyTo) {
      setKind('REPLY')
      setReplyToId(replyTo.id)
      setSubject((s) => s || (/^re:/i.test(replyTo.subject)
        ? replyTo.subject : `Re: ${replyTo.subject}`))
      setRecipient((r) => r || replyTo.from_email || '')
    }
    if (aiStatus && !aiStatus.available) setMode('MANUAL')
  }, [open, replyTo, aiStatus])

  /** Picking a letter fills in the subject and the address to answer. */
  function pickReply(id: number | null) {
    setReplyToId(id)
    const target = inboxItems.find((m) => m.id === id)
    if (!target) return
    setSubject(/^re:/i.test(target.subject)
      ? target.subject : `Re: ${target.subject}`)
    setRecipient(target.from_email || target.sender || '')
  }

  /** Read an uploaded letter for its format, and say what came back. */
  const readFormat = useMutation({
    mutationFn: (file: File) => mailApi.formatSample(file),
    onSuccess(sample) {
      setFormat(sample)
      toast.success(`Format read from ${sample.file_name}`)
    },
  })

  const aiReady = Boolean(aiStatus?.available)
  const activeMode = useMemo(
    () => MODES.find((m) => m.value === mode)!, [mode])

  const compose = useMutation({
    mutationFn: () => mailApi.compose({
      project_id: projectId,
      subject: subject.trim(),
      mode,
      scope,
      tone,
      instruction,
      bullets: bullets.filter((b) => b.trim()),
      user_content: userContent || undefined,
      body: body || undefined,
      recipient: recipient || undefined,
      reply_to_message_id: kind === 'REPLY' && replyToId ? replyToId : undefined,
      thread_id: kind === 'REPLY' && chosenReply
        ? chosenReply.thread_id : undefined,
      attach_as_docx: attachDocx,
      format_sample: format?.text,
      format_sample_name: format?.file_name,
      save_as_draft: true,
    }),
    async onSuccess(result) {
      toast.success(mode === 'MANUAL'
        ? 'Draft saved'
        : kind === 'REPLY'
          ? 'Reply drafted from the correspondence chain'
          : 'Draft created from the project documents')
      // Hand the Word file over straight away when asked for, rather than
      // making the user find the draft again to download it.
      if (downloadDocx && result.message) {
        try {
          const { url, filename } = await downloadLetterDocx(result.message.id)
          const a = document.createElement('a')
          a.href = url
          a.download = filename
          a.click()
          setTimeout(() => URL.revokeObjectURL(url), 10_000)
        } catch {
          toast.error('The draft was saved, but the Word file could not be built')
        }
      }
      if (result.message) onSaved(result.message)
      reset()
      onClose()
    },
  })

  function reset() {
    setSubject(''); setInstruction(''); setBody(''); setUserContent('')
    setBullets(['']); setRecipient(''); setScope('BOTH')
    setKind('NEW'); setReplyToId(null); setAttachDocx(false)
    setDownloadDocx(false)
  }

  const canSubmit = Boolean(
    subject.trim().length >= 2 && (
      mode === 'MANUAL' ? body.trim()
      : mode === 'HYBRID' ? userContent.trim()
      : mode === 'BULLETS' ? bullets.some((b) => b.trim())
      : true
    ),
  )

  return (
    <Modal
      open={open}
      onClose={() => { if (!compose.isPending) { reset(); onClose() } }}
      title={kind === 'REPLY' ? 'Reply to a letter' : 'Compose a letter'}
      size="lg"
      footer={
        <>
          <button className="btn-secondary" disabled={compose.isPending}
                  onClick={() => { reset(); onClose() }}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!canSubmit || compose.isPending}
                  onClick={() => compose.mutate()}>
            {compose.isPending
              ? <Spinner className="w-4 h-4" />
              : <activeMode.icon className="w-4 h-4" />}
            {mode === 'MANUAL' ? 'Save draft' : 'Generate draft'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* --- how the letter gets written ------------------------------ */}
        <div>
          <label className="label">How do you want to write it?</label>
          <div className="grid gap-2 sm:grid-cols-2">
            {MODES.map((m) => {
              const disabled = m.needsAI && !aiReady
              return (
                <button
                  key={m.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => setMode(m.value)}
                  title={disabled
                    ? 'Configure OPENAI_API_KEY to enable the AI modes'
                    : undefined}
                  className={clsx(
                    'text-left p-3 rounded-lg border-2 transition-colors',
                    disabled && 'opacity-50 cursor-not-allowed',
                    mode === m.value
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-slate-200 hover:border-brand-300',
                  )}
                >
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    <m.icon className="w-4 h-4 text-brand-600" />
                    {m.label}
                  </span>
                  <span className="block text-xs text-ink-muted mt-1">{m.hint}</span>
                </button>
              )
            })}
          </div>
          {!aiReady && (
            <p className="hint mt-2">
              The AI modes need <code>OPENAI_API_KEY</code> in the backend
              environment. Writing by hand always works.
            </p>
          )}
        </div>

        {/* --- a new letter, or an answer to one already received ------- */}
        <div>
          <label className="label">Is this a new letter or a reply?</label>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ['NEW', 'New letter', PenLine,
               'Nothing is being answered — the subject is yours to write.'],
              ['REPLY', 'Reply to a letter', CornerUpLeft,
               'Pick the letter received. The AI reads the whole exchange on '
               + 'that subject, not just the last one.'],
            ] as const).map(([value, label, Icon, hint]) => {
              const active = kind === value
              return (
                <button
                  key={value} type="button"
                  onClick={() => {
                    setKind(value)
                    if (value === 'NEW') setReplyToId(null)
                  }}
                  className={clsx(
                    'text-left px-3 py-2.5 rounded-lg border-2 transition-colors',
                    active ? 'border-brand-500 bg-brand-50'
                           : 'border-slate-200 hover:border-brand-300',
                  )}
                >
                  <span className={clsx('flex items-center gap-2 font-medium text-sm',
                    active ? 'text-brand-800' : 'text-slate-700')}>
                    <Icon className="w-4 h-4" />{label}
                  </span>
                  <span className="block text-xs text-ink-muted mt-1 leading-snug">
                    {hint}
                  </span>
                </button>
              )
            })}
          </div>

          {kind === 'REPLY' && (
            <div className="mt-3">
              <Field label="Which letter are you answering?" required
                     hint="Letters received on this contract, newest first">
                <select className="input" value={replyToId ?? ''}
                        onChange={(e) => pickReply(
                          e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Select a subject from the Inbox…</option>
                  {inboxItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.subject}
                      {m.letter_date ? ` — ${fmtDate(m.letter_date)}` : ''}
                      {m.sender ? ` — ${m.sender}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              {chosenReply ? (
                <p className="hint mt-1.5">
                  The AI will read{' '}
                  <strong>
                    {chainLength > 1
                      ? `all ${chainLength} letters on this subject`
                      : 'this letter'}
                  </strong>{' '}
                  before drafting, so the reply answers the exchange rather than
                  only the most recent letter.
                </p>
              ) : (
                <p className="hint mt-1.5">
                  {inboxItems.length === 0
                    ? 'No letters have been received on this contract yet. '
                      + 'Import one, or write a new letter instead.'
                    : 'Pick the letter you are answering.'}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Subject" required className="sm:col-span-2">
            <input className="input" value={subject}
                   onChange={(e) => setSubject(e.target.value)}
                   placeholder="Request for extension of time under Clause 10.5" />
          </Field>
          <Field label="To" hint="Email address, for sending it later"
                 className="sm:col-span-2">
            <input className="input" value={recipient}
                   onChange={(e) => setRecipient(e.target.value)}
                   placeholder="cpm@railway.gov.in" />
          </Field>
        </div>

        {/* --- what the AI reads before drafting -------------------------- */}
        {mode !== 'MANUAL' && (
          <div>
            <label className="label">What should the AI read first?</label>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {SCOPES.map((s) => {
                const Icon = s.icon
                const active = scope === s.value
                return (
                  <button
                    key={s.value} type="button" onClick={() => setScope(s.value)}
                    className={clsx(
                      'text-left px-3 py-2.5 rounded-lg border-2 transition-colors',
                      active
                        ? 'border-brand-500 bg-brand-50'
                        : 'border-slate-200 hover:border-brand-300',
                    )}
                  >
                    <span className={clsx('flex items-center gap-2 font-medium text-sm',
                      active ? 'text-brand-800' : 'text-slate-700')}>
                      <Icon className="w-4 h-4" />{s.label}
                    </span>
                    <span className="block text-xs text-ink-muted mt-1 leading-snug">
                      {s.hint}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="hint mt-1.5">
              {scope === 'NONE'
                ? 'Nothing from the project is sent to the AI. Put every fact '
                  + 'the letter needs into the subject and instruction — '
                  + 'anything missing comes back as a [PLACEHOLDER].'
                : scope === 'KNOWLEDGE'
                ? `Only the ${project.sector?.name ?? 'sector'} knowledge base is `
                  + 'read — no letters or contract papers, so the AI can cite a '
                  + 'code or specification but not a clause of this contract.'
                : "Only this project's own material is ever read, and only "
                  + 'what the subject and your instruction actually match.'}
            </p>
          </div>
        )}

        {/* --- tone, for every AI-backed mode ---------------------------- */}
        {mode !== 'MANUAL' && (
          <div>
            <label className="label">Tone</label>
            <div className="grid gap-2 sm:grid-cols-4">
              {(aiStatus?.tones ?? []).map((t) => (
                <button
                  key={t.value} type="button" onClick={() => setTone(t.value)}
                  title={t.description}
                  className={clsx(
                    'px-3 py-2 rounded-lg border-2 text-sm font-medium transition-colors',
                    tone === t.value
                      ? 'border-brand-500 bg-brand-50 text-brand-800'
                      : 'border-slate-200 text-slate-600 hover:border-brand-300',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="hint mt-1.5">
              {(aiStatus?.tones ?? []).find((t) => t.value === tone)?.description}
            </p>
          </div>
        )}

        {/* --- per-mode inputs ------------------------------------------- */}
        {mode === 'MANUAL' && (
          <Field label="Letter body" required
                 hint="Stored exactly as typed — nothing is sent to the AI">
            <textarea className="input min-h-[220px] font-mono text-sm" rows={10}
                      value={body} onChange={(e) => setBody(e.target.value)}
                      placeholder={'Sir,\n\nWith reference to your letter dated…'} />
          </Field>
        )}

        {mode === 'AI' && (
          <Field label="What should the letter achieve?" required={false}
                 hint="Mention figures, clauses and dates you want cited">
            <textarea className="input min-h-[130px]" rows={5} value={instruction}
                      onChange={(e) => setInstruction(e.target.value)}
                      placeholder="Request 60 days of EOT citing delayed land handover; refer to our letter dated 12-03-2026…" />
          </Field>
        )}

        {mode === 'HYBRID' && (
          <>
            <Field
              label="Your own words" required
              hint="Reproduced verbatim — the AI will not reword this"
            >
              <textarea className="input min-h-[140px]" rows={6} value={userContent}
                        onChange={(e) => setUserContent(e.target.value)}
                        placeholder="We wish to place on record that the land at Ch. 12/400 remains unhanded as on date." />
            </Field>
            <Field label="What should the AI add around it?"
                   hint="Reference line, subject, supporting paragraphs, sign-off">
              <textarea className="input min-h-[100px]" rows={4} value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        placeholder="Add the contractual basis and a request for a revised handover schedule within 7 days." />
            </Field>
          </>
        )}

        {mode === 'BULLETS' && (
          <>
            <div>
              <label className="label">
                Bullet points <span className="text-rose-500">*</span>
              </label>
              <p className="hint !mt-0 mb-2">
                Every point will appear in the finished letter.
              </p>
              <div className="space-y-2">
                {bullets.map((bullet, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-100 grid
                                     place-items-center text-xs text-ink-muted shrink-0">
                      {index + 1}
                    </span>
                    <input
                      className="input" value={bullet}
                      onChange={(e) => setBullets((b) =>
                        b.map((v, i) => (i === index ? e.target.value : v)))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          setBullets((b) => [...b, ''])
                        }
                      }}
                      placeholder={index === 0
                        ? 'Land at Ch. 12/400 not handed over'
                        : 'Another point…'}
                    />
                    <button
                      type="button"
                      className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50 shrink-0"
                      disabled={bullets.length === 1}
                      onClick={() => setBullets((b) =>
                        b.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn-secondary btn-sm mt-2"
                      onClick={() => setBullets((b) => [...b, ''])}>
                <Plus className="w-3.5 h-3.5" /> Add point
              </button>
            </div>
            <Field label="Anything else the AI should know?">
              <textarea className="input min-h-[80px]" rows={3} value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        placeholder="Address it to the CPM and ask for a written reply within 7 days." />
            </Field>
          </>
        )}

        {/* --- a letter to copy the format of --------------------------- */}
        {mode !== 'MANUAL' && (
          <div>
            <label className="label">Follow the format of a letter</label>
            <p className="hint mb-2">
              Upload a letter you want this one to look like — the AI copies its
              layout and conventions, never its contents. Optional.
            </p>
            {format ? (
              <div className="rounded-lg border border-brand-200 bg-brand-50 p-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand-600 shrink-0" />
                  <span className="text-sm font-medium text-brand-900 flex-1 truncate">
                    {format.file_name}
                  </span>
                  <span className="text-xs text-brand-700">
                    {format.characters.toLocaleString()} characters read
                  </span>
                  <button type="button" className="btn-ghost btn-sm"
                          title="Do not follow any format"
                          onClick={() => setFormat(null)}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-brand-800/80 mt-2 line-clamp-3">
                  {format.excerpt}
                </p>
              </div>
            ) : (
              <label className="btn-secondary btn-sm cursor-pointer inline-flex">
                {readFormat.isPending
                  ? <Spinner className="w-3.5 h-3.5" />
                  : <FileUp className="w-3.5 h-3.5" />}
                {readFormat.isPending ? 'Reading…' : 'Upload a letter format'}
                <input
                  type="file" className="hidden"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    // Clear the input so the same file can be chosen again
                    // after a failed read.
                    e.target.value = ''
                    if (file) readFormat.mutate(file)
                  }}
                />
              </label>
            )}
          </div>
        )}

        {/* --- what to do with the finished letter --------------------- */}
        <div>
          <label className="label">The finished letter</label>
          <div className="space-y-2">
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox"
                     className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
                     checked={attachDocx}
                     onChange={(e) => setAttachDocx(e.target.checked)} />
              <span className="text-sm text-slate-700">
                <Paperclip className="w-3.5 h-3.5 inline mr-1 text-ink-subtle" />
                Attach it to the letter as a Word file
                <span className="block text-xs text-ink-muted mt-0.5">
                  Filed with the draft, so what is sent is the file that was
                  approved rather than a retyped copy.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox"
                     className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600"
                     checked={downloadDocx}
                     onChange={(e) => setDownloadDocx(e.target.checked)} />
              <span className="text-sm text-slate-700">
                <Download className="w-3.5 h-3.5 inline mr-1 text-ink-subtle" />
                Download it as Word when it is created
                <span className="block text-xs text-ink-muted mt-0.5">
                  You can also download any letter later from the reading pane.
                </span>
              </span>
            </label>
          </div>
        </div>

        {mode !== 'MANUAL' && (
          <div className="rounded-xl bg-brand-50 border border-brand-200 p-3">
            <p className="text-sm text-brand-900 flex gap-2">
              <Bot className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {scope === 'NONE' ? (
                  <>
                    The draft is written from your instruction alone — nothing
                    from <strong>{project.abbreviated_title}</strong> is read.
                  </>
                ) : scope === 'KNOWLEDGE' ? (
                  <>
                    The draft is grounded in the{' '}
                    <strong>{project.sector?.name ?? 'sector'}</strong> knowledge
                    base.
                  </>
                ) : (
                  <>
                    The draft is grounded in{' '}
                    <strong>{project.abbreviated_title}</strong>’s indexed
                    documents.
                  </>
                )}{' '}
                You can refine it again with{' '}
                <Wand2 className="w-3 h-3 inline" /> Refine after it is created.
              </span>
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}
