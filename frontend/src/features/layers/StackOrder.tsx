import { ArrowDown, ArrowUp, BringToFront, SendToBack } from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import './stackOrder.css'

const actions = [
  [1, ArrowUp, 'Bring forward', 'Avancer'],
  [64, BringToFront, 'Bring to front', 'Premier plan'],
  [-1, ArrowDown, 'Send backward', 'Reculer'],
  [-64, SendToBack, 'Send to back', 'Arrière-plan'],
] as const

export function StackOrder({ a }: { a: ReturnType<typeof useCanvas> }) {
  const selection = a.multiple?a.multi:a.group?.items ?? (a.item ? [a.item] : [])
  if (!selection.length) return null
  const locked = a.group?.locked || a.item?.l.locked || a.layerTools.lockedFolder
  const items = a.scene.items
  // A group can contain non-adjacent layers. It reaches an edge only when
  // the whole group is together there, in its original paint order.
  const atBack = selection.every((it, i) => it.l.id === items[i]?.l.id)
  const atFront = selection.every((it, i) => it.l.id === items[items.length - selection.length + i]?.l.id)
  return <div className="ss-stack-order" role="group" aria-label={a.fr ? 'Ordre des calques' : 'Stack order'}>
    {actions.map(([delta, Icon, en, fr]) => {
      const label = a.fr ? fr : en
      return <button key={delta} type="button" title={label}
        disabled={locked || (delta > 0 ? atFront : atBack)} onClick={() => a.reorder(delta)}>
        <Icon aria-hidden/><span>{label}</span>
      </button>
    })}
  </div>
}
