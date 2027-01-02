// Fit the existing editable facing sheets. Never measure/recreate native
// pagination, change the document model, or render a second proof of a page.
// Transform scaling preserves the unscaled CSS pixels used for editing and layout.
export function observeBookSpreadFit(story:HTMLElement,requested:boolean,available:(yes:boolean)=>void) {
  let tick=0, editor:HTMLElement|undefined, pair:HTMLElement[]=[]
  let previousAvailable:boolean|undefined
  const tell=(can:boolean)=>{if(previousAvailable!==can){previousAvailable=can;available(can)}}
  function clearPair(){
    for(const sheet of pair){observer.unobserve(sheet);sheet.removeAttribute('data-fit-page')}
    pair=[]
  }
  function clearFit(){
    clearPair()
    story.removeAttribute('data-fit')
    story.style.removeProperty('--wr-fit-width')
    story.style.removeProperty('--wr-fit-scale')
    story.style.removeProperty('--wr-fit-height')
    story.style.removeProperty('--wr-fit-pad')
  }
  function activePair(sheets:HTMLElement[]){
    const focused=document.activeElement?.closest<HTMLElement>('.wr-sheet')
    const active=focused&&story.contains(focused)?focused:editor?.querySelector<HTMLElement>('.ab-block[data-active=true]')?.closest<HTMLElement>('.wr-sheet')
    const page=active?sheets.indexOf(active):-1
    const index=Math.floor(Math.max(0,page)/2)*2
    return sheets.slice(index,index+2)
  }
  function update(){
    tick=0
    const next=story.querySelector<HTMLElement>('.ab-editor')??undefined
    if(editor!==next){
      clearFit()
      if(editor)observer.unobserve(editor)
      editor=next
      if(editor)observer.observe(editor)
    }
    const box=getComputedStyle(story)
    const px=(v:string)=>parseFloat(v)||0
    const top=px(box.paddingTop),bottom=px(box.paddingBottom)
    // This is the container's actual unzoomed content width, including its
    // scrollbar gutter. It uses the same 680px threshold as the spread CSS.
    const width=story.clientWidth-px(box.paddingLeft)-px(box.paddingRight)
    const height=story.clientHeight-top-bottom
    const sheets=editor?Array.from(editor.querySelectorAll<HTMLElement>(':scope>.wr-sheet')):[]
    const can=!!editor&&width>=680&&height>0&&sheets.length>=2&&CSS.supports('overflow','clip')
    tell(can)
    if(!can||!requested||!editor){clearFit();return}
    const nextPair=activePair(sheets)
    if(nextPair.length!==pair.length||nextPair.some((s,i)=>s!==pair[i])){
      clearPair()
      pair=nextPair
      for(const sheet of pair){sheet.dataset.fitPage='true';observer.observe(sheet)}
    }
    story.dataset.fit='true'
    const set=(name:string,value:string)=>{if(story.style.getPropertyValue(name)!==value)story.style.setProperty(name,value)}
    set('--wr-fit-width',width+'px')
    // offsetHeight is unzoomed layout, including authored content and
    // padding. A content-visibility optimized sheet is materialized before
    // measuring; no intrinsic-size placeholder can masquerade as a page.
    const tallest=Math.max(...pair.map(sheet=>sheet.offsetHeight))
    if(!Number.isFinite(tallest)||tallest<=0){clearFit();return}
    const scale=Math.min(1,(height-2)/tallest)
    if(scale<=0){clearFit();return}
    set('--wr-fit-scale',String(scale))
    // Keep the true editorial pages in the DOM so outline navigation and
    // caret geometry remain intact, while centring only the active spread.
    const pad=Math.max(0,(height-tallest*scale)/2)
    set('--wr-fit-pad',pad+'px')
    set('--wr-fit-height',Math.ceil(editor.offsetHeight*scale+2*pad)+'px')
    const frame=story.getBoundingClientRect(),visibleTop=frame.top+story.clientTop+top
    const visibleBottom=frame.top+story.clientTop+story.clientHeight-bottom
    const bounds=pair.map(sheet=>sheet.getBoundingClientRect())
    const first=Math.min(...bounds.map(r=>r.top)),last=Math.max(...bounds.map(r=>r.bottom))
    const centre=(visibleTop+visibleBottom)/2
    const shift=(first+last)/2-centre
    if(Math.abs(shift)>1)story.scrollTop+=shift
  }
  function schedule(){if(!tick)tick=requestAnimationFrame(update)}
  const observer=new ResizeObserver(schedule)
  observer.observe(story)
  const changes=new MutationObserver(schedule)
  changes.observe(story,{subtree:true,childList:true,attributes:true,attributeFilter:['data-active']})
  story.addEventListener('focusin',schedule)
  update()
  return ()=>{
    if(tick)cancelAnimationFrame(tick)
    changes.disconnect()
    story.removeEventListener('focusin',schedule)
    clearFit()
    observer.disconnect()
  }
}
