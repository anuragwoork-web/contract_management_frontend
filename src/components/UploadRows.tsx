import { Paperclip, Plus, Trash2 } from 'lucide-react'
import { MEDIUM_OPTIONS } from '@/utils/format'
import { fmtBytes } from '@/utils/format'

export interface UploadRow {
  key: string
  title: string
  file: File | null
  saveToVector: boolean
  medium: string
  mediumReference: string
}

export function newRow(overrides: Partial<UploadRow> = {}): UploadRow {
  return {
    key: crypto.randomUUID(),
    title: '',
    file: null,
    saveToVector: true,
    medium: 'PORTAL',
    mediumReference: '',
    ...overrides,
  }
}

/**
 * Section 2 of the contractor form: an "Add more" list where every row carries
 * a file name text box, a file picker and the "is saved in vector db" checkbox.
 */
export function UploadRowList({
  rows, onChange, accept, showMedium = false,
}: {
  rows: UploadRow[]
  onChange: (rows: UploadRow[]) => void
  accept?: string
  showMedium?: boolean
}) {
  function update(key: string, patch: Partial<UploadRow>) {
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function remove(key: string) {
    onChange(rows.filter((r) => r.key !== key))
  }

  return (
    <div className="space-y-3">
      {rows.map((row, index) => (
        <div
          key={row.key}
          className="rounded-lg hairline border bg-slate-50/60 p-3"
        >
          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-white hairline border
                             grid place-items-center text-xs font-medium
                             text-ink-muted shrink-0 mt-1.5">
              {index + 1}
            </span>

            <div className="flex-1 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label !text-xs">Document name</label>
                <input
                  className="input"
                  placeholder="e.g. Contract Agreement Volume II"
                  value={row.title}
                  onChange={(e) => update(row.key, { title: e.target.value })}
                />
              </div>

              <div>
                <label className="label !text-xs">File</label>
                <label
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border
                             border-dashed border-slate-300 bg-white cursor-pointer
                             hover:border-brand-400 text-sm"
                >
                  <Paperclip className="w-4 h-4 text-ink-subtle shrink-0" />
                  <span className="truncate flex-1 text-slate-600">
                    {row.file
                      ? `${row.file.name} · ${fmtBytes(row.file.size)}`
                      : 'Choose a file…'}
                  </span>
                  <input
                    type="file"
                    accept={accept}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null
                      update(row.key, {
                        file,
                        // Default the label to the file name so the row is
                        // usable without extra typing.
                        title: row.title || (file?.name ?? ''),
                      })
                    }}
                  />
                </label>
              </div>

              {showMedium && (
                <>
                  <div>
                    <label className="label !text-xs">Received via</label>
                    <select
                      className="input"
                      value={row.medium}
                      onChange={(e) => update(row.key, { medium: e.target.value })}
                    >
                      {MEDIUM_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label !text-xs">Reference</label>
                    <input
                      className="input"
                      placeholder="Mail subject, speed post no., sender…"
                      value={row.mediumReference}
                      onChange={(e) =>
                        update(row.key, { mediumReference: e.target.value })}
                    />
                  </div>
                </>
              )}

              <label className="flex items-center gap-2 sm:col-span-2 cursor-pointer
                                select-none">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded border-slate-300 text-brand-600
                             focus:ring-brand-500"
                  checked={row.saveToVector}
                  onChange={(e) =>
                    update(row.key, { saveToVector: e.target.checked })}
                />
                <span className="text-sm text-slate-700">
                  Save in vector DB
                  <span className="text-ink-subtle ml-1 text-xs">
                    (makes this document semantically searchable and usable as an
                    AI reference)
                  </span>
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => remove(row.key)}
              className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50 shrink-0 mt-1"
              aria-label="Remove this row"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...rows, newRow()])}
        className="btn-secondary w-full border-dashed"
      >
        <Plus className="w-4 h-4" /> Add more
      </button>
    </div>
  )
}
