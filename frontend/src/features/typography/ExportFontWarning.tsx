import {brandFieldFace} from '../brand/brand'
import { useMemo } from 'react'
import { usePolicy } from '../../app/Policy'
import { pageForSize } from '../projects/copyVariants'
import { stack, content } from '../layers/layers'
import type { Project } from '../projects/model'
import type { Face } from './faces'
import { fontAvailable } from './localFonts'
import { ReattachFont, useLocalFaces } from './FontPicker'

// Scan only the text in this export, including size-specific replacements.
// Do not measure every glyph or render video frames when switching formats.
export function unavailable(project: Project, page: number, mode: string) {
  const faces = new Set<Face>()
  if (mode === 'verso') return []
  const { locale, format } = project
  const pages = ['pdf', 'zip', 'mp4'].includes(mode) ? project.pages : [project.pages[page]]
  for (const source of pages) {
    const item = pageForSize(source, format)
    for (const layer of stack(item)) {
      if (layer.kind !== 'text' || layer.hidden || layer.opacity === 0) continue
      const text = content(item, layer, locale)
      const base = layer.face ?? brandFieldFace(item.brand,layer.field)
      let cursor = 0
      for (const run of layer.runs?.[locale] ?? []) {
        if (base && text.slice(cursor, run.from).trim()) faces.add(base)
        const face = run.typeface ?? base
        if (face && text.slice(run.from, run.to).trim()) faces.add(face)
        cursor = run.to
      }
      if (base && text.slice(cursor).trim()) faces.add(base)
    }
  }
  return [...faces].filter(face => !fontAvailable(face))
}

export function ExportFontWarning({ project, page, mode, busy }: {
  project: Project; page: number; mode: string; busy: boolean
}) {
  const faces = useLocalFaces()
  const { fr } = usePolicy()
  const missing = useMemo(() => unavailable(project, page, mode), [project, page, mode, faces])
  if (!missing.length) return null
  return <div className="sf-missing" role="status">
    {fr ? 'Inter remplacera les polices manquantes dans cet export. Vérifiez les sauts de ligne.'
      : 'This export will use Inter for missing fonts. Check the line breaks.'}
    {!busy && missing.map(face => <ReattachFont key={face} face={face} />)}
  </div>
}
