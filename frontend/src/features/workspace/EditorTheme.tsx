import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { CommandMenu } from './CommandMenu'
import { useDisplayMode } from './DisplayMode'
import './editorTheme.css'

// Use the same device preference from any editor, including articles and books.
export function EditorTheme({fr}:{fr:boolean}) {
  const [open,toggle]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  const appearance=useDisplayMode(fr)
  const title=fr?'Thème':'Theme'
  const [,Icon,current]=appearance.options.find(([id])=>id===appearance.selected)!
  return <>
    <button type="button" ref={trigger} className="sv-theme-button" title={title+' · '+current}
      aria-label={title} aria-description={current} aria-expanded={open} aria-haspopup="dialog"
      onClick={()=>toggle(true)}
      onKeyDown={event=>{
        if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return
        event.preventDefault()
        event.stopPropagation()
        toggle(true)
      }}>
      <Icon aria-hidden size={16}/><ChevronDown aria-hidden size={13}/>
    </button>
    {open&&<ThemePicker trigger={trigger.current!} title={title} fr={fr} close={()=>toggle(false)} appearance={appearance}/>}
  </>
}

function ThemePicker({trigger,title,fr,close,appearance}:{
  trigger:HTMLElement;title:string;fr:boolean;close:()=>void;appearance:ReturnType<typeof useDisplayMode>
}) {
  const {options,selected,choose,warning}=appearance
  const detail={
    system:fr?'Selon votre appareil':'Follow this device',
    light:fr?'Toujours en mode clair':'Always use light mode',
    dark:fr?'Toujours en mode sombre':'Always use dark mode',
  }
  // Keep the options inside the owning editor, outside its compact header.
  return createPortal(<CommandMenu trigger={trigger} title={title} close={close}>
      <strong>{fr?'Thème de Verso':'Verso theme'}</strong>
      {options.map(([id,Icon,label])=>
        <button type="button" key={id} aria-label={label} aria-description={detail[id]} aria-pressed={selected===id}
          onClick={()=>{if(choose(id))close()}}>
          <Icon aria-hidden size={17}/><span>{label}<small>{detail[id]}</small></span>
          {selected===id&&<Check aria-hidden size={16}/>}
        </button>)}
      {warning&&<small role="status">{warning}</small>}
  </CommandMenu>, trigger.closest('.sv-workspace') ?? document.body)
}
