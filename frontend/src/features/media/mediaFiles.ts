import type { Asset } from './mediaStore'
import { rasterFormat } from './raster.ts'

export function sameImage(a: Asset, b: Asset) {
  // Distinct credit obligations must never collapse into a single record.
  return (
    a.source === b.source &&
    a.credit === b.credit &&
    a.generatedFrom === b.generatedFrom &&
    a.provider?.source === b.provider?.source &&
    a.provider?.sourceUrl === b.provider?.sourceUrl &&
    a.provider?.author === b.provider?.author &&
    a.provider?.license === b.provider?.license &&
    a.provider?.commercialUse === b.provider?.commercialUse &&
    a.provider?.redistribution === b.provider?.redistribution &&
    a.provider?.licenseUrl === b.provider?.licenseUrl &&
    (a.source !== 'Online stock' || (a.origin === b.origin && a.rights === b.rights)) &&
    (a.digest && b.digest ? a.digest === b.digest : a.src === b.src)
  )
}

// Evidence categories describe what is recorded, not a grant of permission.
export type RightsEvidence = 'provider-review' | 'pack-terms' | 'user-note' | 'source-note' | 'missing'
export function rightsEvidence(a: Pick<Asset, 'source' | 'provider' | 'packRef' | 'rights'>): RightsEvidence {
  if (a.provider || a.source === 'Online stock') return 'provider-review'
  if (a.source === 'Installed pack' && a.packRef?.pack.license.trim()) return 'pack-terms'
  if (!a.rights?.trim()) return 'missing'
  return a.source === 'My uploads' ? 'user-note' : 'source-note'
}

export function matchesSearch(a: Asset, query: string) {
  const text = [
    a.name,
    a.collection,
    a.tags,
    a.category,
    a.source,
    a.origin,
    a.rights || (a.collection === 'My uploads' ? 'Unverified À vérifier' : ''),
    a.credit,
    a.format,
    a.provider?.author,
    a.provider?.licenseUrl,
  ]
    .join(' ')
    .toLowerCase()
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => text.includes(term))
}

// The private original stays in this profile. Keep a bounded JPEG preview
// for background and document tools. Design layers can recover alpha from
// the original PNG/WebP without embedding its private metadata.
const ns = 'http://www.w3.org/2000/svg'
const shapes = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'])
const attributes = new Set([
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'd',
  'points',
  'fill',
  'stroke',
  'fill-rule',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-miterlimit',
  'transform',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'color',
])

function unsupported(): never {
  throw new ImageProblem('vector')
}

// Never inject the source into HTML or load it as an image. Copy only
// known geometry into a new document, dropping comments, labels and IDs.
export function staticSVG(source: string) {
  const xml = source.trim().replace(/^<\?xml\s[^?]*\?>/i, '')
  if (/<!DOCTYPE|<!ENTITY|<\?/i.test(xml)) unsupported()
  const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement
  if (root?.localName !== 'svg' || (root.namespaceURI && root.namespaceURI !== ns)) unsupported()
  const output = document.implementation.createDocument(ns, 'svg')
  const screen = output.documentElement
  const [width, height] = ['width', 'height'].map((k) =>
    Number(root.getAttribute(k)?.replace(/px$/, '') || 0),
  )
  const box = root.hasAttribute('viewBox')
    ? root
        .getAttribute('viewBox')!
        .trim()
        .split(/[\s,]+/)
        .map(Number)
    : [0, 0, width, height]
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) unsupported()
  const ratio = Math.min(1920 / box[2], 1920 / box[3])
  if (!Number.isFinite(ratio) || Math.min(box[2], box[3]) * ratio < 1) unsupported()
  screen.setAttribute('viewBox', box.join(' '))
  screen.setAttribute('width', String(Math.round(box[2] * ratio)))
  screen.setAttribute('height', String(Math.round(box[3] * ratio)))
  let count = 0,
    drawable = false
  function copy(from: Element, to: Element, depth: number) {
    if (++count > 2500 || depth > 32) unsupported()
    for (const attr of from.attributes) {
      const key = attr.name,
        value = attr.value.trim()
      if (
        attr.namespaceURI === 'http://www.w3.org/2000/xmlns/' ||
        ['id', 'version', 'role', 'aria-label'].includes(key)
      )
        continue
      if (from === root && ['width', 'height', 'viewBox'].includes(key)) continue
      if (!attributes.has(key) || attr.namespaceURI) unsupported()
      if (['fill', 'stroke', 'color'].includes(key)) {
        if (!/^(?:#[a-f\d]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,% /+-]+\))$/i.test(value)) unsupported()
      } else if (key === 'transform') {
        if (!/^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([\d.eE, +\-]+\)[\s,]*)+$/.test(value))
          unsupported()
      } else if (!/^[a-z\d.,%+\-\s]+$/i.test(value)) unsupported()
      to.setAttribute(key, value)
    }
    for (const child of from.children) {
      if (child.localName === 'title' || child.localName === 'desc') continue
      if (child.namespaceURI !== root.namespaceURI || !shapes.has(child.localName)) unsupported()
      if (child.localName !== 'g') drawable = true
      const next = output.createElementNS(ns, child.localName)
      copy(child, next, depth + 1)
      to.appendChild(next)
    }
  }
  copy(root, screen, 0)
  if (!drawable) unsupported()
  return new Blob([new XMLSerializer().serializeToString(output)], { type: 'image/svg+xml' })
}

export const acceptedImages = 'image/jpeg,image/png,image/webp,image/svg+xml,.svg'

// Never display an exception text from the picker, decoder or storage.
const notices = {
  denied: ['Photo access denied or unavailable. Check permissions or choose another image.',
    'Accès refusé ou photo indisponible. Vérifiez les autorisations ou choisissez une autre image.'],
  quota: ['Not enough storage. Free space on this device or choose a smaller image.',
    'Espace insuffisant. Libérez de la place sur cet appareil ou choisissez une image plus petite.'],
  unreadable: ['Cannot read this photo. Try a JPEG, PNG or WebP file.',
    'Impossible de lire cette photo. Essayez un fichier JPEG, PNG ou WebP.'],
  size: ['Choose a non-empty image up to 20 MB.', 'Choisissez une image non vide de 20 Mo maximum.'],
  format: ['Choose a JPEG, PNG, WebP or static SVG.', 'Choisissez un fichier JPEG, PNG, WebP ou SVG statique.'],
  vector: ['Choose a static SVG with simple shapes and solid colours, or export it as a PNG.',
    'Choisissez un SVG statique avec des formes simples et des aplats, ou exportez-le en PNG.'],
  vectorSize: ['Choose a static SVG up to 1 MB.', 'Choisissez un SVG statique de 1 Mo maximum.'],
  workspace: ['Open a workspace to save images.', 'Ouvrez un espace de travail pour enregistrer des images.'],
  open: ['Cannot open image storage on this device.', 'Impossible d’ouvrir la photothèque sur cet appareil.'],
  storage: ['Photo storage failed. Check free space and try again.',
    'Enregistrement impossible. Vérifiez l’espace disponible et réessayez.'],
  removed: ['This image was removed in another window. Reopen the library.',
    'Cette image a été supprimée dans une autre fenêtre. Rouvrez la photothèque.'],
  duplicate: ['That file is already in the library.', 'Ce fichier figure déjà dans la médiathèque.'],
  changed: ['This file changed. Reopen the library before replacing it.', 'Ce fichier a changé. Rouvrez la médiathèque avant de le remplacer.'],
  mismatch: ['The selected file does not match the original. Choose the same file.',
    'Le fichier choisi ne correspond pas à l’original. Sélectionnez le même fichier.'],
  unknown: ['Unable to load this image.', 'Impossible de charger cette image.'],
} as const

type Notice = keyof typeof notices

export class ImageProblem extends Error {
  readonly code: Notice
  constructor(code: Notice) {
    super(notices[code][0])
    this.code = code
  }
}

function imageProblem(e: unknown): Notice {
  if (e instanceof ImageProblem) return e.code
  if (e instanceof Error || e instanceof DOMException) {
    switch (e.name) {
      case 'NotAllowedError':
      case 'NotReadableError':
      case 'NotFoundError':
      case 'SecurityError': return 'denied'
      case 'QuotaExceededError': return 'quota'
      case 'EncodingError': return 'unreadable'
    }
  }
  return 'unknown'
}

export function imageIssue(e: unknown, fr: boolean) {
  return notices[imageProblem(e)][fr ? 1 : 0]
}

export async function prepareImage(file: File) {
  if (!file.size || file.size > 20 * 1024 * 1024) throw new ImageProblem('size')
  const bytes = await file.arrayBuffer()
  const prefix = String.fromCharCode(...new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)))
  let original: Blob
  const format = rasterFormat(prefix) ?? (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name) ? 'SVG' : undefined)
  if (!format) throw new ImageProblem('format')
  if (format === 'SVG') {
    if (file.size > 1024 * 1024) throw new ImageProblem('vectorSize')
    original = staticSVG(new TextDecoder().decode(bytes))
  } else original = new Blob([bytes], { type: 'image/' + format.toLowerCase() })
  const digest = crypto.subtle
    ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join('')
    : undefined
  const url = URL.createObjectURL(original)
  try {
    // Let the native decoder apply EXIF rotation and mirroring exactly once.
    // Drawing the oriented pixels to a new canvas drops EXIF, GPS and XMP.
    const image = new Image()
    image.style.imageOrientation = 'from-image'
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, image.naturalWidth * scale)
    canvas.height = Math.max(1, image.naturalHeight * scale)
    const c = canvas.getContext('2d')
    if (!c) throw new DOMException('Cannot create a working copy.', 'EncodingError')
    c.fillStyle = '#fff'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.drawImage(image, 0, 0, canvas.width, canvas.height)
    const src = canvas.toDataURL('image/jpeg', 0.89)
    canvas.width = canvas.height = 0
    if (!src.startsWith('data:image/jpeg;base64,')) throw new ImageProblem('unreadable')
    const vectorSource = format === 'SVG' ? new Blob([bytes], {type: 'application/octet-stream'}) : undefined
    return { src, digest, format, original, vectorSource, width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}
