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


// The shared workflow dock has room for context-specific tools on wide
// editing screens. Narrow or short windows keep those controls in the ribbon.
export function useWorkspaceToolsRail() {
  const [wide,setWide]=useState(()=>window.matchMedia('(min-width:1120px) and (min-height:520px)').matches)
  useEffect(()=>{
    const screen=window.matchMedia('(min-width:1120px) and (min-height:520px)')
    const change=()=>setWide(screen.matches)
    screen.addEventListener('change',change)
    change()
    return ()=>screen.removeEventListener('change',change)
  },[])
  return wide
}
