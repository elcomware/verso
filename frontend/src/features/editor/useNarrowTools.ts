import { useEffect, useState } from 'react'

// Keep overflow menus in step with the ribbon breakpoints in studio.css and
// workflow.css. A command moves to More only when its usual control is hidden.
export function useNarrowTools(video = false) {
  const [size, set] = useState(() => toolSize(video))
  useEffect(() => {
    const resize = () => set(toolSize(video))
    window.addEventListener('resize', resize)
    resize()
    return () => window.removeEventListener('resize', resize)
  }, [video])
  return size
}
function toolSize(video: boolean) {
  if (window.matchMedia('(max-width:680px)').matches) return 'phone'
  if (window.matchMedia('(max-width:810px)').matches) return 'compact'
  if (video && window.matchMedia('(max-width:1100px) and (max-height:530px)').matches) return 'landscape'
  return 'full'
}
