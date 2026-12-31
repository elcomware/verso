import { useEffect, useState } from 'react'

const small = () => matchMedia('(max-width: 760px)')

// A mobile category is one step in the existing browser history stack.
// Keep the same settings route so switching sections cannot reopen the editor.
export function useSettingsSection(initialTab:string) {
  const [compact, setCompact] = useState(()=>small().matches)
  const [section, setSection] = useState(initialTab)
  useEffect(()=>{
    const media=small()
    const resize=()=>setCompact(media.matches)
    const pop=(e:PopStateEvent)=>{
      if(location.hash==='#settings')setSection(e.state?.settingsDetail||'')
    }
    media.addEventListener('change',resize)
    window.addEventListener('popstate',pop)
    return ()=>{
      media.removeEventListener('change',resize)
      window.removeEventListener('popstate',pop)
    }
  },[])
  useEffect(()=>{
    if(compact&&section&&history.state?.settingsDetail!==section){
      const state={...history.state,settingsDetail:section}
      if(history.state?.settingsDetail)history.replaceState(state,'')
      else history.pushState(state,'')
    }
  },[compact,section])
  useEffect(()=>{
    document.querySelector('.ss-body')?.scrollTo(0,0)
  },[section])
  return {
    compact,section,tab:section||'Account',choose:setSection,
    back:()=>history.state?.settingsDetail?history.back():setSection(''),
  }
}
