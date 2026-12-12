import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  BarChart3, BookOpen, ChevronDown, CornerDownLeft, FileText, Info,
  MessageSquare, Sparkles, User,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { qaApi } from '@/api/endpoints'
import { EmptyState, Spinner } from '@/components/ui'
import { fmtDate, fmtDateTime } from '@/utils/format'
import type { Project, QaAnswer, QaIntent, QaSource } from '@/types'

/**
 * Ask a question about the contract.
 *
 * A question asked here is almost always one of three questions, answered
 * from three different places — this project's own papers, the sector's codes
 * and guidelines, or how the job is actually going. The server decides which
 * from the words used, and this screen shows that decision rather than hiding
 * it: the source is named, and one click re-asks the same question somewhere
 * else when the routing was wrong.
 */

const INTENT_ICON: Record<QaIntent, typeof FileText> = {
  project_documents: FileText,
  knowledge_base: BookOpen,
  project_data: BarChart3,
}

const INTENT_TINT: Record<QaIntent, string> = {
  project_documents: 'bg-brand-50 text-brand-700 ring-brand-600/15',
  knowledge_base: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  project_data: 'bg-amber-50 text-amber-800 ring-amber-600/15',
}

/** Questions worth asking, one per source, so the first use is not a blank page. */
const SUGGESTIONS: { intent: QaIntent; text: string }[] = [
  { intent: 'project_documents',
    text: 'What does the agreement say about the defect liability period?' },
  { intent: 'project_documents',
    text: 'Have we replied to the Authority’s last letter?' },
  { intent: 'knowledge_base',
    text: 'What does the specification require for welding of tension flanges?' },
  { intent: 'project_data',
    text: 'What is the overall progress and which activities are behind plan?' },
]

export default function QAPanel({ project }: { project: Project }) {
  const [question, setQuestion] = useState('')
  const [forced, setForced] = useState<QaIntent | null>(null)
  const [thread, setThread] = useState<QaAnswer[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const { data: config } = useQuery({
    queryKey: ['qa-intents'],
    queryFn: () => qaApi.intents(),
  })

  const ask = useMutation({
    mutationFn: (body: { question: string; intent?: QaIntent | null }) =>
      qaApi.ask(project.id, body),
    onSuccess(answer) {
      // Newest first: the answer you just asked for should not be below the
      // fold on a long thread.
      setThread((t) => [answer, ...t])
      setQuestion('')
    },
    onError(err: Error) {
      toast.error(err.message)
    },
  })

  function submit(e?: FormEvent) {
    e?.preventDefault()
    const text = question.trim()
    if (text.length < 3) return
    ask.mutate({ question: text, intent: forced })
  }

  function reask(answer: QaAnswer, intent: QaIntent) {
    ask.mutate({ question: answer.question, intent })
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_280px] items-start">
      <div className="space-y-4 min-w-0">
        {/* --------------------------------------------------- ask box */}
        <form onSubmit={submit} className="card p-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-600
                            grid place-items-center shrink-0
                            ring-1 ring-brand-500/10">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <textarea
                ref={inputRef}
                className="input min-h-[76px] resize-y"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  // Enter asks; Shift+Enter is a new line. A question is
                  // usually one line, so the common case is the quick one.
                  if (e.key === 'Enter' && !e.shiftKey) submit(e)
                }}
                placeholder="Ask about this contract, the codes behind it, or how the work is going…"
              />
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <span className="text-xs text-ink-subtle">Answer from</span>
                <button
                  type="button"
                  onClick={() => setForced(null)}
                  className={clsx('chip', forced === null && 'chip-active')}
                >
                  <Sparkles className="w-3 h-3" />Work it out
                </button>
                {(config?.intents ?? []).map((option) => {
                  const Icon = INTENT_ICON[option.intent]
                  return (
                    <button
                      key={option.intent}
                      type="button"
                      title={option.description}
                      onClick={() => setForced(option.intent)}
                      className={clsx('chip',
                                      forced === option.intent && 'chip-active')}
                    >
                      <Icon className="w-3 h-3" />{option.label}
                    </button>
                  )
                })}
                <span className="flex-1" />
                <button
                  className="btn-primary btn-sm"
                  disabled={question.trim().length < 3 || ask.isPending}
                >
                  {ask.isPending
                    ? <Spinner className="w-4 h-4" />
                    : <CornerDownLeft className="w-4 h-4" />}
                  {ask.isPending ? 'Thinking…' : 'Ask'}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* ------------------------------------------------- the thread */}
        {thread.length === 0 && !ask.isPending && (
          <div className="card">
            <EmptyState
              icon={<MessageSquare className="w-6 h-6" />}
              title="Ask anything about this contract"
              description="Questions are answered from the project's own
                           documents and letters, from the sector's codes and
                           guidelines, or from the progress figures — whichever
                           the question is actually about."
              action={
                <div className="flex flex-col gap-2 max-w-lg">
                  {SUGGESTIONS.map((s) => {
                    const Icon = INTENT_ICON[s.intent]
                    return (
                      <button
                        key={s.text}
                        className="text-left text-sm px-3.5 py-2.5 rounded-xl
                                   bg-slate-50 hover:bg-slate-100 text-ink
                                   flex items-start gap-2.5 transition-colors"
                        onClick={() => {
                          setQuestion(s.text)
                          inputRef.current?.focus()
                        }}
                      >
                        <Icon className="w-4 h-4 mt-0.5 shrink-0 text-ink-subtle" />
                        {s.text}
                      </button>
                    )
                  })}
                </div>
              }
            />
          </div>
        )}

        {ask.isPending && (
          <div className="card p-4 flex items-center gap-3">
            <Spinner className="w-4 h-4 text-brand-600" />
            <p className="text-sm text-ink-muted">
              Working out where the answer lives, then reading it…
            </p>
          </div>
        )}

        {thread.map((answer, i) => (
          <AnswerCard key={`${answer.question}-${i}`} answer={answer}
                      onReask={reask} busy={ask.isPending} />
        ))}
      </div>

      {/* --------------------------------------------------- the aside */}
      <aside className="card p-4 lg:sticky lg:top-20 space-y-3">
        <p className="section-title">Where answers come from</p>
        {(config?.intents ?? []).map((option) => {
          const Icon = INTENT_ICON[option.intent]
          return (
            <div key={option.intent} className="flex items-start gap-2.5">
              <Icon className="w-4 h-4 mt-0.5 shrink-0 text-ink-subtle" />
              <div>
                <p className="text-sm font-medium text-ink">{option.label}</p>
                <p className="text-xs text-ink-muted leading-relaxed">
                  {option.description}
                </p>
              </div>
            </div>
          )
        })}

        {config && !config.ai_available && (
          <p className="text-xs text-amber-800 bg-amber-50/70 rounded-xl p-3
                        flex items-start gap-2">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
            AI drafting is switched off, so answers come back as the closest
            passages rather than written prose.
          </p>
        )}
        {config && !project.progress_enabled && (
          <p className="text-xs text-ink-subtle flex items-start gap-2">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            Project Progress Monitoring is not set up for this project's
            contractor, so progress questions cannot be answered yet.
          </p>
        )}
      </aside>
    </div>
  )
}

function AnswerCard({
  answer, onReask, busy,
}: {
  answer: QaAnswer
  onReask: (answer: QaAnswer, intent: QaIntent) => void
  busy: boolean
}) {
  const [showSources, setShowSources] = useState(false)
  const Icon = INTENT_ICON[answer.intent]
  const others = (Object.keys(INTENT_ICON) as QaIntent[])
    .filter((i) => i !== answer.intent)

  return (
    <article className="card overflow-hidden">
      <header className="px-4 py-3 border-b hairline border-b-[1px]
                         flex items-start gap-2.5 bg-slate-50/60">
        <User className="w-4 h-4 mt-0.5 shrink-0 text-ink-subtle" />
        <p className="text-sm font-medium text-ink">{answer.question}</p>
      </header>

      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={clsx('badge ring-1 ring-inset inline-flex items-center gap-1',
                                INTENT_TINT[answer.intent])}>
            <Icon className="w-3 h-3" />{answer.intent_label}
          </span>
          {/* The routing, in the open: how it was decided and how sure. */}
          <span className="text-2xs text-ink-subtle">
            {answer.method === 'chosen by the user'
              ? 'you chose this source'
              : `${answer.method} · ${Math.round(answer.confidence * 100)}% sure`}
            {answer.matched.length > 0
              && ` · matched “${answer.matched.slice(0, 3).join('”, “')}”`}
          </span>
          {!answer.ai_used && (
            <span className="badge bg-slate-100 text-slate-600">
              passages only
            </span>
          )}
        </div>

        <div className="text-sm text-ink leading-relaxed whitespace-pre-wrap">
          {answer.answer}
        </div>

        {answer.data && <Figures data={answer.data} />}

        {answer.sources.length > 0 && (
          <div>
            <button
              className="text-xs text-ink-muted hover:text-ink inline-flex
                         items-center gap-1"
              onClick={() => setShowSources((v) => !v)}
            >
              <ChevronDown className={clsx('w-3.5 h-3.5 transition-transform',
                                           showSources && 'rotate-180')} />
              {answer.sources.length} source
              {answer.sources.length === 1 ? '' : 's'}
            </button>
            {showSources && (
              <ul className="mt-2 space-y-2">
                {answer.sources.map((source, i) => (
                  <SourceRow key={i} source={source} />
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Wrong source? Ask the same question of another one. */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-2xs text-ink-subtle">Not what you meant?</span>
          {others.map((intent) => {
            const OtherIcon = INTENT_ICON[intent]
            return (
              <button
                key={intent}
                className="chip"
                disabled={busy}
                onClick={() => onReask(answer, intent)}
              >
                <OtherIcon className="w-3 h-3" />
                Ask the {intent === 'project_documents' ? 'project documents'
                  : intent === 'knowledge_base' ? 'codes' : 'progress data'}
              </button>
            )
          })}
        </div>
      </div>
    </article>
  )
}

function SourceRow({ source }: { source: QaSource }) {
  return (
    <li className="text-xs bg-slate-50 rounded-xl px-3 py-2.5">
      <p className="font-medium text-ink">
        {source.ref != null && (
          <span className="text-ink-subtle mr-1">[{source.ref}]</span>
        )}
        {source.title || source.file_name || 'Untitled'}
        {source.page ? <span className="text-ink-subtle"> · page {source.page}</span> : null}
        {source.score != null && (
          <span className="text-ink-subtle font-normal">
            {' '}· {Math.round(source.score * 100)}%
          </span>
        )}
      </p>
      {source.excerpt && (
        <p className="text-ink-muted mt-1 leading-relaxed line-clamp-3">
          {source.excerpt}
        </p>
      )}
    </li>
  )
}

/** The progress report's headline figures, so the numbers are checkable. */
function Figures({ data }: { data: Record<string, string | number | null> }) {
  const shown: [string, string][] = [
    ['Overall progress', pct(data.progress_pct)],
    ['Planned finish', date(data.planned_end)],
    ['Activities', plain(data.activities)],
    ['Completed', plain(data.completed)],
    ['In progress', plain(data.in_progress)],
    ['Not started', plain(data.not_started)],
    ['Past planned end', plain(data.late)],
    ['Behind planned rate', plain(data.behind_plan)],
  ]
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {shown.map(([label, value]) => (
          <div key={label}>
            <p className="text-2xs text-ink-subtle">{label}</p>
            <p className="text-sm font-semibold text-ink tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      {data.as_of && (
        <p className="text-2xs text-ink-subtle mt-2.5">
          Project Progress Monitoring · as at {fmtDateTime(String(data.as_of))}
        </p>
      )}
    </div>
  )
}

const pct = (v: unknown) =>
  (v == null ? '—' : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`)
const date = (v: unknown) => (v == null ? '—' : fmtDate(String(v)))
const plain = (v: unknown) => (v == null ? '—' : String(v))
