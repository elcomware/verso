import { ChevronRight, TriangleAlert } from 'lucide-react'
import { glyphWarning, fontNames } from '../glyphs'
import type { Scene, Item } from '../scene'
import type { Layer } from '../layers'
import './typeWarning.css'

export function TypeWarning({ scene, inspect }: { scene: Scene; inspect: (id: string) => void }) {
  let glyph
  for (const item of scene.items) {
    glyph = glyphWarning(item)
    if (glyph) break
  }
  const target = scene.overflowLayer ?? glyph?.id
  if (!target) return null
  const message = [
    scene.overflowLayer && 'Text extends beyond this page. Adjust the text box.',
    glyph?.message,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button
      type="button"
      className="pe-alert type-warning"
      title="Inspect text layer"
      onClick={() => inspect(target)}
    >
      <TriangleAlert aria-hidden />
      <span role="status">{message}</span>
      <ChevronRight aria-hidden />
    </button>
  )
}

export function GlyphHelp({ item, change }: { item: Item; change: (patch: Partial<Layer>) => void }) {
  const warning = glyphWarning(item)
  if (!warning) return null
  const { message, alternative } = warning
  return (
    <div className="glyph-help">
      <b>{message}</b>
      <span>
        A substitute font may look different on another device. Change the font or replace the character.
      </span>
      {alternative && (
        <button type="button" className="pe-btn outline" onClick={() => change({ face: alternative })}>
          Use {fontNames[alternative]}
        </button>
      )}
    </div>
  )
}
