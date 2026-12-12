import { useQuery } from '@tanstack/react-query'
import { BarChart3 } from 'lucide-react'
import { documentApi } from '@/api/endpoints'
import { Modal, Spinner } from '@/components/ui'
import type { ProjectDocument } from '@/types'

/**
 * The charts and pictures the AI read from a document, as the data that was
 * saved and indexed — so the figures behind an answer can be checked against
 * the page they came from.
 */
export default function DocumentVisualsDialog({
  doc, onClose, onOpenPage,
}: {
  doc: ProjectDocument | null
  onClose: () => void
  /** Open the file at a page, when the preview supports it. */
  onOpenPage?: (doc: ProjectDocument, page: number) => void
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['document-visuals', doc?.id],
    queryFn: () => documentApi.visuals(doc!.id),
    enabled: Boolean(doc),
  })

  return (
    <Modal
      open={Boolean(doc)} onClose={onClose} size="lg"
      title={`Images & graphs — ${doc?.title ?? ''}`}
      description={doc?.visual_note ?? undefined}
      footer={<button className="btn-primary" onClick={onClose}>Close</button>}
    >
      {isLoading ? (
        <div className="py-12 grid place-items-center"><Spinner className="w-6 h-6" /></div>
      ) : !data || data.length === 0 ? (
        <div className="py-10 flex flex-col items-center text-center gap-2 text-ink-muted">
          <BarChart3 className="w-6 h-6" />
          <p className="text-sm">
            {doc?.vector_status === 'PENDING' || doc?.vector_status === 'PROCESSING'
              ? 'Still being read — check back once indexing finishes.'
              : 'No charts or pictures were read from this document.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((v) => (
            <section key={v.id}
                     className="rounded-2xl ring-1 ring-slate-900/[0.06] p-4 space-y-3">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {v.title || 'Untitled'}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {[v.kind, v.chart_type,
                      v.x_axis && `x: ${v.x_axis}`, v.y_axis && `y: ${v.y_axis}`]
                      .filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {v.rows.length > 0 && (
                    <span className={`badge ${v.values_estimated
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-emerald-50 text-emerald-700'}`}
                      title={v.values_estimated
                        ? 'Read off the drawing against its axis'
                        : 'Printed on the chart and copied exactly'}>
                      {v.values_estimated ? 'Approximate values' : 'Exact values'}
                    </span>
                  )}
                  {v.page_number != null && (
                    onOpenPage && doc ? (
                      <button className="btn-ghost btn-xs"
                              onClick={() => onOpenPage(doc, v.page_number!)}>
                        Page {v.page_number}
                      </button>
                    ) : (
                      <span className="chip !text-2xs">Page {v.page_number}</span>
                    )
                  )}
                </div>
              </header>

              {v.rows.length > 0 && (
                <div className="table-wrap rounded-lg ring-1 ring-slate-900/[0.05]">
                  <table className="w-full">
                    {v.columns.length > 0 && (
                      <thead>
                        <tr>{v.columns.map((c, i) => <th key={i} className="th">{c}</th>)}</tr>
                      </thead>
                    )}
                    <tbody className="divide-y divide-slate-100">
                      {v.rows.map((row, i) => (
                        <tr key={i}>
                          {row.map((cell, j) => (
                            <td key={j} className={`td text-sm ${j > 0 ? 'tabular-nums' : ''}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {v.summary && <p className="text-sm text-slate-700">{v.summary}</p>}
            </section>
          ))}
        </div>
      )}
    </Modal>
  )
}
