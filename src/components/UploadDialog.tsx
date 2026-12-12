import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Paperclip } from 'lucide-react'
import toast from 'react-hot-toast'
import { documentApi } from '@/api/endpoints'
import { Field, Modal, Spinner } from '@/components/ui'
import { MEDIUM_OPTIONS, fmtBytes } from '@/utils/format'
import type { FolderNode } from '@/types'

/**
 * Upload into a specific folder of a project. Used by the admin detail page to
 * file documents arriving by email, post or WhatsApp, with the medium recorded.
 */
export default function UploadDialog({
  open, onClose, projectId, folder, folders,
}: {
  open: boolean
  onClose: () => void
  projectId: number
  folder: FolderNode | null
  folders: FolderNode[]
}) {
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  // Seeded from the selected folder, then kept in step with it below. A bare
  // useState would capture whichever folder happened to be selected the first
  // time this dialog was ever opened and never follow the tree again — the
  // component stays mounted between openings.
  const [folderId, setFolderId] = useState<number | ''>(folder?.id ?? '')
  const [subType, setSubType] = useState('')
  const [saveToVector, setSaveToVector] = useState(true)
  // Permission to send the file's charts and pictures to the AI. Off unless
  // the uploader asks: it costs a model call per figure.
  const [readImages, setReadImages] = useState(false)
  const [medium, setMedium] = useState('PORTAL')
  const [mediumReference, setMediumReference] = useState('')
  const [receivedDate, setReceivedDate] = useState('')
  const [letterRef, setLetterRef] = useState('')
  const [progress, setProgress] = useState(0)

  // Follow the folder the user picked in the tree, every time the dialog
  // opens. Without this, uploading from a leaf folder filed the document
  // wherever the picker was last left.
  useEffect(() => {
    if (open) setFolderId(folder?.id ?? '')
  }, [open, folder?.id])

  // Flatten for the folder picker, indenting to convey depth.
  const flat: { id: number; label: string }[] = []
  const walk = (nodes: FolderNode[], depth: number) => {
    nodes.forEach((n) => {
      flat.push({ id: n.id, label: `${'  '.repeat(depth)}${n.name}` })
      walk(n.children, depth + 1)
    })
  }
  walk(folders, 0)

  function reset() {
    setFile(null); setTitle(''); setSubType(''); setSaveToVector(true)
    setReadImages(false)
    setFolderId(folder?.id ?? '')
    setMedium('PORTAL'); setMediumReference(''); setReceivedDate('')
    setLetterRef(''); setProgress(0)
  }

  const mutation = useMutation({
    async mutationFn() {
      if (!file) throw new Error('Choose a file first')
      return documentApi.upload(projectId, {
        file,
        title: title || file.name,
        folder_id: folderId === '' ? undefined : Number(folderId),
        sub_type: subType || undefined,
        save_to_vector: saveToVector,
        read_images: saveToVector && readImages,
        medium,
        medium_reference: mediumReference || undefined,
        received_date: receivedDate || undefined,
        letter_ref_no: letterRef || undefined,
      }, setProgress)
    },
    onSuccess(doc) {
      queryClient.invalidateQueries({ queryKey: ['documents', projectId] })
      queryClient.invalidateQueries({ queryKey: ['folders', projectId] })
      queryClient.invalidateQueries({ queryKey: ['project', String(projectId)] })
      toast.success(
        doc.save_to_vector
          ? 'Uploaded — indexing into the vector database'
          : 'Uploaded',
      )
      reset()
      onClose()
    },
    onError(err: Error) {
      setProgress(0)
      toast.error(err.message)
    },
  })

  return (
    <Modal
      open={open}
      onClose={() => { if (!mutation.isPending) { reset(); onClose() } }}
      title={folder ? `Upload to “${folder.name}”` : 'Upload document'}
      footer={
        <>
          <button
            className="btn-secondary"
            onClick={() => { reset(); onClose() }}
            disabled={mutation.isPending}
          >
            Cancel
          </button>
          <button
            className="btn-primary"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !file}
          >
            {mutation.isPending && <Spinner className="w-4 h-4" />}
            Upload
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="File" required>
          <label className="flex items-center gap-2 px-3 py-3 rounded-lg border-2
                            border-dashed border-slate-300 bg-slate-50 cursor-pointer
                            hover:border-brand-400 text-sm">
            <Paperclip className="w-4 h-4 text-ink-subtle shrink-0" />
            <span className="truncate flex-1 text-slate-600">
              {file ? `${file.name} · ${fmtBytes(file.size)}` : 'Choose a file…'}
            </span>
            <input
              type="file" className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null
                setFile(f)
                if (f && !title) setTitle(f.name)
              }}
            />
          </label>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Document name">
            <input
              className="input" value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Shown in the listing"
            />
          </Field>

          <Field label="Folder">
            <select
              className="input" value={folderId}
              onChange={(e) =>
                setFolderId(e.target.value === '' ? '' : Number(e.target.value))}
            >
              <option value="">Other Documents</option>
              {flat.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
          </Field>

          <Field label="Sub type" hint="Defaults to the folder's type">
            <input
              className="input" value={subType}
              onChange={(e) => setSubType(e.target.value)}
              placeholder={folder?.default_sub_type ?? 'e.g. LOA'}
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
        </div>

        <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-slate-300 text-brand-600
                         focus:ring-brand-500"
              checked={saveToVector}
              onChange={(e) => {
                setSaveToVector(e.target.checked)
                if (!e.target.checked) setReadImages(false)
              }}
            />
            <span className="text-sm text-slate-700">
              Save in vector DB
              <span className="text-ink-subtle ml-1 text-xs">
                (searchable, and usable as an AI reference)
              </span>
            </span>
          </label>

          <label
            className={`flex items-start gap-2 select-none ${saveToVector
              ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
            title={saveToVector ? undefined
              : 'Images are read only for documents saved in the vector DB'}
          >
            <input
              type="checkbox"
              className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600
                         focus:ring-brand-500"
              checked={readImages}
              disabled={!saveToVector}
              onChange={(e) => setReadImages(e.target.checked)}
            />
            <span className="text-sm text-slate-700">
              Read images &amp; graphs
              <span className="block text-ink-subtle text-xs">
                AI reads charts and pictures into data (slower; values read
                off a chart are approximate)
              </span>
            </span>
          </label>
        </div>

        {mutation.isPending && progress > 0 && (
          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-brand-600 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
    </Modal>
  )
}
