import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight, Download, Eye, FileSearch, FileText, History, Lightbulb,
  Search, Sparkles, X,
} from 'lucide-react'
import clsx from 'clsx'
import { documentApi, projectApi, searchApi } from '@/api/endpoints'
import { EmptyState, Spinner, VectorBadge } from '@/components/ui'
import { motion } from 'framer-motion'
import { STAGGER, STAGGER_ITEM } from '@/components/motion'
import { fmtBytes, fmtDate } from '@/utils/format'
import type { ProjectDocument, SearchHit } from '@/types'

const DOC_TYPES = [
  { value: '', label: 'All document types' },
  { value: 'contract_doc', label: 'Contract documents' },
  { value: 'reference_drawing', label: 'Reference drawings' },
  { value: 'mail_communication', label: 'Mail communication' },
  { value: 'other_doc', label: 'Other documents' },
]

const SUB_TYPES = ['Work Order', 'LOA', 'Contract Agreement', 'Inbound Letter',
                   'Outbound Letter', 'ESP', 'L-Section/Alignment']

/**
 * The questions worth putting in front of someone who has not searched yet.
 *
 * They are phrased the way a site engineer would actually ask, not as keyword
 * strings — which is the point of semantic retrieval, and the fastest way to
 * show it rather than explain it.
 */
const SUGGESTIONS = [
  'What is the liquidated damages rate for delay?',
  'What are the payment milestones and their percentages?',
  'Who is the Authority representative for this contract?',
  'What is the defect liability period?',
  'What are the grounds for an extension of time?',
]

const RECENT_KEY = 'cms.recent-searches'
const RECENT_MAX = 5

type Results =
  | { mode: 'browse'; documents: ProjectDocument[] }
  | { mode: 'semantic'; hits: SearchHit[] }

export default function SearchPage() {
  const [query, setQuery] = useState('')
  const [projectId, setProjectId] = useState('')
  const [docType, setDocType] = useState('')
  const [subTypes, setSubTypes] = useState<string[]>([])
  const [results, setResults] = useState<Results | null>(null)

  /* The last few questions asked, per browser. Convenience, not data — if
     storage is unavailable the panel simply stays empty. */
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY)
      return raw ? (JSON.parse(raw) as string[]).slice(0, RECENT_MAX) : []
    } catch { return [] }
  })

  function rememberSearch(value: string) {
    const v = value.trim()
    if (!v) return
    setRecent((prev) => {
      const next = [v, ...prev.filter((p) => p !== v)].slice(0, RECENT_MAX)
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* fine */ }
      return next
    })
  }

  function clearRecent() {
    setRecent([])
    try { localStorage.removeItem(RECENT_KEY) } catch { /* fine */ }
  }

  const { data: projects } = useQuery({
    queryKey: ['projects', 'picker'],
    queryFn: () => projectApi.list({ page_size: 200, sort_by: 'abbreviated_title',
                                     sort_dir: 'asc' }),
  })
  const { data: health } = useQuery({
    queryKey: ['vector-health'], queryFn: searchApi.health,
  })

  // Changing the project invalidates what is on screen.
  useEffect(() => { setResults(null) }, [projectId])

  const run = useMutation({
    async mutationFn(): Promise<Results> {
      const pid = Number(projectId)
      const q = query.trim()

      // No search term: show everything filed under the project rather than
      // nothing, so the page doubles as a project document browser.
      if (!q) {
        const page = await documentApi.list(pid, {
          ...(docType ? { doc_type: docType } : {}),
        })
        const documents = subTypes.length
          ? page.items.filter((d) => d.sub_type && subTypes.includes(d.sub_type))
          : page.items
        return { mode: 'browse', documents }
      }

      const hits = await searchApi.semantic({
        query: q,
        project_id: pid,
        doc_type: docType || undefined,
        sub_types: subTypes.length ? subTypes : undefined,
        limit: 20,
      })
      return { mode: 'semantic', hits }
    },
    onSuccess: setResults,
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!projectId) return
    rememberSearch(query)
    run.mutate()
  }

  function toggleSubType(value: string) {
    setSubTypes((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value])
  }

  /**
   * Open a document, at a given page when the hit knows one.
   *
   * `#page=N` is the PDF viewer's own fragment, and it works on the blob URL
   * the file is streamed into — so the reader lands on the passage that
   * matched without the file ever being served unauthenticated.
   */
  async function openDocument(documentId: number, download = false,
                              page?: number | null) {
    try {
      const url = await documentApi.openBlob(documentId, download)
      if (download) {
        const a = document.createElement('a')
        a.href = url
        a.download = ''
        a.click()
      } else {
        window.open(page ? `${url}#page=${page}` : url, '_blank', 'noopener')
      }
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      /* the axios interceptor already surfaced the error */
    }
  }

  const selectedProject = projects?.items.find((p) => String(p.id) === projectId)
  const resultCount = results
    ? results.mode === 'browse' ? results.documents.length : results.hits.length
    : 0

  return (
    <div className="space-y-6 max-w-6xl">
      {/*
        The search surface.

        A retrieval tool's centre of gravity is the question, so it gets a
        surface of its own — the brand gradient, the field sitting on it, and
        the narrowing controls tucked underneath rather than beside it as
        equals. Everything else on the page is a response to what is typed
        here.
      */}
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-hero p-px shadow-lg"
      >
        <div className="absolute inset-0 bg-mesh opacity-40 pointer-events-none" />

        <div className="relative rounded-[calc(1.5rem-1px)] px-6 py-7 sm:px-8 sm:py-8">
          <div className="flex items-center gap-2 mb-5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
                             bg-white/10 backdrop-blur-sm ring-1 ring-inset
                             ring-white/15 text-2xs font-semibold uppercase
                             tracking-[0.08em] text-teal-200">
              <Sparkles className="w-3 h-3" /> Semantic retrieval
            </span>
            {health && (
              <span className={clsx(
                'badge badge-dot backdrop-blur-sm',
                health.ok
                  ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-inset ring-emerald-400/25'
                  : 'bg-rose-400/15 text-rose-200 ring-1 ring-inset ring-rose-400/25',
              )}>
                {health.ok ? `${health.points ?? 0} vectors` : 'Vector DB offline'}
              </span>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-semibold text-white tracking-tight">
            Ask your contracts a question
          </h1>
          <p className="mt-2.5 text-sm text-white/60 max-w-xl leading-relaxed">
            Search finds passages by meaning, not keyword — so
            &ldquo;what happens if we finish late&rdquo; reaches the liquidated
            damages clause without either phrase matching.
          </p>

          {/* The field. Large, glass, and the only thing on this surface that
              takes input. */}
          <div className="relative mt-6 group">
            <div className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r
                            from-accent-400/30 via-brand-400/20 to-accent-400/30
                            opacity-0 group-focus-within:opacity-100 blur
                            transition-opacity duration-300" />
            <div className="relative flex items-center gap-3 rounded-2xl
                            bg-white/[0.08] backdrop-blur-xl px-4
                            ring-1 ring-inset ring-white/15
                            transition-shadow duration-200
                            focus-within:ring-white/30">
              <Search className="w-5 h-5 text-teal-300 shrink-0" />
              <input
                id="q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. what is the liquidated damages rate for delay?"
                aria-label="Search query"
                className="flex-1 h-14 bg-transparent border-0 outline-none
                           text-base text-white placeholder:text-white/40"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear query"
                  className="p-1.5 rounded-lg text-white/50 hover:text-white
                             hover:bg-white/10 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={!projectId || run.isPending}
                className="shrink-0 h-10 px-4 rounded-xl bg-white text-ink
                           text-sm font-semibold inline-flex items-center gap-2
                           transition-all duration-200 hover:bg-teal-50
                           disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {run.isPending
                  ? <Spinner className="w-4 h-4" />
                  : query.trim()
                    ? <Sparkles className="w-4 h-4" />
                    : <FileText className="w-4 h-4" />}
                {query.trim() ? 'Search' : 'List all'}
              </button>
            </div>
          </div>

          {/* Scope and filters, quiet beneath the question. */}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <select
              className="h-9 px-3 pr-8 rounded-xl bg-white/[0.08] backdrop-blur-sm
                         text-sm text-white ring-1 ring-inset ring-white/15
                         outline-none cursor-pointer appearance-none
                         focus-visible:ring-white/40
                         [&>option]:bg-slate-800 [&>option]:text-white"
              value={projectId}
              required
              onChange={(e) => setProjectId(e.target.value)}
              aria-label="Project to search"
            >
              <option value="">Select a project…</option>
              {projects?.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.abbreviated_title}
                  {p.project_code ? ` (${p.project_code})` : ''}
                </option>
              ))}
            </select>

            <select
              className="h-9 px-3 pr-8 rounded-xl bg-white/[0.08] backdrop-blur-sm
                         text-sm text-white ring-1 ring-inset ring-white/15
                         outline-none cursor-pointer appearance-none
                         focus-visible:ring-white/40
                         [&>option]:bg-slate-800 [&>option]:text-white"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              aria-label="Document type"
            >
              {DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>

            {SUB_TYPES.map((s) => {
              const on = subTypes.includes(s)
              return (
                <button
                  key={s} type="button" onClick={() => toggleSubType(s)}
                  aria-pressed={on}
                  className={clsx(
                    'h-9 px-3 rounded-xl text-xs font-medium transition-all duration-200',
                    on
                      ? 'bg-white text-ink'
                      : 'bg-white/[0.06] text-white/70 ring-1 ring-inset'
                        + ' ring-white/10 hover:bg-white/[0.12] hover:text-white',
                  )}
                >
                  {s}
                </button>
              )
            })}

            {(subTypes.length > 0 || docType) && (
              <button
                type="button"
                onClick={() => { setSubTypes([]); setDocType('') }}
                className="h-9 px-3 rounded-xl text-xs font-medium text-white/50
                           hover:text-white hover:bg-white/10 transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>

          {!projectId && (
            <p className="mt-3 text-xs text-white/50">
              Pick a project to search — retrieval is always scoped to one
              contract.
            </p>
          )}
        </div>
      </motion.form>

      {/* ------------------------------------------------ suggestions ------ */}
      {/*
        Shown only before the first search. Once there are results on screen
        these would be competing with the answer, which is the moment a
        suggestion stops being helpful.
      */}
      {results === null && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="grid gap-5 lg:grid-cols-2"
        >
          <section className="card p-6">
            <p className="section-title flex items-center gap-1.5 mb-4">
              <Lightbulb className="w-3 h-3 text-amber-500" />
              Try asking
            </p>
            <div className="space-y-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQuery(s)}
                  className="group w-full flex items-center gap-3 px-3 py-2.5
                             rounded-xl text-left hover:bg-brand-50/60
                             transition-colors"
                >
                  <Search className="w-3.5 h-3.5 text-ink-subtle shrink-0
                                     group-hover:text-brand-600 transition-colors" />
                  <span className="text-sm text-slate-700 group-hover:text-ink
                                   flex-1 min-w-0">
                    {s}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-ink-subtle shrink-0
                                           opacity-0 group-hover:opacity-100
                                           transition-opacity" />
                </button>
              ))}
            </div>
          </section>

          <section className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <p className="section-title flex items-center gap-1.5">
                <History className="w-3 h-3" /> Recent searches
              </p>
              {recent.length > 0 && (
                <button
                  onClick={clearRecent}
                  className="text-2xs font-semibold text-ink-subtle
                             hover:text-ink transition-colors"
                >
                  Clear
                </button>
              )}
            </div>

            {recent.length === 0 ? (
              <div className="py-8 text-center">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-ink-subtle
                                grid place-items-center mx-auto mb-3">
                  <History className="w-4 h-4" />
                </div>
                <p className="text-sm text-ink-muted">
                  Your recent questions will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {recent.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuery(s)}
                    className="group w-full flex items-center gap-3 px-3 py-2.5
                               rounded-xl text-left hover:bg-slate-50
                               transition-colors"
                  >
                    <History className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                    <span className="text-sm text-slate-700 flex-1 min-w-0 truncate">
                      {s}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </motion.div>
      )}

      {results !== null && (
        // Dim while a new request is in flight so the header on screen is never
        // read as the answer to the query being typed.
        <div className={`card overflow-hidden transition-opacity ${
          run.isPending ? 'opacity-50' : ''}`}>
          <div className="px-6 py-3.5 border-b hairline border-b-[1px] bg-slate-50/70
                          flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {results.mode === 'browse'
                ? `${resultCount} document${resultCount === 1 ? '' : 's'} in `
                : `${resultCount} matching passage${resultCount === 1 ? '' : 's'} in `}
              <span className="font-medium text-slate-800">
                {selectedProject?.abbreviated_title}
              </span>
            </p>
            {selectedProject && (
              <Link
                to={`/projects/${selectedProject.id}?tab=documents`}
                className="text-xs text-brand-700 hover:underline"
              >
                Open project
              </Link>
            )}
          </div>

          {resultCount === 0 ? (
            <EmptyState
              icon={<FileSearch className="w-6 h-6" />}
              title={results.mode === 'browse'
                ? 'No documents in this project'
                : 'No matching passages'}
              description={results.mode === 'browse'
                ? 'Upload contract documents to the project, or relax the type filters.'
                : 'Only documents ticked as “Save in vector DB” are searchable. Clear the search box to list every document instead.'}
            />
          ) : results.mode === 'browse' ? (
            <motion.div
              variants={STAGGER} initial="hidden" animate="visible"
              className="divide-y divide-slate-100"
            >
              {results.documents.map((doc) => (
                <motion.div
                  key={doc.id}
                  variants={STAGGER_ITEM}
                  className="group p-5 hover:bg-slate-50/70 transition-colors
                             flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{doc.title}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      {doc.sub_type && (
                        <span className="badge bg-brand-100 text-brand-700">
                          {doc.sub_type}
                        </span>
                      )}
                      <VectorBadge
                        status={doc.vector_status} error={doc.vector_error}
                      />
                      {doc.folder_name && (
                        <span className="text-xs text-slate-400">
                          {doc.folder_name}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5">
                      {doc.original_filename} · {fmtBytes(doc.file_size)} ·
                      uploaded {fmtDate(doc.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() => openDocument(doc.id)}
                      title="Preview"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() => openDocument(doc.id, true)}
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div
              variants={STAGGER} initial="hidden" animate="visible"
              className="divide-y divide-slate-100"
            >
              {results.hits.map((hit) => (
                <motion.div
                  key={hit.id} variants={STAGGER_ITEM}
                  className="group p-5 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {hit.title ?? hit.file_name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {hit.sub_type && (
                          <span className="badge bg-brand-100 text-brand-700">
                            {hit.sub_type}
                          </span>
                        )}
                        {hit.page != null && (
                          <span className="badge bg-slate-100 text-slate-600"
                                title="The page of the PDF this passage is on">
                            Page {hit.page}
                          </span>
                        )}
                        {hit.folder_path && (
                          <span className="text-xs text-slate-400">
                            {hit.folder_path}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="badge bg-slate-100 text-slate-600">
                        {(hit.score * 100).toFixed(0)}% match
                      </span>
                      {hit.document_id && (
                        <button
                          className="btn-ghost btn-sm"
                          onClick={() => openDocument(hit.document_id!, false,
                                                     hit.page)}
                          title={hit.page != null
                            ? `Open the source document at page ${hit.page}`
                            : 'Open the source document'}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {hit.text && (
                    <p className="text-sm text-slate-600 mt-3 leading-relaxed
                                  line-clamp-4">
                      {hit.text}
                    </p>
                  )}
                </motion.div>
              ))}
            </motion.div>
          )}
        </div>
      )}
    </div>
  )
}
