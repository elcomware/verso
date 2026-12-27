import { useEffect, useRef, useState } from 'react'
import { PanelRightClose, SlidersHorizontal } from 'lucide-react'

export type InspectorLink = [selector: string, title: string]

// These are links within one scrolling form. Keeping every control mounted
// preserves open edits when jumping between the page, block and cover.
export function DocumentInspector({ links, fr, close, visit }: {
  links: InspectorLink[]
  fr: boolean
  close?: () => void
  visit: (selector:string) => void
}) {
  const head = useRef<HTMLDivElement>(null)
  const [current, highlight] = useState('')
  const selectors = links.map(([selector])=>selector).join(',')
  useEffect(()=>{
    const title = head.current
    const container = title?.parentElement
    if (!title || !container || !selectors) return
    const names = selectors.split(',')
    const groups = names.map(name => container.querySelector<HTMLElement>(name))
    let frame = 0
    const follow = () => {
      frame = 0
      const top = title.getBoundingClientRect().bottom + 4
      const bottom = container.getBoundingClientRect().bottom
      // A short final section cannot reach the top of the viewport.
      // Keep its link selected while it contains the visible focused tool.
      const focus = document.activeElement
      if (focus && container.contains(focus)) {
        const box = focus.getBoundingClientRect()
        const selected = groups.findIndex(node=>node?.contains(focus))
        if (selected>=0 && box.bottom>top && box.top<bottom) {
          highlight(names[selected])
          return
        }
      }
      const index = groups.reduce((last,group,i) =>
        group && group.getBoundingClientRect().top <= top ? i : last, 0)
      highlight(names[index])
    }
    const update = () => {
      if (!frame) frame = requestAnimationFrame(follow)
    }
    const focus = (event: FocusEvent) => {
      const index = groups.findIndex(node=>node?.contains(event.target as Node))
      if (index >= 0) highlight(names[index])
    }
    update()
    container.addEventListener('scroll',update)
    container.addEventListener('focusin',focus)
    const observer = new ResizeObserver(update)
    observer.observe(container)
    for (const group of groups) if (group) observer.observe(group)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      container.removeEventListener('scroll',update)
      container.removeEventListener('focusin',focus)
    }
  },[selectors])
  return <div className="wr-inspector-head" ref={head}>
    <div>
      <SlidersHorizontal size={15}/>
      <strong>{fr?'Inspecteur':'Inspector'}</strong>
      {close && <button type="button" aria-label={fr?'Masquer l’inspecteur':'Hide inspector'}
        title={fr?'Masquer l’inspecteur':'Hide inspector'} onClick={close}><PanelRightClose size={15}/></button>}
    </div>
    {links.length>1 && <nav aria-label={fr?'Sections de l’inspecteur':'Inspector sections'}>
      {links.map(([selector,title])=><button key={selector} type="button"
        aria-label={(fr?'Afficher ':'Show ')+title}
        aria-current={(current||links[0][0])===selector?'location':undefined}
        onClick={()=>{highlight(selector);visit(selector)}}>{title}</button>)}
    </nav>}
  </div>
}
