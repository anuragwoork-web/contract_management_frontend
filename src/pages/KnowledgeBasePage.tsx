import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, BookOpen, Download, Eye, FileText, Loader2, Pencil, Plus,
  RefreshCw, Search, Settings2, Trash2, Upload,
} from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import {
  knowledgeApi, openKnowledgeDocument,
} from '@/api/endpoints'
import {
  ConfirmDialog, EmptyState, Field, Modal, PageHeader, PageLoader, Spinner,
} from '@/components/ui'
import FilePreview, { canPreview } from '@/components/FilePreview'
import { usePermission } from '@/store/auth'
import { fmtDate } from '@/utils/format'
import type {
  KnowledgeDocument, KnowledgeHit, KnowledgeSector,
} from '@/types'

/**
 * The sector knowledge base.
 *
 * Reference material — specifications, codes, standard drawings, manuals —
 * that belongs to a sector rather than to any one contract. Two things happen
 * on this screen: the library is browsed and added to, and its *contents* are
 * searched, which is the part that earns the upload. Each sector's documents
 * are held in one vector collection, so a search reads exactly one sector
 * unless asked for all of them.
 *
 * Uploading is the super administrator's; everyone else reads.
 */

function bytes(n: number): string {
  if (!n) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/** Whether a document can be found by searching its contents, and why not. */
function IndexState({ doc }: { doc: KnowledgeDocument }) {
  if (doc.vector_status === 'INDEXED') {
    const scanned = doc.ocr_pages ?? 0
    return (
      <span className="badge badge-dot bg-emerald-50 text-emerald-700
                       ring-1 ring-inset ring-emerald-600/15"
            title={doc.vector_error
              ?? (scanned ? `${scanned} scanned page${scanned === 1 ? '' : 's'} read by OCR`
                          : undefined)}>
        Searchable · {doc.chunk_count} passage{doc.chunk_count === 1 ? '' : 's'}
        {scanned > 0 && ` · ${scanned} scanned`}
        {doc.vector_error && ' · partly'}
      </span>
    )
  }
  if (doc.vector_status === 'FAILED') {
    return (
      <span className="badge bg-rose-50 text-rose-700 ring-1 ring-inset
                       ring-rose-600/15"
            title={doc.vector_error ?? undefined}>
        Not searchable
      </span>
    )
  }
  return (
    <span className="badge bg-slate-100 text-slate-600 inline-flex items-center gap-1">
      <Loader2 className="w-3 h-3 animate-spin" />Reading it
    </span>
  )
}

export default function KnowledgeBasePage() {
  const { can } = usePermission()
  const canManage = can('knowledge.manage')
  const queryClient = useQueryClient()

  const [sectorId, setSectorId] = useState<number | null>(null)
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  // The sector "Manage kinds" opens on when reached from the upload dialog.
  const [manageSectorId, setManageSectorId] = useState<number | null>(null)
  const [term, setTerm] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [deleting, setDeleting] = useState<KnowledgeDocument | null>(null)
  const [preview, setPreview] = useState<{
    id: number; url: string; title: string; fileName: string
    mime?: string | null; page?: number | null
  } | null>(null)

  const { data: sectors, isLoading: loadingSectors } = useQuery({
    queryKey: ['knowledge-sectors'],
    queryFn: () => knowledgeApi.sectors(),
  })

  // Each sector has its own kinds, so they are only listed once one is picked.
  const { data: categories } = useQuery({
    queryKey: ['knowledge-categories', sectorId],
    queryFn: () => knowledgeApi.categories({ sector_id: sectorId! }),
    enabled: sectorId !== null,
  })

  function pickSector(id: number | null) {
    setSectorId(id)
    // A kind belongs to one sector; it means nothing in another.
    setCategoryId(null)
  }

  const { data: documents, isFetching } = useQuery({
    queryKey: ['knowledge-docs', sectorId, categoryId],
    queryFn: () => knowledgeApi.list({
      ...(sectorId ? { sector_id: sectorId } : {}),
      ...(categoryId ? { category_id: categoryId } : {}),
    }),
  })

  // The content search is its own query, run on submit rather than on every
  // keystroke: each one is an embedding call and a vector read.
  const { data: hits, isFetching: searching } = useQuery({
    queryKey: ['knowledge-search', submitted, sectorId, categoryId],
    queryFn: () => knowledgeApi.search({
      query: submitted, sector_id: sectorId, category_id: categoryId,
      limit: 20 }),
    enabled: submitted.trim().length > 1,
  })

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['knowledge-docs'] })
    queryClient.invalidateQueries({ queryKey: ['knowledge-sectors'] })
    queryClient.invalidateQueries({ queryKey: ['knowledge-categories'] })
    queryClient.invalidateQueries({ queryKey: ['knowledge-search'] })
  }

  const remove = useMutation({
    mutationFn: (id: number) => knowledgeApi.remove(id),
    onSuccess(result) {
      toast.success(result.detail)
      setDeleting(null)
      refresh()
    },
  })

  const reindex = useMutation({
    mutationFn: (id: number) => knowledgeApi.reindex(id),
    onSuccess() {
      toast.success('Reading the document again')
      setTimeout(refresh, 1500)
    },
  })

  /**
   * Show a document in the preview — at the page a search hit came from, when
   * there is one. A file the browser cannot show is downloaded instead.
   */
  async function open(doc: KnowledgeDocument | KnowledgeHit, download = false) {
    const isHit = 'document_id' in doc
    const id = isHit ? doc.document_id : doc.id
    const fileName = isHit ? doc.file_name : doc.original_filename
    const mime = isHit ? null : doc.mime_type
    if (!download && !canPreview(fileName, mime)) download = true
    try {
      const { url, filename } = await openKnowledgeDocument(id, download)
      if (download) {
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      } else {
        setPreview({ id, url, title: doc.title, fileName, mime,
                     page: isHit ? doc.page : null })
      }
    } catch {
      toast.error('That file could not be opened')
    }
  }

  function closePreview() {
    if (preview) URL.revokeObjectURL(preview.url)
    setPreview(null)
  }

  const current = useMemo(
    () => sectors?.find((s) => s.sector_id === sectorId) ?? null,
    [sectors, sectorId])
  const total = useMemo(
    () => (sectors ?? []).reduce((sum, s) => sum + s.document_count, 0),
    [sectors])

  function onSearch(e: FormEvent) {
    e.preventDefault()
    setSubmitted(term)
  }

  if (loadingSectors) return <PageLoader label="Loading the knowledge base" />

  return (
    <div>
      <PageHeader
        eyebrow="Reference"
        title="Knowledge Base"
        subtitle="Specifications, codes and manuals held per sector, and
                  searchable by what is inside them."
        actions={canManage ? (
          <button className="btn-primary" onClick={() => setUploadOpen(true)}>
            <Upload className="w-4 h-4" />Upload document
          </button>
        ) : undefined}
      />

      {/* Sector picker. Each is its own collection, so this also decides what
          a search reads. */}
      <div className="flex flex-wrap gap-2 mb-5">
        <button
          onClick={() => pickSector(null)}
          className={clsx('chip', sectorId === null && 'chip-active')}
        >
          Every sector
          <span className="ml-1.5 text-ink-subtle tabular-nums">{total}</span>
        </button>
        {(sectors ?? []).map((s) => (
          <button
            key={s.sector_id}
            onClick={() => pickSector(s.sector_id)}
            className={clsx('chip inline-flex items-center gap-1.5',
                            sectorId === s.sector_id && 'chip-active')}
          >
            <span className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: s.color }} />
            {s.sector_name}
            <span className="text-ink-subtle tabular-nums">{s.document_count}</span>
          </button>
        ))}
      </div>

      {/* What kind of material. Its own row, because it narrows within the
          sector rather than replacing it — and each sector has its own kinds,
          so the row waits for a sector to be picked. */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {sectorId === null ? (
          <p className="text-xs text-ink-muted">
            Each sector has its own document kinds — pick a sector to filter by kind.
          </p>
        ) : (
          <button
            onClick={() => setCategoryId(null)}
            className={clsx('chip', categoryId === null && 'chip-active')}
          >
            Every kind
          </button>
        )}
        {sectorId !== null && (categories ?? []).map((c) => (
          <button
            key={c.id}
            title={c.description ?? undefined}
            onClick={() => setCategoryId(c.id)}
            className={clsx('chip', categoryId === c.id && 'chip-active')}
          >
            {c.name}
            <span className="text-ink-subtle tabular-nums">
              {c.document_count}
            </span>
          </button>
        ))}
        {canManage && (
          <button className="btn-ghost btn-sm text-ink-muted"
                  onClick={() => setCategoriesOpen(true)}>
            <Settings2 className="w-3.5 h-3.5" />Manage
          </button>
        )}
      </div>

      {/* ------------------------------------------------ content search */}
      <form onSubmit={onSearch} className="card p-4 mb-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2
                               text-ink-subtle" />
            <input
              className="input pl-9"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={current
                ? `Search inside the ${current.sector_name} knowledge base`
                : 'Search inside every sector’s knowledge base'}
            />
          </div>
          <button className="btn-primary shrink-0" disabled={term.trim().length < 2}>
            {searching ? <Spinner className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            Search contents
          </button>
          {submitted && (
            <button type="button" className="btn-secondary shrink-0"
                    onClick={() => { setTerm(''); setSubmitted('') }}>
              Clear
            </button>
          )}
        </div>
        {current && (
          <p className="hint mt-2">
            Reading {current.indexed_count} of {current.document_count} document
            {current.document_count === 1 ? '' : 's'} in {current.sector_name}.
            {current.indexed_count < current.document_count
              && ' The rest have no text to read — usually scans.'}
          </p>
        )}
      </form>

      {/* Results replace the shelf while a search is on screen. */}
      {submitted.trim().length > 1 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="section-title">
              {searching ? 'Searching…'
                : `${hits?.length ?? 0} passage${hits?.length === 1 ? '' : 's'} `
                  + `matching “${submitted}”`}
            </p>
          </div>

          {!searching && (hits?.length ?? 0) === 0 && (
            <div className="card">
              <EmptyState
                icon={<Search className="w-6 h-6" />}
                title="Nothing matched"
                description="No passage in this sector's documents is close
                             enough to that. Try the words the document itself
                             would use."
              />
            </div>
          )}

          {(hits ?? []).map((hit, i) => (
            <article key={`${hit.document_id}-${hit.chunk_index}-${i}`}
                     className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <button
                    className="font-medium text-ink hover:text-brand-700 text-left"
                    onClick={() => open(hit)}
                  >
                    {hit.title}
                  </button>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {hit.sector_name}
                    {hit.category_name ? ` · ${hit.category_name}` : ''}
                    {' · '}{hit.file_name}
                    {hit.page ? ` · page ${hit.page}` : ''}
                  </p>
                </div>
                <span className="badge bg-slate-100 text-slate-600 shrink-0
                                 tabular-nums">
                  {Math.round(hit.score * 100)}%
                </span>
              </div>
              <p className="text-sm text-ink-muted mt-2.5 leading-relaxed
                            whitespace-pre-wrap line-clamp-6">
                {hit.text}
              </p>
            </article>
          ))}
        </div>
      ) : (
        /* -------------------------------------------------- the shelf */
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b hairline border-b-[1px]
                          flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-ink-muted" />
            <h2 className="font-semibold text-ink">
              {current ? `${current.sector_name} documents` : 'All documents'}
            </h2>
            {isFetching && <Spinner className="w-3.5 h-3.5 text-ink-subtle" />}
          </div>

          {(documents?.length ?? 0) === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="Nothing here yet"
              description={canManage
                ? 'Upload the specifications, codes and manuals this sector is '
                  + 'run against. Every one of them becomes searchable by its '
                  + 'contents.'
                : 'No reference material has been uploaded for this sector yet.'}
              action={canManage ? (
                <button className="btn-primary" onClick={() => setUploadOpen(true)}>
                  <Upload className="w-4 h-4" />Upload document
                </button>
              ) : undefined}
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="th">Document</th>
                    <th className="th w-44">Kind</th>
                    {!current && <th className="th w-32">Sector</th>}
                    <th className="th w-44">Searchable</th>
                    <th className="th w-24 text-right">Size</th>
                    <th className="th w-32">Added</th>
                    <th className="th w-28" />
                  </tr>
                </thead>
                <tbody>
                  {(documents ?? []).map((doc) => (
                    <tr key={doc.id} className="row-hover">
                      <td className="td td-primary">
                        <button className="text-left hover:text-brand-700"
                                onClick={() => open(doc)}>
                          {doc.title}
                        </button>
                        <span className="td-sub">
                          {doc.original_filename}
                          {doc.tags ? ` · ${doc.tags}` : ''}
                        </span>
                        {doc.vector_status === 'FAILED' && doc.vector_error && (
                          <span className="td-sub text-rose-600 flex items-start
                                           gap-1 mt-0.5">
                            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                            {doc.vector_error}
                          </span>
                        )}
                      </td>
                      <td className="td">
                        {doc.category_name
                          ? <span className="badge bg-slate-100 text-slate-700">
                              {doc.category_name}
                            </span>
                          : <span className="text-xs text-ink-subtle">
                              Uncategorised
                            </span>}
                      </td>
                      {!current && (
                        <td className="td text-xs text-ink-muted">
                          {doc.sector_name}
                        </td>
                      )}
                      <td className="td"><IndexState doc={doc} /></td>
                      <td className="td text-right tabular-nums text-xs">
                        {bytes(doc.file_size)}
                      </td>
                      <td className="td text-xs text-ink-muted">
                        {doc.created_at ? fmtDate(doc.created_at) : '—'}
                      </td>
                      <td className="td text-right whitespace-nowrap">
                        {canPreview(doc.original_filename, doc.mime_type) && (
                          <button className="btn-ghost btn-sm" title="Preview"
                                  onClick={() => open(doc)}>
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button className="btn-ghost btn-sm" title="Download"
                                onClick={() => open(doc, true)}>
                          <Download className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              className="btn-ghost btn-sm"
                              title="Read it again"
                              onClick={() => reindex.mutate(doc.id)}
                            >
                              <RefreshCw className="w-4 h-4" />
                            </button>
                            <button
                              className="btn-ghost btn-sm text-rose-600"
                              title="Remove from the knowledge base"
                              onClick={() => setDeleting(doc)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {canManage && (
        <>
          <UploadDialog
            open={uploadOpen}
            sectors={sectors ?? []}
            defaultSectorId={sectorId}
            defaultCategoryId={categoryId}
            onClose={() => setUploadOpen(false)}
            onUploaded={refresh}
            onManageCategories={(forSector) => {
              setUploadOpen(false)
              setManageSectorId(forSector)
              setCategoriesOpen(true)
            }}
          />
          <CategoryDialog
            open={categoriesOpen}
            sectors={sectors ?? []}
            defaultSectorId={manageSectorId ?? sectorId}
            onClose={() => { setCategoriesOpen(false); setManageSectorId(null) }}
            onChanged={refresh}
          />
        </>
      )}

      {/* In-page viewer: PDFs (at the matched page), images, text, maps. */}
      <Modal
        open={Boolean(preview)}
        onClose={closePreview}
        title={preview?.title ?? ''}
        description={preview
          ? preview.fileName + (preview.page ? ` · page ${preview.page}` : '')
          : undefined}
        size="xl"
        footer={
          <button className="btn-secondary"
                  onClick={() => preview && open(
                    { id: preview.id, title: preview.title,
                      original_filename: preview.fileName } as KnowledgeDocument,
                    true)}>
            <Download className="w-4 h-4" /> Download
          </button>
        }
      >
        {preview && (
          <FilePreview url={preview.url} fileName={preview.fileName}
                       mime={preview.mime} title={preview.title}
                       page={preview.page} />
        )}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Remove this document?"
        message={`"${deleting?.title ?? ''}" will be deleted from the knowledge `
          + 'base, from storage and from the sector’s search index. '
          + 'Contracts are not affected.'}
        confirmLabel="Remove"
        busy={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  )
}

/** Upload: pick the sector, name it, and let the reading happen afterwards. */
function UploadDialog({
  open, sectors, defaultSectorId, defaultCategoryId, onClose,
  onUploaded, onManageCategories,
}: {
  open: boolean
  sectors: KnowledgeSector[]
  defaultSectorId: number | null
  defaultCategoryId: number | null
  onClose: () => void
  onUploaded: () => void
  onManageCategories: (sectorId: number | null) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [sectorId, setSectorId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState('')

  // Start from whatever the page is filtered to, each time it opens.
  useEffect(() => {
    if (!open) return
    setSectorId(defaultSectorId)
    setCategoryId(defaultCategoryId)
  }, [open, defaultSectorId, defaultCategoryId])

  // The kinds on offer are the chosen sector's own.
  const { data: categories = [] } = useQuery({
    queryKey: ['knowledge-categories', sectorId],
    queryFn: () => knowledgeApi.categories({ sector_id: sectorId! }),
    enabled: open && sectorId !== null,
  })

  const upload = useMutation({
    mutationFn: () => knowledgeApi.upload({
      file: file!,
      sector_id: sectorId!,
      category_id: categoryId!,
      title: title.trim() || undefined,
      description: description.trim() || undefined,
      tags: tags.trim() || undefined,
    }),
    onSuccess(doc) {
      toast.success(`"${doc.title}" uploaded — it is being read now`)
      setFile(null); setTitle(''); setDescription(''); setTags('')
      onClose()
      onUploaded()
    },
  })

  const chosen = sectorId
  const chosenCategory = categories.some((c) => c.id === categoryId)
    ? categoryId : null
  const sector = sectors.find((s) => s.sector_id === chosen)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload to the knowledge base"
      description="This document becomes reference material for one sector, and
                   every contract in it can be searched against."
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}
                  disabled={upload.isPending}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!file || !chosen || !chosenCategory || upload.isPending}
            onClick={() => upload.mutate()}
          >
            {upload.isPending ? <Spinner className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
            {upload.isPending ? 'Uploading…' : 'Upload'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Sector" required
               hint="Its documents are held and searched together.">
          <select
            className="input select"
            value={chosen ?? ''}
            onChange={(e) => {
              setSectorId(Number(e.target.value) || null)
              setCategoryId(null)
            }}
          >
            <option value="">Choose a sector…</option>
            {sectors.map((s) => (
              <option key={s.sector_id} value={s.sector_id}>{s.sector_name}</option>
            ))}
          </select>
        </Field>

        <Field
          label="What kind of document" required
          hint={sector
            ? `${sector.sector_name}'s own document kinds.`
            : 'Each sector has its own kinds — choose the sector first.'}
        >
          <select
            className="input select"
            value={chosenCategory ?? ''}
            disabled={chosen === null}
            onChange={(e) => setCategoryId(Number(e.target.value) || null)}
          >
            <option value="">
              {chosen === null ? 'Choose a sector first…' : 'Choose a kind…'}
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {chosen !== null && categories.length === 0 && (
            <button type="button" className="btn-ghost btn-sm mt-1.5"
                    onClick={() => onManageCategories(chosen)}>
              <Plus className="w-3.5 h-3.5" />Add the first kind
            </button>
          )}
        </Field>

        <Field label="File" required
               hint="PDF, Word, Excel or text. A scan with no text layer can be
                     stored and downloaded, but never searched.">
          <input
            type="file"
            className="input file:mr-3 file:px-3 file:py-1.5 file:rounded-lg
                       file:border-0 file:bg-brand-50 file:text-brand-700
                       file:text-sm file:font-medium"
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null
              setFile(picked)
              if (picked && !title.trim()) {
                setTitle(picked.name.replace(/\.[^.]+$/, ''))
              }
            }}
          />
        </Field>

        <Field label="Title" hint="What people will look for it by.">
          <input className="input" value={title}
                 onChange={(e) => setTitle(e.target.value)}
                 placeholder="IRS Specification for Steel Girders" />
        </Field>

        <Field label="Tags" hint="Comma separated, searched as words.">
          <input className="input" value={tags}
                 onChange={(e) => setTags(e.target.value)}
                 placeholder="bridges, steel, IRS" />
        </Field>

        <Field label="Description">
          <textarea className="input min-h-[72px]" value={description}
                    onChange={(e) => setDescription(e.target.value)} />
        </Field>

        {sector && (
          <p className="text-xs text-ink-subtle flex items-start gap-1.5">
            <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            {sector.sector_name} holds {sector.document_count} document
            {sector.document_count === 1 ? '' : 's'} in one search collection.
          </p>
        )}
      </div>
    </Modal>
  )
}

/**
 * Managing the kinds of material, one sector at a time.
 *
 * Each sector is seeded with a default set, and from then on its list is the
 * administrator's. Deleting is refused while documents are filed under a
 * kind — the server says how many — so hiding is offered beside it: the
 * documents keep their label and nothing new can be filed there.
 */
function CategoryDialog({
  open, sectors, defaultSectorId, onClose, onChanged,
}: {
  open: boolean
  sectors: KnowledgeSector[]
  defaultSectorId: number | null
  onClose: () => void
  onChanged: () => void
}) {
  const queryClient = useQueryClient()
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null)
  const [sectorId, setSectorId] = useState<number | null>(null)

  // Open on the sector the page is showing, or the first one.
  useEffect(() => {
    if (open) setSectorId(defaultSectorId ?? sectors[0]?.sector_id ?? null)
  }, [open, defaultSectorId, sectors])

  const { data: all, isLoading } = useQuery({
    queryKey: ['knowledge-categories', 'manage', sectorId],
    queryFn: () => knowledgeApi.categories({
      sector_id: sectorId!, include_inactive: true }),
    enabled: open && sectorId !== null,
  })

  function done(message: string) {
    toast.success(message)
    queryClient.invalidateQueries({ queryKey: ['knowledge-categories'] })
    onChanged()
  }

  const add = useMutation({
    mutationFn: () => knowledgeApi.createCategory({
      sector_id: sectorId!, name: newName.trim() }),
    onSuccess() {
      setNewName('')
      done('Category added')
    },
  })

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      knowledgeApi.updateCategory(id, { name }),
    onSuccess() {
      setEditing(null)
      done('Category renamed')
    },
  })

  const toggle = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      knowledgeApi.updateCategory(id, { is_active }),
    onSuccess(category) {
      done(category.is_active
        ? `“${category.name}” is in use again`
        : `“${category.name}” is hidden from new uploads`)
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => knowledgeApi.deleteCategory(id),
    onSuccess(result) {
      done(result.detail)
    },
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Document kinds"
      description="Each sector's knowledge base is filed under its own kinds.
                   Every upload picks one."
      footer={<button className="btn-secondary" onClick={onClose}>Close</button>}
    >
      <Field label="Sector" className="mb-4">
        <select
          className="input select"
          value={sectorId ?? ''}
          onChange={(e) => {
            setSectorId(Number(e.target.value) || null)
            setEditing(null)
          }}
        >
          {sectors.map((s) => (
            <option key={s.sector_id} value={s.sector_id}>{s.sector_name}</option>
          ))}
        </select>
      </Field>
      {sectorId === null ? null : isLoading ? (
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Spinner className="w-4 h-4" />Loading…
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="divide-y divide-slate-100">
            {(all ?? []).map((category) => (
              <li key={category.id} className="py-2.5 flex items-center gap-2">
                {editing?.id === category.id ? (
                  <>
                    <input
                      className="input" value={editing.name} autoFocus
                      onChange={(e) =>
                        setEditing({ ...editing, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && editing.name.trim()) {
                          rename.mutate({ id: editing.id, name: editing.name.trim() })
                        }
                        if (e.key === 'Escape') setEditing(null)
                      }}
                    />
                    <button
                      className="btn-primary btn-sm shrink-0"
                      disabled={!editing.name.trim() || rename.isPending}
                      onClick={() =>
                        rename.mutate({ id: editing.id, name: editing.name.trim() })}
                    >
                      Save
                    </button>
                    <button className="btn-ghost btn-sm shrink-0"
                            onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className={clsx('text-sm font-medium',
                                         category.is_active ? 'text-ink'
                                                            : 'text-ink-subtle')}>
                        {category.name}
                        {!category.is_active && (
                          <span className="badge bg-slate-100 text-slate-600 ml-2">
                            hidden
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {category.document_count} document
                        {category.document_count === 1 ? '' : 's'}
                        {category.description ? ` · ${category.description}` : ''}
                      </p>
                    </div>
                    <button
                      className="btn-ghost btn-sm shrink-0" title="Rename"
                      onClick={() => setEditing({ id: category.id,
                                                  name: category.name })}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      className="btn-ghost btn-sm shrink-0 text-xs"
                      title={category.is_active
                        ? 'Stop new uploads being filed here'
                        : 'Allow uploads here again'}
                      onClick={() => toggle.mutate({
                        id: category.id, is_active: !category.is_active })}
                    >
                      {category.is_active ? 'Hide' : 'Unhide'}
                    </button>
                    <button
                      className="btn-ghost btn-sm shrink-0 text-rose-600"
                      title="Delete this kind"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(category.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>

          <div className="flex items-end gap-2 pt-1">
            <Field label="Add a kind" className="flex-1">
              <input
                className="input" value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newName.trim().length > 1) add.mutate()
                }}
                placeholder="Site Photographs"
              />
            </Field>
            <button
              className="btn-primary shrink-0"
              disabled={newName.trim().length < 2 || add.isPending}
              onClick={() => add.mutate()}
            >
              {add.isPending ? <Spinner className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              Add
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
