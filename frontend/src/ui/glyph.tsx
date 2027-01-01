import type { LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import { ActionIcon } from './ActionIcon'

const drawn = new WeakMap<LucideIcon, ReactElement>()

// React skips an element that is identical to the previous render. Toolbars
// and long outlines hold over a hundred icons and render on each keystroke,
// so give each plain icon one element instead of rebuilding its SVG.
export function glyph(Icon: LucideIcon) {
  let element = drawn.get(Icon)
  if (!element) drawn.set(Icon, element = <ActionIcon icon={Icon}/>)
  return element
}
