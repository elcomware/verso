import { blockLayers, type LayoutOptions } from '../editor/insertLayouts.ts'
import { stack, validLayers, type Layer } from './layers.ts'
import { inFolder, pathOf, withPath } from './folderTree.ts'
import { formatInfo, type Format, type Page } from '../projects/model.ts'
import { reviseRichText } from '../typography/richStyle.ts'

type LayoutKind = 'columns' | 'three' | 'article' | 'list' | 'briefing' | 'aside' | 'feature' | 'reading'
type Marker = NonNullable<LayoutOptions['marker']>
type Rows = NonNullable<LayoutOptions['rows']>
type Split = NonNullable<LayoutOptions['firstWidth']>
type Entry = {
  kind:LayoutKind; members:Layer[]; grid:boolean; split:boolean; list:boolean
  columns:2|3; rows:Rows; firstWidth:Split; gap:number; padding:number
  align:Layer['align']; marker?:Marker
}
export type InsertTrack = 'column-before' | 'column-after' | 'row-above' | 'row-below'
export type LayoutChange = LayoutOptions & {columns?:2|3; cell?:0|0.5|1; insert?:InsertTrack}
type Edit = {layers:Layer[]} | {error:'changed'|'capacity'|'content'|'size'|'custom'}
type Measure = (layers:Layer[])=>number[]

const listNames='Index Point Divider Index Point Divider Index Point'
const label=(marker:Marker, i:number)=>marker==='letter'?String.fromCharCode(65+i):marker==='bullet'?'•':'0'+(i+1)
const fitted=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,Math.round(n)))
const isBox=new Set(['Paper','Panel','Divider','Rule','Accent'])

// The saved format has no layout metadata. Only recognise an intact pattern
// of roles AND child groups. Never decide by translated or renamed group titles.
export function layoutSettings(page:Page,key:string):Entry|undefined {
  const members=stack(page).filter(l=>inFolder(l,key))
  const [paper,first]=members
  if(!first || paper.folderId!==key || paper.name!=='Paper' || !paper.h ||
    members.some(l=>l.field||l.angle||l.x===undefined||l.y===undefined||!l.w||
      !l.name||l.kind!==(l.name==='Photo'?'image':isBox.has(l.name)?'box':'text')))return
  const depth=pathOf(paper).length
  const role=members.map(l=>l.name).join(' ')
  const child=(l:Layer)=>pathOf(l).length===depth+1&&pathOf(l)[depth-1].id===key
  const scale=paper.w!/.85
  let kind:LayoutKind, rows:Rows=1,columns:2|3=2
  if(/^Paper (?:Masthead Rule )?Heading Column(?: Heading Column)+$/.test(role)){
    const article=first.name==='Masthead'
    const cells=members.slice(article?3:1)
    if(article&&(cells.length!==4||first.folderId!==key||members[2].folderId!==key))return
    const ids=new Set<string>()
    for(let i=0;i<cells.length;i+=2){
      const a=cells[i],b=cells[i+1]
      if(!child(a)||!child(b)||a.folderId!==b.folderId||ids.has(a.folderId!))return
      ids.add(a.folderId!)
    }
    columns=cells.length>=6&&cells[4].x!>cells[2].x!+.01*scale?3:2
    rows=cells.length/(2*columns) as Rows
    if(![1,2,3].includes(rows))return
    kind=article?'article':columns===3?'three':'columns'
  }else if(role==='Paper Photo Headline Caption Panel Label '+listNames){
    if(!members.slice(1).every((l,i)=>child(l)&&l.folderId===members[i<3?1:4].folderId)||
      first.folderId===members[4].folderId)return
    kind='briefing'
  }else{
    if(members.some(l=>l.folderId!==key))return
    if(role==='Paper '+listNames)kind='list'
    else if(role==='Paper Photo Label Headline Caption')kind=first.w!>paper.w!*.8?'feature':'aside'
    else if(role==='Paper Accent Label Reflection Notes')kind='reading'
    else return
  }
  const grid=kind==='columns'||kind==='three'
  const split=kind==='columns'||kind==='article'||kind==='aside'||kind==='briefing'
  const list=kind==='briefing'||kind==='list'
  const left=kind==='article'?members[3]:first
  const right=members[kind==='article'?5:kind==='briefing'?4:grid?3:2]
  const padding=fitted((left.x!-paper.x!)*1080/scale,20,52)
  const gap=fitted((right.x!-left.x!-left.w!)*1080/scale,12,56)
  const ratio=left.w!/(left.w!+right.w!)
  const firstWidth=ratio<.45?40:ratio>.55?60:50
  const text=members.filter(l=>l.kind==='text'&&l.name!=='Index')
  const align=text.every(l=>l.align===text[0].align)?text[0].align:undefined
  const marks=members.filter(l=>l.name==='Index')
  const marker=list?(['number','letter','bullet'] as const).find(m=>
    marks.every((l,i)=>l.en===label(m,i)&&l.fr===label(m,i))):undefined
  return {kind,members,grid,split,list,columns,rows,gap,padding,firstWidth,align,marker}
}

// A smaller grid can discard unmodified starter cells only. Check both
// translations, rich text, paints, custom type, motion and nested names.
function starter(cell:Layer[],reference:Layer[],scale:number,index:number) {
  function style(layer:Layer) {
    const {x,y,w,id,folderName,folderId,ancestors,size,locked,hidden,...values}=layer
    return JSON.stringify(values,Object.keys(values).sort())
  }
  return cell.every((l,i)=>!l.runs&&!l.hidden&&!l.window&&!l.libraryPack&&
    (l.folderName==='Column '+index||l.folderName==='Colonne '+index)&&
    Math.abs(l.size!-reference[i].size!*scale)<.001&&style(l)===style(reference[i]))
}

function restyle(layers:Layer[],patch:LayoutChange) {
  let i=0
  return layers.map(l=>{
    if(l.kind!=='text')return l
    if(l.name!=='Index')return patch.align?{...l,align:patch.align}:l
    if(!patch.marker)return l
    const next=label(patch.marker,i++)
    const runs=l.runs&&{...l.runs}
    if(runs)for(const lang of ['en','fr'] as const){
      if(runs[lang])runs[lang]=reviseRichText(runs[lang]!,l[lang]!,next)
    }
    return {...l,en:next,fr:next,...(runs?{runs}:{})}
  })
}

// Only the geometry is taken from the insert recipe. Retained layers keep
// their IDs, links, rich runs, crop settings, local colours and effects.
export function changeLayout(page:Page,key:string,format:Format,patch:LayoutChange,measure?:Measure):Edit{
  const state=layoutSettings(page,key)
  if(!state||state.members.some(l=>l.locked))return {error:'changed'}
  const {members,kind,grid}=state
  if(patch.marker&&!state.marker)return {error:'custom'}
  const prependColumn=patch.insert==='column-before'
  const prependRow=patch.insert==='row-above'
  if(patch.insert){
    if(!grid)return {error:'changed'}
    const column=prependColumn||patch.insert==='column-after'
    if(column?state.columns===3:state.rows===3)return {error:'capacity'}
    patch=column?{...patch,columns:3}:{...patch,rows:(state.rows+1) as Rows}
  }
  const layers=stack(page),start=layers.indexOf(members[0])
  const commit=(next:Layer[]):Edit=>{
    if(next.length>64)return {error:'capacity'}
    return validLayers({...page,layers:next})?{layers:next}:{error:'size'}
  }
  if(!patch.rows&&!patch.columns&&!patch.firstWidth&&patch.cell===undefined&&patch.gap===undefined&&patch.padding===undefined){
    const next=layers.slice()
    restyle(members,patch).forEach((l,i)=>next[layers.indexOf(members[i])]=l)
    return commit(next)
  }
  if(!members.every((l,i)=>l===layers[start+i]))return {error:'changed'}
  const options:LayoutOptions={rows:state.rows,gap:state.gap,padding:state.padding,firstWidth:state.firstWidth,
    align:state.align,marker:state.marker,...patch}
  const paper=members[0],prefix=pathOf(paper)
  const width=paper.w!/.85
  const cols=patch.columns??state.columns
  const target=grid?(cols===3?'three':'columns'):kind
  const photo=members.find(l=>l.kind==='image')?.photo
  const recipe=blockLayers(target,page,format,photo,options)
  const seed=recipe[0]
  const [pw,ph]=formatInfo(format)
  const vertical=width*Math.min(1/1000,pw/(1080*ph))
  const retained:(Layer|undefined)[]=members.slice()
  if(grid&&(state.columns!==cols||options.rows!==state.rows)){
    const old=blockLayers(kind,page,format,undefined,{rows:state.rows,align:state.align})
    const slots:(Layer[]|undefined)[]=Array((recipe.length-1)/2).fill(undefined)
    const extra:Layer[][]=[]
    const spare=new Set<Layer[]>()
    const defaults=new Set<string>()
    for(let i=0;i<(members.length-1)/2;i++){
      const col=i%state.columns+Number(prependColumn),row=Math.floor(i/state.columns)+Number(prependRow)
      const pos=row*cols+col
      const at=i*2+1,cell=members.slice(at,at+2)
      const initial=!page.containers?.some(c=>c.id===cell[0].folderId)&&starter(cell,old.slice(at,at+2),width,i+1)
      if(initial)defaults.add(cell[0].folderId!)
      if(col<cols&&pos<slots.length){
        slots[pos]=cell
        if(initial)spare.add(cell)
      }else if(!initial)extra.push(cell)
    }
    // Move an edited trailing cell into an empty slot before considering a
    // reduction unsafe. Never silently replace edited text with defaults.
    for(const cell of extra){
      let at=slots.indexOf(undefined)
      if(at<0)for(let j=slots.length-1;j>=0;j--){
        const candidate=slots[j]
        if(candidate&&spare.has(candidate)){at=j;break}
      }
      if(at<0)return {error:'content'}
      slots[at]=cell
    }
    // Only intact placeholders adopt the recipe’s compact type when the
    // density changes. Edited text and custom styles keep their own sizes.
    const updated=slots.flatMap((cell,i)=>cell?.map((l,j)=>{
      const number=(members.indexOf(cell[0])+1)/2
      const autoName=(l.folderName==='Column '+number||l.folderName==='Colonne '+number)&&
        !page.containers?.some(c=>c.id===l.folderId)
      return {...l,
        ...(autoName?{folderName:l.folderName!.replace(/\d+$/,String(i+1))}:{}),
        ...(defaults.has(l.folderId!)?{size:Math.max(8,recipe[1+i*2+j].size!*width)}:{})}
    })??[undefined,undefined])
    retained.splice(1,retained.length-1,...updated)
  }
  const placed=recipe.map((shape,i)=>{
    const old=retained[i]
    const l=old??withPath({...shape,size:Math.max(8,shape.size!*width)},[...prefix,...pathOf(shape)])
    return {...l,x:paper.x!+(shape.x!-seed.x!)*width,y:(shape.y!-seed.y!)*width,
      w:shape.w!*width,...(shape.h?{h:Math.max(.001,shape.h*width)}:{})}
  })
  if(kind==='list'){
    const left=paper.x!+options.padding!*width/1080
    const right=paper.x!+paper.w!-options.padding!*width/1080
    for(const l of placed.slice(1)){
      l.x=l.name==='Point'?left+(.105+options.gap!/1080)*width:left
      if(l.name!=='Index')l.w=right-l.x
    }
  }
  let height=seed.h!*width
  if(grid&&measure){
    const heights=measure(placed)
    const minHeight=options.rows===1?(420-2*options.padding!)*vertical:215*vertical
    let cellHeight=minHeight
    const offsets:number[]=[]
    for(let i=1;i<placed.length;i+=2){
      const lead=Math.max(placed[i+1].y-placed[i].y,heights[i]+8*vertical)
      offsets.push(lead)
      cellHeight=Math.max(cellHeight,lead+heights[i+1]+12*vertical)
    }
    const count=options.rows!,gap=options.gap!*vertical
    height=2*options.padding!*vertical+count*cellHeight+(count-1)*gap
    for(let i=1;i<placed.length;i+=2){
      const index=(i-1)/2,lead=offsets[index]
      const room=cellHeight-lead-heights[i+1]
      placed[i].y=options.padding!*vertical+Math.floor(index/cols)*(cellHeight+gap)+(patch.cell??0)*room
      placed[i+1].y=placed[i].y+lead
    }
  }
  if(height>1+1e-8)return {error:'size'}
  placed[0].h=Math.min(1,height)
  const y=Math.max(0,Math.min(1-height,paper.y!+(paper.h!-height)/2))
  for(const l of placed)l.y+=y
  const next=restyle(placed,patch)
  if(next.some(l=>l.x!+l.w!>1.00001||l.y!+(l.h??0)>1.00001))return {error:'size'}
  return commit([...layers.slice(0,start),...next,...layers.slice(start+members.length)])
}
