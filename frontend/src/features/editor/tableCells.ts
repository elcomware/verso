import { mix, neutral, readable } from '../brand/brand.ts'
import { inFolder } from '../layers/folderTree.ts'
import { revise, stack, validLayers, type Layer } from '../layers/layers.ts'
import { formatInfo, id, type Format, type Page } from '../projects/model.ts'
import { compose } from '../rendering/scene'
import { writingTop } from './writingBlocks.ts'

const inset=.05
function address(r:number,c:number,fr:boolean) {
  const code=String.fromCharCode(65+c)+(r+1)
  return {id:'cell-'+code+'-'+id(),name:(fr?'Tableau':'Table')+' · '+code}
}

// The ID survives a manual layer rename. Design's duplicate and paste paths
// deliberately replace IDs and append a numbered copy suffix to layer names.
function role(l:Layer) {
  return l.id.match(/^cell-([A-H])([1-9]|1[0-9]|20)-[a-f0-9]{32}$/)??
    l.name?.match(/^(?:Tableau|Table) · ([A-H])([1-9]|1[0-9]|20) copy(?: [0-9]+)?$/)
}
// Each cell is a native text layer. Its frame, timing, translations and rich
// text go through the same save, copy, animation and export paths as any title.
export function makeTable(page:Page,format:Format,fr:boolean):Layer[] {
  const free=64-stack(page).length
  const cols=free>=9?3:2,rows=free>=6?3:2
  const folderId=id(),folderName=fr?'Tableau':'Table'
  const [w,h]=formatInfo(format),height=1080*h/w
  const brand=page.brand??neutral
  const head=readable(brand,true)
  const width=.84/cols,size=30,leading=1.2
  const dy=(size*leading*Math.min(1,height/1000)+width*1080*2*inset)/height
  const top=writingTop(compose(page,format,fr?'fr':'en'),rows*dy)
  return Array.from({length:rows*cols},(_,i)=>{
    const c=i%cols,r=Math.floor(i/cols)
    return {
      ...address(r,c,fr),kind:'text',folderId,folderName,en:'',fr:'',
      x:.08+c*width,y:top+r*dy,w:width,leading,size,bold:r===0,
      padding:{left:inset,right:inset,top:inset,bottom:inset},
      ink:r?brand.ink:brand.paper,textBackground:r?mix(brand.paper,head,r%2?.035:.085):head,
      frameInk:mix(brand.paper,head,r?.23:.8),frameWidth:1,
    }
  })
}

type Grid={cells:Layer[][];folder:string;locked:boolean;aligned:boolean}

// A group may be renamed, duplicated, reordered or nested inside another.
// Only intact rectangular sets of cell roles should offer structural edits.
export function writingTable(page:Page,selected?:Layer):Grid|undefined {
  if(!selected?.folderId||selected.kind!=='text'||!role(selected))return
  const folder=selected.folderId
  const members=stack(page).filter(l=>inFolder(l,folder))
  const cells:Layer[][]=[]
  let cols=0
  for(const l of members){
    const cell=role(l)
    if(!cell||l.kind!=='text'||l.folderId!==folder||l.field||l.x==null||l.y==null||!l.w||l.hidden)return
    const r=Number(cell[2])-1,c=cell[1].charCodeAt(0)-65
    const row=cells[r]??=[]
    if(row[c])return
    row[c]=l
    cols=Math.max(cols,c+1)
  }
  if(!members.some(l=>l.id===selected.id)||members.length!==cols*cells.length)return
  const aligned=cells.every((row,r)=>row.every((l,c)=>!l.angle&&
    Math.abs(l.x!-cells[0][0].x!-c*cells[0][0].w!)<.00001&&
    Math.abs(l.w!-cells[0][0].w!)<.00001&&Math.abs(l.y!-row[0].y!)<.00001&&
    (!r||row[0].y!>cells[r-1][0].y!)))&&!page.containers?.some(node=>node.id===folder&&node.layout)
  return {cells,folder,locked:members.some(l=>l.locked),aligned}
}

export type TableEdit={axis:'rows'|'columns';delta:1|-1}|{cell:string;value:string}
export function canResize(page:Page,table:Grid,edit:Extract<TableEdit,{axis:string}>) {
  const {cells,locked,aligned}=table
  const row=edit.axis==='rows',n=row?cells.length:cells[0].length
  return !locked&&aligned&&(edit.delta<0?n>1:
    n<(row?20:8)&&stack(page).length+(row?cells[0].length:cells.length)<=64)
}

// Measure wrapped text in both translations before positioning the next row.
// Keep the preferred type size and horizontal inset on every retained cell.
function arrange(page:Page,format:Format,cells:Layer[][]) {
  const layers=cells.flat()
  const measure={...page,layers}
  const {items,h}=compose(measure,format,'en')
  const french=compose(measure,format,'fr').items
  const sizes=items.map(({h,w,l},i)=>Math.max(h,french[i].h)-w*((l.padding?.top??0)+(l.padding?.bottom??0)))
  // Only auto-balance the standard symmetric insets. An asymmetric or
  // cleared inset is deliberate artwork and remains exactly as designed.
  const adjust=items.map(({l:{padding:p}})=>p&&p.top===p.bottom&&p.top>=inset-1e-8)
  const heights=cells.map((row,r)=>Math.max(...row.map((_,c)=>{
    const i=r*row.length+c
    return adjust[i]?sizes[i]+2*inset*items[i].w:Math.max(items[i].h,french[i].h)
  })))
  const total=heights.reduce((a,b)=>a+b,0)/h
  if(total>1)return
  let y=Math.min(cells[0][0].y!,1-total)
  return cells.flatMap((row,r)=>{
    const result=row.map((l,c)=>{
      const i=r*row.length+c
      if(!adjust[i])return {...l,y}
      const pad=Math.min(.4,Math.max(0,(heights[r]-sizes[i])/(items[i].w*2)))
      const gap=l.padding
      if(gap&&Math.abs(l.y!-y)<1e-8&&Math.abs(gap.top-pad)<1e-8&&Math.abs(gap.bottom-pad)<1e-8)return l
      return {...l,y,padding:{left:gap?.left??0,right:gap?.right??0,top:pad,bottom:pad}}
    })
    y+=heights[r]/h
    return result
  })
}

export function editTable(page:Page,format:Format,fr:boolean,selected:Layer,edit:TableEdit) {
  const grid=writingTable(page,selected)
  if(!grid||grid.locked)return
  const {cells,folder}=grid,source=stack(page)
  const index=cells.flat().findIndex(l=>l.id===selected.id)
  const width=cells[0].length
  let selection=selected.id
  if('cell' in edit){
    const cell=cells.flat().find(l=>l.id===edit.cell)
    if(!cell||edit.value.length>4000)return
    const patch=revise(page,cell,fr?'fr':'en',edit.value)
    const next=patch.layers!.find(l=>l.id===cell.id)!
    const row=cells.find(row=>row.includes(cell))!
    row[row.indexOf(cell)]=next
  }else{
    if(!canResize(page,grid,edit))return
    const row=edit.axis==='rows'
    const rows=cells.length+(row?edit.delta:0),cols=width+(row?0:edit.delta)
    const first=cells[0][0],w=first.w!*width/cols
    selection=cells[Math.min(rows-1,Math.floor(index/width))][Math.min(cols-1,index%width)].id
    cells.length=rows
    for(let r=0;r<rows;r++){
      const line=cells[r]??=[]
      line.length=cols
      for(let c=0;c<cols;c++){
        let l=line[c]
        if(!l){
          // Alternate body rows inherit the corresponding stripe. A new
          // cell must not accidentally copy a neighbour's timed handwriting.
          const peer=row?cells[r>2?r-2:r-1][c]:line[c-1]
          l={...peer,...address(r,c,fr),en:'',fr:'',runs:undefined,
            motion:undefined,window:undefined,entrance:undefined,entranceDelay:undefined,entranceDuration:undefined}
          if(row&&r===1) {
            const brand=page.brand??neutral
            l={...l,bold:false,ink:brand.ink,textBackground:brand.paper,frameInk:mix(brand.paper,brand.ink,.2)}
          }
        }
        if(w<(l.limits?.minW??.01)||w>(l.limits?.maxW??1))return
        line[c]={...l,x:first.x!+w*c,w}
      }
    }
  }
  const placed=grid.aligned?arrange(page,format,cells):undefined
  // Manual positioning in Design takes precedence. Long copy always remains
  // editable, including when it needs more room than this artboard provides.
  if(!placed&&!('cell' in edit))return
  const edits=new Map((placed??cells.flat()).map(l=>[l.id,l]))
  const layers=source.flatMap(l=>{
    if(l.folderId!==folder)return [l]
    const next=edits.get(l.id)
    edits.delete(l.id)
    return next?[next]:[]
  })
  if(edits.size){
    const last=layers.map(l=>l.folderId).lastIndexOf(folder)
    layers.splice(last+1,0,...edits.values())
  }
  if(validLayers({...page,layers}))return {layers,selection}
}
