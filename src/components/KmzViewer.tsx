import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import JSZip from 'jszip'
import { kml as kmlToGeoJson } from '@tmcw/togeojson'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { AlertTriangle, MapPin, Search } from 'lucide-react'
import { Spinner } from '@/components/ui'

const IMAGE_EXT = /\.(png|jpe?g|gif|bmp|webp|svg)$/i

type Overlay = { href: string; bounds: L.LatLngBoundsExpression; name: string }

type Loaded = {
  geojson: FeatureCollection
  overlays: Overlay[]
  /** Blob URLs for images packed inside the KMZ, keyed by their zip path. */
  images: Map<string, string>
}

/**
 * Read a KMZ (zipped KML plus its icons and overlay images) or a bare KML.
 *
 * Images inside the archive become blob URLs so icons and ground overlays
 * that point at `files/foo.png` still resolve; remote icon URLs are left as
 * they are.
 */
async function load(url: string, fileName: string): Promise<Loaded> {
  const buffer = await (await fetch(url)).arrayBuffer()
  const images = new Map<string, string>()
  let text: string

  const isZip = new Uint8Array(buffer.slice(0, 2)).join() === '80,75'   // "PK"
  if (isZip) {
    const zip = await JSZip.loadAsync(buffer)
    const kmls = Object.values(zip.files).filter(
      (f) => !f.dir && f.name.toLowerCase().endsWith('.kml'))
    // doc.kml by convention; otherwise the shallowest .kml in the archive.
    const main = kmls.find((f) => f.name.toLowerCase() === 'doc.kml')
      ?? kmls.sort((a, b) => a.name.split('/').length - b.name.split('/').length)[0]
    if (!main) throw new Error('This KMZ contains no KML file.')
    text = await main.async('string')
    await Promise.all(Object.values(zip.files)
      .filter((f) => !f.dir && IMAGE_EXT.test(f.name))
      .map(async (f) => {
        const blob = await f.async('blob')
        const type = /\.svg$/i.test(f.name) ? 'image/svg+xml' : blob.type
        images.set(f.name, URL.createObjectURL(new Blob([blob], { type })))
      }))
  } else if (/\.kmz$/i.test(fileName)) {
    throw new Error('This file is not a valid KMZ archive.')
  } else {
    text = new TextDecoder().decode(buffer)
  }

  const dom = new DOMParser().parseFromString(text, 'text/xml')
  if (dom.getElementsByTagName('parsererror').length) {
    throw new Error('The KML inside this file could not be read.')
  }
  const geojson = kmlToGeoJson(dom) as FeatureCollection

  // Ground overlays (scanned plans, georeferenced drawings) are not features,
  // so togeojson leaves them out. Read their image and corners directly.
  const overlays: Overlay[] = []
  for (const go of Array.from(dom.getElementsByTagName('GroundOverlay'))) {
    const href = go.getElementsByTagName('href')[0]?.textContent?.trim()
    const box = go.getElementsByTagName('LatLonBox')[0]
    if (!href || !box) continue
    const n = (tag: string) => Number(box.getElementsByTagName(tag)[0]?.textContent)
    const [north, south, east, west] = ['north', 'south', 'east', 'west'].map(n)
    if ([north, south, east, west].some((v) => Number.isNaN(v))) continue
    overlays.push({
      href: resolveHref(href, images) ?? href,
      bounds: [[south, west], [north, east]],
      name: go.getElementsByTagName('name')[0]?.textContent?.trim() || 'Overlay',
    })
  }
  return { geojson, overlays, images }
}

/** A path inside the KMZ, matched loosely: KML authors are inconsistent. */
function resolveHref(href: string, images: Map<string, string>) {
  if (/^(https?:|data:)/i.test(href)) return href
  const clean = href.replace(/^\.?\//, '')
  return images.get(clean)
    ?? [...images.entries()].find(([k]) => k.endsWith('/' + clean)
                                       || clean.endsWith('/' + k))?.[1]
}

/** KML descriptions are HTML from whoever made the file; show them as text. */
function plainText(html: unknown) {
  if (typeof html !== 'string') {
    // togeojson gives {"@type": "html", value} for CDATA descriptions.
    const v = (html as { value?: string } | null)?.value
    if (typeof v !== 'string') return ''
    html = v
  }
  const doc = new DOMParser().parseFromString(html as string, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+\n/g, '\n').trim()
}

/** Properties togeojson adds for styling — not worth showing in a popup. */
const STYLE_KEYS = new Set([
  'name', 'description', 'styleUrl', 'styleHash', 'styleMapHash', 'stroke',
  'stroke-width', 'stroke-opacity', 'fill', 'fill-opacity', 'icon',
  'icon-scale', 'icon-color', 'icon-opacity', 'icon-heading', 'icon-offset',
  'icon-offset-units', 'label-scale', 'label-color', 'label-opacity',
  'visibility', 'timespan', 'timestamp',
])

function lineLengthKm(geometry: Geometry): number {
  const sum = (coords: number[][]) => coords.reduce((total, c, i) => i === 0
    ? 0 : total + L.latLng(coords[i - 1][1], coords[i - 1][0])
      .distanceTo(L.latLng(c[1], c[0])), 0)
  if (geometry.type === 'LineString') return sum(geometry.coordinates) / 1000
  if (geometry.type === 'MultiLineString') {
    return geometry.coordinates.reduce((t, c) => t + sum(c), 0) / 1000
  }
  if (geometry.type === 'GeometryCollection') {
    return geometry.geometries.reduce((t, g) => t + lineLengthKm(g), 0)
  }
  return 0
}

function popupFor(feature: Feature): HTMLElement {
  const p = feature.properties ?? {}
  const root = document.createElement('div')
  root.className = 'text-xs max-w-[280px] max-h-[260px] overflow-auto'
  const title = document.createElement('p')
  title.className = 'font-semibold text-sm mb-1'
  title.textContent = p.name || 'Unnamed'
  root.appendChild(title)

  const km = feature.geometry ? lineLengthKm(feature.geometry) : 0
  if (km > 0) {
    const len = document.createElement('p')
    len.className = 'text-slate-500 mb-1'
    len.textContent = `Length: ${km < 1 ? `${(km * 1000).toFixed(0)} m` : `${km.toFixed(3)} km`}`
    root.appendChild(len)
  }

  const description = plainText(p.description)
  if (description) {
    const d = document.createElement('p')
    d.className = 'whitespace-pre-line mb-1'
    d.textContent = description
    root.appendChild(d)
  }

  const extra = Object.entries(p).filter(([k, v]) =>
    !STYLE_KEYS.has(k) && v != null && typeof v !== 'object' && String(v).trim())
  if (extra.length) {
    const table = document.createElement('table')
    table.className = 'mt-1 w-full'
    for (const [k, v] of extra) {
      const tr = table.insertRow()
      const th = tr.insertCell(); th.className = 'pr-2 text-slate-500 align-top'
      th.textContent = k
      tr.insertCell().textContent = String(v)
    }
    root.appendChild(table)
  }
  return root
}

function featureLabel(f: Feature, i: number) {
  const name = f.properties?.name
  if (typeof name === 'string' && name.trim()) return name.trim()
  return `${f.geometry?.type ?? 'Feature'} ${i + 1}`
}

/**
 * Draws a KMZ/KML on a map: placemarks, lines and areas in the file's own
 * colours, ground-overlay images, and a list of everything in the file that
 * zooms to the item clicked.
 */
export default function KmzViewer({ url, fileName }: { url: string; fileName: string }) {
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layersRef = useRef(new Map<Feature, L.Layer>())
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    let cancelled = false
    let loaded: Loaded | null = null
    setData(null); setError(null)
    load(url, fileName)
      .then((d) => { loaded = d; if (!cancelled) setData(d) })
      .catch((e) => !cancelled && setError(e?.message || 'The file could not be read.'))
    return () => {
      cancelled = true
      loaded?.images.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [url, fileName])

  useEffect(() => {
    if (!data || !mapEl.current) return
    const map = L.map(mapEl.current, { zoomControl: true })
    mapRef.current = map

    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
    })
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, attribution: 'Imagery &copy; Esri' })
    satellite.addTo(map)

    const overlayGroup = L.layerGroup(data.overlays.map((o) =>
      L.imageOverlay(o.href, o.bounds, { opacity: 0.85 }))).addTo(map)

    const features = L.geoJSON(data.geojson, {
      style: (f) => {
        const p = f?.properties ?? {}
        return {
          color: p.stroke || '#2563eb',
          weight: Number(p['stroke-width']) || 3,
          opacity: p['stroke-opacity'] ?? 1,
          fillColor: p.fill || p.stroke || '#2563eb',
          fillOpacity: p['fill-opacity'] ?? 0.25,
        }
      },
      pointToLayer: (f, latlng) => {
        const href = typeof f.properties?.icon === 'string'
          ? resolveHref(f.properties.icon, data.images) : undefined
        if (href) {
          const size = 28 * (Number(f.properties?.['icon-scale']) || 1)
          return L.marker(latlng, { icon: L.icon({
            iconUrl: href, iconSize: [size, size], iconAnchor: [size / 2, size / 2],
          }) })
        }
        return L.circleMarker(latlng, {
          radius: 6, color: '#fff', weight: 2,
          fillColor: f.properties?.['icon-color'] || '#dc2626', fillOpacity: 1,
        })
      },
      onEachFeature: (f, layer) => {
        layer.bindPopup(() => popupFor(f))
        const name = f.properties?.name
        if (typeof name === 'string' && name.trim()) {
          layer.bindTooltip(name.trim(), { sticky: true })
        }
        layersRef.current.set(f, layer)
      },
    }).addTo(map)

    L.control.layers(
      { Satellite: satellite, Map: street },
      { Features: features, ...(data.overlays.length ? { Overlays: overlayGroup } : {}) },
    ).addTo(map)
    L.control.scale({ imperial: false }).addTo(map)

    const bounds = features.getBounds()
    data.overlays.forEach((o) => bounds.extend(L.latLngBounds(o.bounds as L.LatLngBoundsLiteral)))
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 17 })
    else map.setView([22.5, 79], 5)          // India, when the file is empty

    // The modal animates open; redraw once the container has its real size.
    const resize = new ResizeObserver(() => map.invalidateSize())
    resize.observe(mapEl.current)
    return () => {
      resize.disconnect()
      map.remove()
      mapRef.current = null
      layersRef.current = new Map()
    }
  }, [data])

  const items = useMemo(() => (data?.geojson.features ?? [])
    .map((f, i) => ({ f, i, label: featureLabel(f, i) }))
    .filter((x) => x.label.toLowerCase().includes(filter.trim().toLowerCase())),
  [data, filter])

  const counts = useMemo(() => {
    const c = { points: 0, lines: 0, areas: 0 }
    for (const f of data?.geojson.features ?? []) {
      const t = f.geometry?.type ?? ''
      if (t.includes('Point')) c.points++
      else if (t.includes('LineString')) c.lines++
      else if (t.includes('Polygon')) c.areas++
    }
    return c
  }, [data])

  function focus(feature: Feature) {
    const map = mapRef.current
    const layer = layersRef.current.get(feature) as L.Layer & {
      getBounds?: () => L.LatLngBounds; getLatLng?: () => L.LatLng; openPopup: () => void
    }
    if (!map || !layer) return
    if (layer.getBounds) map.fitBounds(layer.getBounds(), { padding: [40, 40], maxZoom: 18 })
    else if (layer.getLatLng) map.setView(layer.getLatLng(), Math.max(map.getZoom(), 16))
    layer.openPopup()
  }

  if (error) {
    return (
      <div className="h-[65vh] grid place-items-center text-center text-ink-muted">
        <div className="flex flex-col items-center gap-2">
          <AlertTriangle className="w-6 h-6 text-amber-500" />
          <p className="text-sm">{error}</p>
          <p className="text-xs">Download it to open in Google Earth instead.</p>
        </div>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="h-[65vh] grid place-items-center">
        <Spinner className="w-6 h-6" />
      </div>
    )
  }

  const total = data.geojson.features.length
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-muted">
        {[counts.points && `${counts.points} point${counts.points === 1 ? '' : 's'}`,
          counts.lines && `${counts.lines} line${counts.lines === 1 ? '' : 's'}`,
          counts.areas && `${counts.areas} area${counts.areas === 1 ? '' : 's'}`,
          data.overlays.length && `${data.overlays.length} image overlay${data.overlays.length === 1 ? '' : 's'}`]
          .filter(Boolean).join(' · ') || 'Nothing to draw in this file'}
      </p>
      <div className="flex gap-3 h-[65vh]">
        <div ref={mapEl}
             className="flex-1 min-w-0 rounded-lg border border-slate-200 z-0" />
        {total > 0 && (
          <aside className="hidden md:flex w-60 shrink-0 flex-col rounded-lg border
                            border-slate-200 overflow-hidden">
            <div className="p-2 border-b border-slate-200 relative">
              <Search className="w-3.5 h-3.5 absolute left-4 top-1/2 -translate-y-1/2
                                 text-ink-subtle" />
              <input className="input !py-1.5 !pl-7 text-xs" value={filter}
                     onChange={(e) => setFilter(e.target.value)}
                     placeholder={`Search ${total} item${total === 1 ? '' : 's'}…`} />
            </div>
            <ul className="flex-1 overflow-auto text-xs">
              {items.map(({ f, i, label }) => (
                <li key={i}>
                  <button type="button" onClick={() => focus(f)}
                          className="w-full text-left px-3 py-1.5 flex items-center gap-1.5
                                     hover:bg-slate-50 text-slate-700">
                    <MapPin className="w-3 h-3 shrink-0 text-ink-subtle" />
                    <span className="truncate">{label}</span>
                  </button>
                </li>
              ))}
              {items.length === 0 && (
                <li className="px-3 py-2 text-ink-muted">No match</li>
              )}
            </ul>
          </aside>
        )}
      </div>
    </div>
  )
}
