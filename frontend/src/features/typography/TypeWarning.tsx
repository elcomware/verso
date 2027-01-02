import { ReattachFont } from './FontPicker'
import { usePolicy } from '../../app/Policy'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { glyphWarning, fontNames } from './glyphs'
import {textFrameOverflow} from './textFrameFit'
import type { Scene, Item } from '../rendering/scene'
import type { Layer } from '../layers/layers'
import './typeWarning.css'

export function TypeWarning({ scene, inspect }: { scene: Scene; inspect: (id: string) => void }) {
  const { fr } = usePolicy()
  let glyph
  for (const item of scene.items) {
    glyph = glyphWarning(item, fr)
    if (glyph) break
  }
  const frame=scene.items.find(item=>textFrameOverflow(item,scene)!==undefined)
  const target = scene.overflowLayer ?? frame?.l.id ?? glyph?.id
  if (!target) return null
  const message = [
    scene.overflowLayer && (fr ? 'Le texte dépasse cette page. Ajustez le cadre.' : 'Text extends beyond this page. Adjust the text box.'),
    frame&&!scene.overflowLayer&&(fr?'Le texte chevauche une autre zone. Ajustez-le au cadre.':'Text overlaps another area. Fit text to its frame.'),
    glyph?.message,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button data-access="action.typography.inspect_text_layer"
      type="button"
      className="pe-alert type-warning"
      title={fr ? 'Inspecter le texte' : 'Inspect text layer'}
      onClick={() => inspect(target)}
    >
      <TriangleAlert aria-hidden />
      <span role="status">{message}</span>
      <ChevronRight aria-hidden />
    </button>
  )
}

export function GlyphHelp({ item, change }: { item: Item; change: (patch: Partial<Layer>) => void }) {
  const { fr } = usePolicy()
  const warning = glyphWarning(item, fr)
  if (!warning) return null
  const { message, alternative } = warning
  return (
    <div className="glyph-help">
      <b>{message}</b>
      {warning.missingFace ? <ReattachFont face={warning.missingFace} /> : <span>
        {fr ? 'Une police de substitution peut changer l’apparence du texte. Changez de police ou remplacez le caractère.'
          : 'A substitute font may look different on another device. Change the font or replace the character.'}
      </span>}
      {alternative && (
        <button type="button" className="pe-btn outline" onClick={() => change({ face: alternative })}>
          {fr ? 'Utiliser' : 'Use'} {fontNames[alternative]}
        </button>
      )}
    </div>
  )
}
