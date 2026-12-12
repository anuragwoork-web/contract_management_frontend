import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import toast from 'react-hot-toast'
import { documentApi } from '@/api/endpoints'
import { Field, Modal, Spinner } from '@/components/ui'
import { MEDIUM_OPTIONS, fmtBytes, fmtDate, toDateInput } from '@/utils/format'
import type { FolderNode, ProjectDocument } from '@/types'

/**
 * Edit everything recorded about a filed document — the same fields the
 * upload asked for, plus a description. The file itself is not replaced here.
 *
 * Saving never re-indexes: the server writes whatever changed onto the
 * already-indexed chunks in place. Only ticking the vector box on a document
 * that is not indexed yet indexes it; unticking removes it from search.
 */
export default function EditDocumentDialog({
  doc, projectId, folders, onClose,
}: {
  doc: ProjectDocument | null
  projectId: number
  folders: FolderNode[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [folderId, setFolderId] = useState<number | ''>('')
  const [subType, setSubType] = useState('')
  const [medium, setMedium] = useState('PORTAL')
  const [mediumReference, setMediumReference] = useState('')
  const [letterRef, setLetterRef] = useState('')
  const [receivedDate, setReceivedDate] = useState('')
  const [description, setDescription] = useState('')
  const [saveToVector, setSaveToVector] = useState(true)

  // Load the document each time the dialog opens on one.
  useEffect(() => {
    if (!doc) return
    setTitle(doc.title)
    setFolderId(doc.folder_id ?? '')
    setSubType(doc.sub_type ?? '')
    setMedium(doc.medium)
    setMediumReference(doc.medium_reference ?? '')
    setLetterRef(doc.letter_ref_no ?? '')
    setReceivedDate(toDateInput(doc.received_date))
    setDescription(doc.description ?? '')
    setSaveToVector(doc.save_to_vector)
  }, [doc])

  const flat: { id: number; label: string }[] = []
  const walk = (nodes: FolderNode[], depth: number) => {
    nodes.forEach((n) => {
      flat.push({ id: n.id, label: `${'  '.repeat(depth)}${n.name}` })
      walk(n.children, depth + 1)
    })
  }
  walk(folders, 0)

  const save = useMutation({
    mutationFn: () => documentApi.update(doc!.id, {
      title: title.trim(),
      // A document already in a folder can be moved, not taken out of one.
      ...(folderId !== '' ? { folder_id: Number(folderId) } : {}),
      sub_type: subType.trim() || null,
      medium,
      medium_reference: mediumReference.trim() || null,
      letter_ref_no: letterRef.trim() || null,
      received_date: receivedDate || null,
      description: description.trim() || null,
      save_to_vector: saveToVector,
    }),
    onSuccess(updated) {
      queryClient.invalidateQueries({ queryKey: ['documents', projectId] })
      queryClient.invalidateQueries({ queryKey: ['folders', projectId] })
      toast.success(
        updated.vector_status === 'PENDING'
          ? 'Document updated — indexing into the vector database'
          : 'Document updated',
      )
      onClose()
    },
  })

  return (
    <Modal
      open={Boolean(doc)}
      onClose={() => { if (!save.isPending) onClose() }}
      title="Edit document"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}
                  disabled={save.isPending}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!title.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending && <Spinner className="w-4 h-4" />}Save
          </button>
        </>
      }
    >
      {doc && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-50
                          text-sm text-slate-600">
            <FileText className="w-4 h-4 text-ink-subtle shrink-0" />
            <span className="truncate flex-1" title={doc.original_filename}>
              {doc.original_filename}
            </span>
            <span className="text-xs text-ink-muted whitespace-nowrap">
              {fmtBytes(doc.file_size)} · uploaded {fmtDate(doc.created_at)}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Document name" required
                   hint="Shown in the listing; the file keeps its own name">
              <input
                className="input" value={title} autoFocus
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>

            <Field label="Folder">
              <select
                className="input" value={folderId}
                onChange={(e) =>
                  setFolderId(e.target.value === '' ? '' : Number(e.target.value))}
              >
                {doc.folder_id == null && <option value="">Other Documents</option>}
                {flat.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </Field>

            <Field label="Sub type">
              <input
                className="input" value={subType}
                onChange={(e) => setSubType(e.target.value)}
                placeholder="e.g. LOA"
              />
            </Field>

            <Field label="Received via" hint="How the document reached us">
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
                placeholder="Mail subject, speed post no., sender…"
              />
            </Field>

            <Field label="Drawaing/Doc/Letter No.">
              <input
                className="input" value={letterRef}
                onChange={(e) => setLetterRef(e.target.value)}
              />
            </Field>

            <Field label="Received date">
              <input
                type="date" className="input" value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
              />
            </Field>

            <Field label="Description" className="sm:col-span-2">
              <textarea
                className="input" rows={3} value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-slate-300 text-brand-600
                         focus:ring-brand-500"
              checked={saveToVector}
              onChange={(e) => setSaveToVector(e.target.checked)}
            />
            <span className="text-sm text-slate-700">
              Save in vector DB
              <span className="text-ink-subtle ml-1 text-xs">
                {doc.save_to_vector && !saveToVector
                  ? '(unticking removes it from search and AI answers)'
                  : '(searchable, and usable as an AI reference)'}
              </span>
            </span>
          </label>
        </div>
      )}
    </Modal>
  )
}
