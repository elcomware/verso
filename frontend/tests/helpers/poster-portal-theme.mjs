import assert from 'node:assert/strict'

// Verify the actual top-layer dialog, not inherited workspace tokens or
// an approximate bitmap. The palette stays neutral in the detached portal.
export async function checkPosterPortalTheme(dialog,theme) {
  const colors=await dialog.evaluate(el=>{
    const modal=getComputedStyle(el),backdrop=getComputedStyle(el,'::backdrop')
    return {panel:modal.backgroundColor,ink:modal.color,backdrop:backdrop.backgroundColor,blur:backdrop.backdropFilter}
  })
  assert.equal(colors.blur,'blur(3px)','Editor modal scrim should blur the source workspace')
  assert.equal(colors.backdrop,theme==='dark'?'rgba(5, 10, 9, 0.56)':'rgba(16, 22, 21, 0.34)')
  if(theme==='dark'){
    const rgb=value=>value.match(/\d+/g).slice(0,3).map(Number)
    const panel=rgb(colors.panel),ink=rgb(colors.ink)
    assert.ok(Math.max(...panel)-Math.min(...panel)<=12,'Detached editor panel should be neutral graphite: '+colors.panel)
    const l=values=>values.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
    assert.ok((l(ink)+.05)/(l(panel)+.05)>=4.5,'Detached editor text must remain readable')
  }
  console.log(theme,'poster portal',JSON.stringify(colors))
}
