import assert from 'node:assert/strict'

// Measure rendered SVG colour against its actual opaque surface in the
// browser, including both detached dialogs and navigation. Labels are separate.
async function measureIcons(scope,action){
  return scope.locator(action?'svg[data-action-icon]':'svg[data-category-icon]').evaluateAll(async (nodes,action)=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    function rgba(value){
      ctx.clearRect(0,0,1,1);ctx.fillStyle='transparent';ctx.fillStyle=value;ctx.fillRect(0,0,1,1)
      return [...ctx.getImageData(0,0,1,1).data]
    }
    function luminance(rgb){
      return rgb.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
        .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0)
    }
    return Promise.all(nodes.filter(node=>!node.closest('button:disabled,[aria-disabled=true]')&&node.getBoundingClientRect().width>0).map(async node=>{
      const style=getComputedStyle(node),probe=document.createElement('i')
      const variable=action?'--sv-action-color':'--sv-category-color'
      probe.style.color='var('+variable+')'
      // Keep the probe outside SVG; copy its actual resolved category role.
      probe.style.setProperty(variable,node.style.getPropertyValue(variable))
      document.body.append(probe)
      const emphasized=action&&!!node.closest('button[aria-pressed=true],button[aria-current],button.pe-btn[aria-expanded=true],button.pe-btn.black,button.sb.dark,button.pe-export-action,.ab-add>button')
      const quiet=action&&!!node.closest('.sv-ribbon .sv-group-actions')
      if(quiet)probe.style.color=node.closest('button')?.matches(':hover:enabled,[aria-pressed=true],[aria-expanded=true]')?'var(--sv-accent)':'var(--sv-muted)'
      const role=quiet?getComputedStyle(probe).color:emphasized?getComputedStyle(node.parentElement).color:getComputedStyle(probe).color
      probe.remove()
      let bg
      for(let el=node.parentElement;el;el=el.parentElement){
        const sample=rgba(getComputedStyle(el).backgroundColor)
        if(sample[3]===255){bg=sample;break}
      }
      if(!bg){const p=document.createElement('i');p.style.backgroundColor='var(--sv-panel)';document.body.append(p);bg=rgba(getComputedStyle(p).backgroundColor);p.remove()}
      const a=luminance(rgba(style.color)),b=luminance(bg)
      return {kind:node.getAttribute(action?'data-action-icon':'data-category-icon'),color:style.color,role,emphasized,quiet,
        ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),fill:style.fill,stroke:style.stroke,
        object:node.hasAttribute('data-destination-art'),stage:node.hasAttribute('data-stage-art'),
        facets:[...node.querySelectorAll('[data-facet]')].map(path=>({kind:path.getAttribute('data-facet'),opacity:Number(getComputedStyle(path).fillOpacity),fill:getComputedStyle(path).fill}))}
    }))
  },action)
}
export async function categoryIcons(scope,expected){
  const glyphs=await measureIcons(scope,false)
  const map={}
  for(const glyph of glyphs){
    assert.equal(glyph.color,glyph.role,'Semantic category colour: '+glyph.kind)
    assert.equal(glyph.stroke,glyph.role,'Category outline uses same role: '+glyph.kind)
    assert.ok(glyph.ratio>=3,'Icon-to-surface contrast >= 3:1: '+JSON.stringify(glyph))
    if(glyph.stage)assert.ok(glyph.facets.some(f=>f.kind==='strong'&&f.opacity>=.6&&f.fill!=='none')&&glyph.facets.some(f=>f.kind==='face'&&f.opacity<=.25&&f.fill!=='none'),'Stage artwork has real coloured facets: '+glyph.kind)
    else assert.notEqual(glyph.fill,'none','Two-tone category fill: '+glyph.kind)
    if(['home','projects','planner','media','brand','packs','channels','settings','help','new-content','trash'].includes(glyph.kind)){
      assert.ok(glyph.object&&glyph.facets.some(f=>f.kind==='strong'&&f.opacity>=.6)&&
        glyph.facets.some(f=>f.kind==='face'&&f.opacity<=.25),'Destination uses deliberate primary and secondary object facets: '+glyph.kind)
    }
    map[glyph.kind]=glyph.color
  }
  for(const key of expected)assert.ok(map[key],'Category visible: '+key)
  return map
}


export async function actionIcons(scope,expected){
  const glyphs=await measureIcons(scope,true)
  const map={}
  for(const glyph of glyphs){
    assert.equal(glyph.color,glyph.role,'Semantic action colour (or strong action foreground): '+JSON.stringify(glyph))
    assert.equal(glyph.stroke,glyph.role,'Action outline uses actual semantic foreground')
    assert.ok(glyph.ratio>=3,'Action icon-to-surface contrast >= 3:1: '+JSON.stringify(glyph))
    if(glyph.quiet)assert.equal(glyph.fill,'none','Dense command ribbon uses restrained line glyphs')
    if(!glyph.emphasized)map[glyph.kind]=glyph.color
  }
  for(const role of expected)assert.ok(map[role],'Actual action colour visible: '+role)
  return map
}
