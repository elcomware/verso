import { memo, useState } from 'react'
import { LockKeyhole, Trash2 } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { canUse, packs } from '../catalog/guidedProjects'
import { applyMotif, motifName, motifState, retintMotif, shapesFor, withoutMotif } from '../backgrounds/motifLayers'
import type { Format, Page } from '../projects/model'
import { motifs, type Motif } from './motifs/library'
import './motifs/motifs.css'

// Preview the illustrated half. The top half of each original is reserved for copy.
const Swatch = memo(function Swatch({ motif, light }: { motif: Motif; light: boolean }) {
  const { fill, shapes } = shapesFor(motif, light, 'portrait')
  return (
    <svg aria-hidden="true" viewBox="0 486 1080 864" style={{ background: fill }}>
      {shapes.map(({ x, y, w, h, angle, ink, opacity, kind }, i) => {
        const rx = w * 540, ry = h * 675
        const transform = 'translate(' + (x * 1080 + rx) + ' ' + (y * 1350 + ry) + ') rotate(' + angle + ')'
        const props = { fill: ink, transform, opacity }
        return kind === 'box'
          ? <rect key={i} {...props} x={-rx} y={-ry} width={2 * rx} height={2 * ry} />
          : <ellipse key={i} {...props} rx={rx} ry={ry} />
      })}
      {[motif.deep, motif.paper, motif.accent, motif.gold].map((colour, i) =>
        <circle key={i} cx={83 + i * 112} cy={580} r={45} fill={colour} stroke={light ? motif.deep : motif.paper} strokeWidth="5" />,
      )}
    </svg>
  )
})

type Props = {
  page: Page
  format: Format
  change: (patch: Partial<Page>) => void
  prepare: () => Partial<Page>
  fr: boolean
}

export function PackMotifs({ page, format, change, prepare, fr }: Props) {
  const rights = usePolicy()
  const [previewLight, preview] = useState(page.light)
  const state = motifState(page)
  const tiles = motifs.map(motif => {
    const pack = packs.find(p => p.name === motif.name)
    const allowed = !!pack && rights.enabled('pattern.'+motif.name) && canUse(pack, rights.plan, rights.matrix)
    const limit = state.space < motif.shapes.length
    return { motif, pack, allowed, limit }
  }).sort((a, b) => Number(b.allowed) - Number(a.allowed))
  const current = tiles.find(tile => tile.allowed && motifName(tile.motif) === state.current)
  const light = current && !state.locked ? page.light : previewLight
  function setTone(tone: boolean) {
    preview(tone)
    if (current) {
      const patch = retintMotif(page, current.motif, tone)
      if (patch) change(patch)
    }
  }
  return (
    <>
      <div className="bg-motif-tone">
        <button data-access="action.packs.light" aria-pressed={light} onClick={() => setTone(true)}>{fr ? 'Clair' : 'Light'}</button>
        <button data-access="action.packs.dark" aria-pressed={!light} onClick={() => setTone(false)}>{fr ? 'Sombre' : 'Dark'}</button>
        {state.current && <button disabled={state.locked} onClick={() => change(withoutMotif(page))}>
          <Trash2 size={14} /> {fr ? 'Retirer le motif' : 'Remove motif'}
        </button>}
      </div>
      <small>
        {state.locked
          ? (fr ? 'Déverrouillez le groupe de fond dans Calques.' : 'Unlock the background group in Layers.')
          : (fr ? 'Choisissez un motif, puis modifiez son groupe dans Calques.' : 'Choose a motif, then edit its group in Layers.')}
      </small>
      <div className="bg-motifs">
        {tiles.map(({ motif, pack, allowed, limit }) => {
          const active = state.current === motifName(motif) && light === page.light
          return (
            <button
              key={motif.name}
              data-pack={motif.name} data-access={'pattern.'+motif.name}
              disabled={limit || state.locked}
              title={pack && !allowed ? rights.unlock('pattern.'+motif.name) : undefined}
              aria-pressed={active}
              onClick={() => {
                if (!rights.requireAccess('pattern.'+motif.name) || active || !pack || !canUse(pack, rights.plan, rights.matrix)) return
                const patch = applyMotif({ ...page, ...prepare() }, motif, light, format, fr)
                if (patch) change(patch)
              }}
            >
              <Swatch motif={motif} light={light} />
              <span>{!allowed && <LockKeyhole size={12} />} {motif.labels[fr ? 1 : 0]}</span>
              {allowed && limit && <small>{fr ? 'Calques à libérer' : 'Free up layers'} · {motif.shapes.length - state.space}</small>}
            </button>
          )
        })}
      </div>
    </>
  )
}
