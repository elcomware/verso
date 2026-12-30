import { createContext, useContext, type DragEvent } from 'react'
import type { Layer } from '../layers/layers'

type Point = { x: number; y: number }
export type Placement = (point: Point) => void
export const PlacementContext = createContext<((action?: Placement) => void) | null>(null)

// Never accept serialized objects or commands from the OS drag payload.
// Only an active browser within this editor can register an insertion.
export function usePlacement() {
  const register = useContext(PlacementContext)
  return (insert: Placement) =>
    register
      ? {
          draggable: true,
          onDragStart(e: DragEvent<HTMLButtonElement>) {
            if (e.currentTarget.disabled) {
              e.preventDefault()
              return
            }
            register(insert)
            e.dataTransfer.effectAllowed = 'copy'
            e.dataTransfer.setData('application/x-verso-placement', '1')
          },
          onDragEnd() {
            register()
          },
        }
      : {}
}

export function placed(l: Layer, point: Point = { x: 0.5, y: 0.5 }): Layer {
  const centre = (value: number, size = 0) => Math.max(0, Math.min(1 - size, value - size / 2))
  return { ...l, x: centre(point.x, l.w), y: centre(point.y, l.h) }
}
