import assert from 'node:assert/strict'
// Measure the actual computed selected control and opaque painted background,
// not just an assigned class or token. Tabs must keep their flat underline.
export async function inspectorColour(scope,role,tab=false){
 const m=await scope.evaluate((el,{role,tab})=>{
  const css=getComputedStyle(el)
  const probe=document.createElement('i');probe.style.color='var(--sv-category-'+role+')'
  el.append(probe);const expected=getComputedStyle(probe).color;probe.remove()
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const rgba=v=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=v;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]}
  const lum=rgb=>rgb.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0)
  let bg
  for(let n=el;n;n=n.parentElement){const c=rgba(getComputedStyle(n).backgroundColor);if(c[3]===255){bg=c;break}}
  const a=lum(rgba(css.color)),b=lum(bg)
  return {actual:css.color,expected,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),
    border:css.borderBottomWidth,underline:css.borderBottomColor,radius:css.borderRadius,tab}
 },{role,tab})
 assert.equal(m.actual,m.expected,'Actual inspector semantic role: '+JSON.stringify(m))
 assert.ok(m.ratio>=(tab?4.5:3),'Inspector control contrast: '+JSON.stringify(m))
 if(tab)assert.deepEqual([m.border,m.underline,m.radius],['2px',m.expected,'0px'])
}
