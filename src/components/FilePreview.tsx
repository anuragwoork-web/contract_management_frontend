import { Suspense, lazy } from 'react'
import { FileQuestion } from 'lucide-react'
import { PageLoader } from '@/components/ui'
import { isMapFile } from '@/utils/format'

// Leaflet is only fetched when a KMZ is actually opened.
const KmzViewer = lazy(() => import('@/components/KmzViewer'))

const IMAGE_EXT = /\.(png|jpe?g|gif|bmp|webp|svg)$/i
const PDF_EXT = /\.pdf$/i
const TEXT_EXT = /\.(txt|md|csv|log|json|xml)$/i

type Kind = 'map' | 'image' | 'pdf' | 'text' | null

/**
 * What a file can be shown as in the browser, judged by its type and — since
 * uploads often arrive as application/octet-stream — by its name as well.
 */
export function previewKind(fileName?: string | null, mime?: string | null): Kind {
  const name = fileName ?? ''
  if (isMapFile(name, mime)) return 'map'
  if (mime?.startsWith('image/') || IMAGE_EXT.test(name)) return 'image'
  if (mime === 'application/pdf' || PDF_EXT.test(name)) return 'pdf'
  if (mime?.startsWith('text/') || TEXT_EXT.test(name)) return 'text'
  return null
}

export function canPreview(fileName?: string | null, mime?: string | null) {
  return previewKind(fileName, mime) !== null
}

/**
 * The body of a preview modal: PDFs, images, text and KMZ/KML maps. Anything
 * else (Word, Excel…) has no viewer in the browser, so it says so rather than
 * handing over an iframe that quietly turns into a download.
 */
export default function FilePreview({
  url, fileName, mime, title, page,
}: {
  url: string
  fileName: string
  mime?: string | null
  title?: string
  /** Open a PDF at this page, e.g. where a search hit was found. */
  page?: number | null
}) {
  const kind = previewKind(fileName, mime)

  if (kind === 'map') {
    return (
      <Suspense fallback={<PageLoader />}>
        <KmzViewer url={url} fileName={fileName} />
      </Suspense>
    )
  }
  if (kind === 'image') {
    return <img src={url} alt={title ?? fileName}
                className="max-w-full mx-auto rounded-lg" />
  }
  if (kind === 'pdf' || kind === 'text') {
    return (
      <iframe
        src={kind === 'pdf' && page ? `${url}#page=${page}` : url}
        title={title ?? fileName}
        className="w-full h-[70vh] rounded-lg border border-slate-200"
      />
    )
  }
  return (
    <div className="h-[40vh] grid place-items-center text-center text-ink-muted">
      <div className="flex flex-col items-center gap-2">
        <FileQuestion className="w-7 h-7" />
        <p className="text-sm">This file type cannot be previewed in the browser.</p>
        <p className="text-xs">Download it to open it.</p>
      </div>
    </div>
  )
}
