import assert from 'node:assert/strict'

// Check the actual marker separately from the functional pointer target.
// Do not replace existing drag/keyboard/resize assertions with this.
export async function thinGrip(handle, requireHit=true) {
  await handle.waitFor()
  const info=await handle.evaluate(el=>{
    const r=el.getBoundingClientRect(),style=getComputedStyle(el),mark=getComputedStyle(el,'::after'),before=getComputedStyle(el,'::before')
    const axis=el.getAttribute('aria-orientation')
    return {axis,name:el.getAttribute('aria-label'),tab:el.tabIndex,width:r.width,height:r.height,cursor:style.cursor,
      markWidth:parseFloat(mark.width),markHeight:parseFloat(mark.height),image:mark.backgroundImage,
      border:parseFloat(mark.borderTopWidth),shadow:mark.boxShadow,pointer:mark.pointerEvents,
      oldDots:before.backgroundImage.includes('radial-gradient'),
      hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}
  })
  const vertical=info.axis==='vertical'
  assert.ok(info.name&&info.tab===0)
  assert.equal(info.cursor,vertical?'col-resize':'row-resize')
  assert.ok(vertical?info.width>=10&&info.height>=28:info.height>=10&&info.width>=28,'Keep the real usable pointer target')
  assert.equal(info.markWidth,vertical?3:28)
  assert.equal(info.markHeight,vertical?24:3)
  assert.match(info.image,/^radial-gradient\(/,'The thin marker has subtle contrast grip dots, not a dotted pill')
  assert.equal(info.border,0)
  assert.equal(info.shadow,'none')
  assert.equal(info.pointer,'none')
  assert.equal(info.oldDots,false)
  if(requireHit)assert.ok(info.hit,info.name+' is hit-testable')
}
