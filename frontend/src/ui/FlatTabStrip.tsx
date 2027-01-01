import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { nextFlatTab } from './flatTabKeys'
import './flatTabs.css'

type Item<K extends string> = {
  key:K
  text:string
  label?:string
  id?:string
  controls?:string
}

// Section filters retain their pressed-group semantics. Real tab panels use
// tablist/tab with their existing IDs and aria-controls. Both share roving
// focus, automatic arrow activation and the same visual treatment.
export function FlatTabStrip<K extends string>({className,label,items,current,focusKey,select,tablist=false}:{
  className:string
  label:string
  items:readonly Item<K>[]
  current:K|null
  focusKey?:K
  select:(key:K,keyboard:boolean)=>void
  tablist?:boolean
}) {
  const ref=useRef<HTMLElement>(null)
  const stop=items.find(item=>item.key===current)?.key??items.find(item=>item.key===focusKey)?.key??items[0]?.key
  function reveal(strip:HTMLElement,button:HTMLButtonElement) {
    // Move only the strip's horizontal scroll. Never scroll the canvas,
    // document, or the independent inspector's vertical content.
    const frame=strip.getBoundingClientRect(),target=button.getBoundingClientRect()
    if(target.left<frame.left)strip.scrollLeft+=target.left-frame.left
    else if(target.right>frame.right)strip.scrollLeft+=target.right-frame.right
  }
  useLayoutEffect(()=>{
    const strip=ref.current, button=strip?.querySelector<HTMLButtonElement>('button[tabindex="0"]')
    if(strip&&button)reveal(strip,button)
  },[stop,items.length])
  const Container=tablist?'nav':'div'
  return <Container ref={(node:HTMLElement|null)=>{ref.current=node}} className={className+' verso-flat-tabs'} role={tablist?'tablist':'group'}
    aria-label={label} aria-orientation={tablist?'horizontal':undefined}
    onKeyDown={(event:KeyboardEvent<HTMLElement>)=>{
      const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(':scope > button'))
      const index=buttons.indexOf(event.target as HTMLButtonElement)
      const next=nextFlatTab(items.length,index,event.key)
      if(next<0||!buttons[next])return
      event.preventDefault();event.stopPropagation()
      reveal(event.currentTarget,buttons[next])
      buttons[next].focus({preventScroll:true})
      select(items[next].key,true)
    }}>
    {items.map(item=><button key={item.key} type="button" role={tablist?'tab':undefined}
      id={item.id} aria-controls={item.controls} aria-label={item.label}
      aria-selected={tablist?current===item.key:undefined} aria-pressed={!tablist?current===item.key:undefined}
      tabIndex={stop===item.key?0:-1} onClick={()=>select(item.key,false)}>{item.text}</button>)}
  </Container>
}
