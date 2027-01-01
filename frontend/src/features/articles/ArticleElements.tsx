import { ExcerptPlayer, LocalExcerpt } from './LocalExcerpt'
import { createPortal } from 'react-dom'
import { MediaPicker } from '../media/Media'
import { included,mediaRule,photoAccess,type Asset } from '../media/mediaStore'
import { cardPreview } from '../catalog/Art'
import { useOperation } from '../../ui/useOperation'
import { decodeFile } from '../media/recordingLibrary'
import { localNamespace } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AudioLines, FileImage, Film, ImagePlus, Plus, ImageIcon, Minus, Link2 } from 'lucide-react'
import { richCSS } from '../typography/richStyle.ts'
import { articleSpans, articleURL, fonts, richParts, tones, type Block } from './articleText.ts'
import { InspectorFold } from '../editor/InspectorFold'
import { sourceArea, type Frame } from './PhotoFraming'
import { displayMath } from './articleMath.ts'

export const labels = {
  paragraph: ['Paragraph','Paragraphe'], h2: ['Heading','Titre'], h3: ['Subheading','Sous-titre'],
  list: ['Bulleted list','Liste à puces'], ordered: ['Numbered list','Liste numérotée'],
  quote: ['Quote','Citation'], callout: ['Callout','Encadré'], image: ['Image','Image'],
  video: ['Video','Vidéo'], audio: ['Audio','Audio'], button: ['Button','Bouton'],
  table:['Table','Tableau'], equation:['Equation','Équation'], divider:['Divider','Séparateur'],
  pagebreak:['Page break','Saut de page'],
}
type Props = { b:Block; fr:boolean; patch:(change:Partial<Block>)=>void; n:number }
export function blockStyle(b: Block): CSSProperties {
  const tone=tones[b.tone || 'info']
  return {textAlign:b.align, fontSize:b.size, lineHeight:b.leading ? b.leading+'%' : undefined,
    fontFamily:b.font && fonts[b.font],
    ...(b.kind==='callout' ? {backgroundColor:'var(--wr-tone-fill,'+tone[0]+')',borderColor:'var(--wr-tone-line,'+tone[1]+')',color:'var(--wr-tone-text,#152b2c)'} : {})}
}
function SpanText({b,from=0,to=b.text.length}:{b:Block;from?:number;to?:number}) {
  if (!b.rich && !b.runs?.length)
    return articleSpans(b.text.slice(from,to)).map(({kind,text,url},i) => {
      if (kind==='bold') return <strong key={i}>{text}</strong>
      if (kind==='italic') return <em key={i}>{text}</em>
      if (kind==='link') return <span className="ab-inline-link" title={url} key={i}>{text}</span>
      return text
    })
  return richParts(b,from,to).map(({value,mark},i) => mark ?
    <span className={mark.href?'ab-inline-link':''} key={i} title={mark.href} style={richCSS(mark)}>{value}</span> : value)
}
function Formula({text}:{text:string}) {
  return <div className="ab-math" role="math" aria-label={text} dangerouslySetInnerHTML={{__html:displayMath(text)}}/>
}
export function MediaPreview({b,fr}:{b:Block;fr:boolean}) {
  const Icon=b.kind==='video'?Film:b.kind==='audio'?AudioLines:FileImage
  return <figure data-layout={b.placement || 'wide'}>
    {b.kind==='image' && b.src ? <img src={b.src} alt={b.alt || ''}/> :
      b.src && (b.kind==='video'||b.kind==='audio') ? <ExcerptPlayer b={b}/> :
      <div className="ab-external"><Icon size={24}/><b>{b.alt || labels[b.kind][fr?1:0]}</b>
        <small>{fr?'Média distant masqué pour votre confidentialité':'Remote media hidden for privacy'}</small>
        {articleURL(b.url) && <small>{b.url}</small>}</div>}
    {b.caption && <figcaption>{b.caption}</figcaption>}
    {b.transcript?.trim()&&['audio','video'].includes(b.kind)&&<details className="ab-media-transcript"><summary>{fr?'Transcription':'Transcript'}</summary><p style={{whiteSpace:'pre-wrap'}}>{b.transcript}</p></details>}
  </figure>
}
export function Reader({blocks,fr,locale}:{blocks:Block[];fr:boolean;locale?:'fr'|'en'}) {
  return <div className="ab-preview" lang={locale ?? (fr?'fr':'en')}>
    {blocks.map(b=>{
      const style=blockStyle(b), key=b.id
      switch(b.kind) {
        case 'image': case 'video': case 'audio': return <MediaPreview key={key} b={b} fr={fr}/>
        case 'divider': return <hr key={key}/>
        case 'pagebreak': return <div key={key} className="ab-break">{fr?'Saut de page':'Page break'}</div>
        case 'table': return <div className="ab-grid" key={key}><table><thead><tr>{b.cells?.[0].map((v,c)=>
          <th key={c} scope="col">{v}</th>)}</tr></thead><tbody>{b.cells?.slice(1).map((row,r)=>
            <tr key={r}>{row.map((v,c)=><td key={c}>{v}</td>)}</tr>)}</tbody></table></div>
        case 'equation': return <Formula text={b.text} key={key}/>
        case 'button': return <div key={key} className="ab-cta"><span title={b.url}>{b.text}</span></div>
        case 'list': case 'ordered': {
          const Tag=b.kind==='list'?'ul':'ol'
          let offset=0
          return <Tag key={key} style={style}>{b.text.split('\n').map((line,i)=>{
            const start=offset
            offset+=line.length+1
            return line.trim() && <li key={i}><SpanText b={b} from={start} to={start+line.length}/></li>
          })}</Tag>
        }
        default: {
          const Tag=b.kind==='quote'?'blockquote':b.kind==='h2'||b.kind==='h3'?b.kind:'p'
          return <Tag key={key} style={style} data-kind={b.kind}><SpanText b={b}/></Tag>
        }
      }
    })}
  </div>
}
export function TableEdit({b,fr,patch,n}:Props) {
  const c=b.cells!
  const t=(en:string,f:string)=>fr?f:en
  return <div className="ab-table-edit">
    <div className="ab-grid"><table><tbody>{c.map((row,r)=>
      <tr key={r}>{row.map((v,j)=><td key={j}><textarea rows={1}
        aria-label={t('Table','Tableau')+' '+n+' · '+(r+1)+' × '+(j+1)}
        placeholder={!r?t('Heading','Titre')+' '+(j+1):''} value={v} maxLength={500}
        onChange={e=>patch({cells:c.map((old,i)=>r===i?old.map((text,col)=>j===col?e.target.value:text):old)})}/></td>)}</tr>)}</tbody></table></div>
    <TableControls b={b} fr={fr} patch={patch}/>
  </div>
}
export function TableControls({b,fr,patch,inspector=false}:Omit<Props,'n'>&{inspector?:boolean}) {
  const c=b.cells!,width=c[0].length
  const t=(en:string,f:string)=>fr?f:en
  function shrink(row:boolean) {
    const values=row?c.at(-1)!:c.map(r=>r.at(-1)!)
    if (values.some(v=>v.trim()) && !window.confirm(t('Remove the values in these cells?','Effacer le contenu de ces cellules ?'))) return
    patch({cells:row?c.slice(0,-1):c.map(r=>r.slice(0,-1))})
  }
  return <div className={inspector?"wr-table-size":"ab-controls"}>
      <button type="button" disabled={c.length>=20} onClick={()=>patch({cells:[...c,Array(width).fill('')]})}><Plus/>{inspector?t('Add row','Ajouter une ligne'):t('Row','Ligne')}</button>
      <button type="button" disabled={width>=8} onClick={()=>patch({cells:c.map(r=>[...r,''])})}><Plus/>{inspector?t('Add column','Ajouter une colonne'):t('Column','Colonne')}</button>
      <button type="button" disabled={c.length===1} onClick={()=>shrink(true)}><Minus/>{inspector?t('Remove last row','Supprimer la dernière ligne'):t('Last row','Dernière ligne')}</button>
      <button type="button" disabled={width===1} onClick={()=>shrink(false)}><Minus/>{inspector?t('Remove last column','Supprimer la dernière colonne'):t('Last column','Dernière colonne')}</button>
    </div>
}
export function EquationEdit({b,fr,patch,n}:Props) {
  const field=useRef<HTMLInputElement>(null)
  function put(value:string) {
    const el=field.current!
    const start=el.selectionStart ?? b.text.length, end=el.selectionEnd ?? start
    const part=b.text.slice(start,end)
    const token=value.replace('x',part || 'x')
    patch({text:b.text.slice(0,start)+token+b.text.slice(end)})
    requestAnimationFrame(()=>{el.focus();el.setSelectionRange(start+token.length,start+token.length)})
  }
  return <div className="ab-formula">
    <Formula text={b.text || 'y=\\frac{x^2}{2}'}/>
    <input ref={field} spellCheck={false} maxLength={2048} value={b.text} aria-label={(fr?'Équation ':'Equation ')+n}
      placeholder="E = mc^2" onChange={e=>patch({text:e.target.value})}/>
    <div className="ab-controls">{['\\frac{x}{2}','\\sqrt{x}','^{2}','_{i}','π','∑','∫','∞','±','≈','≤','≥','×','÷'].map((v,i)=>
      <button key={v} title={v} type="button" onClick={()=>put(v)}>{['x⁄2','√x','x²','xᵢ'][i]||v}</button>)}</div>
  </div>
}

// Decode and re-encode on the installation, stripping EXIF and keeping the
// original out of the draft. No public site is contacted to create a preview.
export async function localPhoto(file:File, frame?:Frame) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>16*1024**2) throw Error()
  const cv=document.createElement('canvas')
  const pic=new Image(), url=URL.createObjectURL(file)
  try {
    pic.src=url
    await pic.decode()
    const {x,y,w,h}=sourceArea(pic.naturalWidth,pic.naturalHeight,frame)
    for (const limit of [1600,1280,980,720]) {
      const scale=Math.min(1,limit/Math.max(w,h))
      cv.width=Math.max(1,Math.round(w*scale))
      cv.height=Math.max(1,Math.round(h*scale))
      const ctx=cv.getContext('2d')!
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,cv.width,cv.height)
      ctx.drawImage(pic,x,y,w,h,0,0,cv.width,cv.height)
      const src=cv.toDataURL('image/jpeg',.86)
      if (src.length<=614400) return src
    }
    throw Error()
  } finally {
    // Return large upload buffers promptly on successful and failed imports.
    cv.width=0;cv.height=0
    pic.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}
export function MediaEdit({b,fr,n,patch,inspector=false,loading,replace,preview,cover,quickSources=false,transcriptEditor=true}:Props&{
  inspector?:boolean;loading?:(value:boolean)=>void;replace?:()=>void;preview?:ReactNode;cover?:boolean;quickSources?:boolean;transcriptEditor?:boolean
}) {
  const t=(en:string,f:string)=>fr?f:en
  const file=useRef<HTMLInputElement>(null)
  const [failure,fail]=useState(false)
  const [reading,read]=useState(false)
  const [library, browse] = useState(false)
  const [includedOpen,showIncluded]=useState(!b.src)
  const [searchIncluded,setSearchIncluded]=useState('')
  const [showAllIncluded,expandIncluded]=useState(false)
  const policy = usePolicy()
  const workspace = localNamespace()
  const beginSource=useOperation(workspace,policy.plan,JSON.stringify(policy.matrix),JSON.stringify(policy.licences),policy.can('assets.read'),policy.enabled('tool.media'))
  const currentPolicy=useRef(policy)
  currentPolicy.current=policy
  const lastPatch=useRef(patch)
  lastPatch.current=patch
  async function addPhoto(f?:File, credit?:string) {
    if (!f) return
    fail(false);read(true);loading?.(true)
    try {
      const src=await localPhoto(f)
      if (file.current && workspace === localNamespace()) {
        const caption = [...new Set([b.caption, credit].filter(Boolean))].join(' · ')
        if (caption.length > 1000) throw Error()
        lastPatch.current({src, url:undefined, caption})
        showIncluded(false)
      }
    } catch {fail(true)} finally { read(false);loading?.(false) }
  }
  // Included sources use their existing on-device photo entitlements. Do not
  // classify these as project assets or bypass the full media library rights.
  const sourceAccess=(a:Asset)=>['tool.media',...photoAccess(mediaRule(a)!)]
  const sourceAllowed=(a:Asset)=>currentPolicy.current.can('assets.read')&&sourceAccess(a).every(k=>currentPolicy.current.enabled(k))
  const permittedIncluded=quickSources&&policy.can('assets.read')&&policy.enabled('tool.media')?included.filter(sourceAllowed):[]
  const sourceName=(a:Asset)=>fr?policy.label(mediaRule(a)!):a.name
  const query=searchIncluded.trim().toLowerCase()
  const matchingIncluded=permittedIncluded.filter(a=>[sourceName(a),a.name,a.category,a.tags].join(' ').toLowerCase().includes(query))
  async function pickIncluded(a:Asset){
    const guard=beginSource()
    if(reading||!sourceAllowed(a)||!sourceAccess(a).every(k=>currentPolicy.current.requireAccess(k)))return
    fail(false);read(true);loading?.(true)
    try{
      const response=await fetch(a.src,{credentials:'same-origin'})
      if(!response.ok)throw Error()
      const blob=await response.blob()
      const src=await localPhoto(new File([blob],a.id+'.jpg',{type:blob.type||'image/jpeg'}))
      guard()
      if(!file.current||workspace!==localNamespace()||!sourceAllowed(a))return
      const caption=[...new Set([b.caption,a.credit].filter(Boolean))].join(' · ')
      if(caption.length>1000)throw Error()
      lastPatch.current({src,url:undefined,caption})
      showIncluded(false)
    }catch{fail(true)}finally{read(false);loading?.(false)}
  }
  const photo=b.kind==='image', button=b.kind==='button', title=labels[b.kind][fr?1:0]
  const imageLayout=t('Image layout','Disposition de l’image')
  const placement=['wide','left','right','behind','front']
  const positions=fr?['Pleine largeur','À gauche du texte','À droite du texte','Derrière la légende','Au premier plan']:
    ['Full width','Wrap left','Wrap right','Behind caption','Foreground']
  const layouts=<select aria-label={inspector?imageLayout:imageLayout+' '+n} value={b.placement||'wide'}
    onChange={e=>patch({placement:e.target.value as Block['placement']})}>
    {placement.map((v,i)=><option value={v} key={v}>{positions[i]}</option>)}
  </select>
  const picture=photo&&<>
    {permittedIncluded.length>0&&<section className="wr-included-sources" role="group" aria-label={t('Included on device','Inclus sur cet appareil')}>
      <button type="button" className="wr-source-toggle" aria-expanded={includedOpen} onClick={()=>showIncluded(v=>!v)}>
        <ImageIcon/>{t('Included on device','Inclus sur cet appareil')}</button>
      {includedOpen&&<>
        <input type="search" aria-label={t('Search included photos','Rechercher les photos incluses')} placeholder={t('Search included photos','Rechercher les photos incluses')} value={searchIncluded} onChange={e=>setSearchIncluded(e.target.value)}/>
        <div className="wr-included-grid">
          {matchingIncluded.slice(0,query||showAllIncluded?matchingIncluded.length:6).map(a=><button type="button"
            className="wr-included-photo" key={a.id} disabled={reading} aria-label={sourceName(a)} title={sourceName(a)} onClick={()=>void pickIncluded(a)}>
            <img src={cardPreview(a.id)} alt=""/><span>{sourceName(a)}</span>
          </button>)}
        </div>
        {!matchingIncluded.length&&<small role="status">{t('No matching included photos.','Aucune photo incluse correspondante.')}</small>}
        {!query&&matchingIncluded.length>6&&<button type="button" onClick={()=>expandIncluded(v=>!v)}>
          {showAllIncluded?t('Show fewer','Afficher moins'):t('Show all included photos','Toutes les photos incluses')}
        </button>}
      </>}
    </section>}
    {preview||(b.src&&(inspector?(!replace&&<img className="wr-photo" src={b.src} alt={b.alt||''}/>):
      <MediaPreview b={{...b,placement:b.placement==='behind'?'behind':'wide'}} fr={fr}/>))}
    <input ref={file} type="file" hidden aria-label={inspector?t('Image file','Fichier image'):t('Local photo','Photo locale')+' '+n}
      accept="image/jpeg,image/png,image/webp" onChange={e=>{void addPhoto(e.target.files?.[0]);e.target.value=''}}/>
    <div className={inspector?'wr-photo-options':'ab-controls'}>
      <button type="button" disabled={reading} onClick={()=>b.src&&replace?replace():file.current?.click()}><ImagePlus/>
        {reading?'…':inspector?(b.src?t('Replace image','Remplacer l’image'):t('Choose image','Choisir une image')):
          b.src?t('Replace photo','Remplacer la photo'):t('Choose photo','Choisir une photo')}</button>
      <button type="button" data-access="tool.media" disabled={reading}
        onClick={()=>{if(policy.requireAccess('tool.media')) browse(true)}}>
        <ImageIcon/>{t('Media library','Médiathèque')}
      </button>
      {library && createPortal(<MediaPicker workspace={workspace} close={()=>browse(false)}
        choose={(url,credit)=>{
          try {
            if (!url.startsWith('data:image/jpeg;base64,')) throw Error()
            void addPhoto(decodeFile(url.slice(23),'image/jpeg','image'),credit)
          } catch { fail(true) }
        }}/>,document.body)}
      {!cover&&!inspector&&<>
        <button data-access="action.articles.featured_image" type="button" aria-pressed={!!b.featured} onClick={()=>patch({featured:!b.featured})}><ImageIcon/>{t('Featured image','Image à la une')}</button>
        {layouts}
      </>}
      {b.src && <button type="button" disabled={reading} onClick={()=>patch({src:undefined})}>
        {inspector?t('Remove image','Retirer l’image'):t('Remove photo','Retirer la photo')}</button>}
    </div>
    {inspector&&<>
      <label>{imageLayout}{layouts}</label>
      <label className="bk-toggle"><input data-access="action.articles.use_as_featured_image" type="checkbox" checked={!!b.featured} onChange={e=>patch({featured:e.target.checked})}/>
        {t('Use as featured image','Utiliser comme image à la une')}</label>
    </>}
    {failure&&<small role="alert">{t('Choose a JPEG, PNG or WebP up to 16 MiB.','Choisissez un JPEG, PNG ou WebP de 16 Mio maximum.')}</small>}
  </>
  const details=<div className={inspector?'wr-media-meta':'ab-meta'}>
    {!photo && !button && <LocalExcerpt loading={loading} key={b.id} b={b} fr={fr} patch={patch}/>}
    <label>{button?t('Button text','Texte du bouton'):photo?t('Alternative text','Texte alternatif'):t('Media title','Titre du média')}
      <input maxLength={button?16000:1000} aria-label={inspector?undefined:title+' '+n+' · '+(button?'Label':photo?'Alt':'Title')} value={button?b.text:b.alt||''}
        onChange={e=>patch(button?{text:e.target.value}:{alt:e.target.value})}/></label>
    {!cover&&<label>{t('Public URL','URL publique')}{b.src && t(' (optional)',' (facultative)')}
      <input aria-label={inspector?undefined:title+' URL '+n} type="url" value={b.url||''} maxLength={2048} placeholder="https://" onChange={e=>patch({url:e.target.value})}/></label>}
    {!button && <label>{t('Caption','Légende')}<input data-access="action.articles.caption" aria-label={inspector?undefined:t('Caption ','Légende ')+n} value={b.caption||''} maxLength={1000} onChange={e=>patch({caption:e.target.value})}/></label>}
    {transcriptEditor&&!photo&&!button&&<label>{t('Transcript (optional)','Transcription (facultative)')}
      <textarea rows={3} maxLength={16000} data-access="action.articles.caption" aria-label={inspector?t('Transcript','Transcription'):t('Transcript ','Transcription ')+n}
        value={b.transcript||''} onChange={e=>patch({transcript:e.target.value||undefined})}/></label>}
    {!!b.url&&!articleURL(b.url)&&<small role="alert">{t('Use a public HTTPS address.','Utilisez une URL HTTPS publique.')}</small>}
  </div>
  if(!inspector)return <div className="ab-media">{picture}{details}</div>
  return <>
    {photo&&b.src&&replace&&<button type="button" className="wr-design-image" onClick={replace}>
      <img src={b.src} alt=""/><span><FileImage size={16}/>{t('Design image','Composer l’image')}</span></button>}
    {photo&&<InspectorFold icon={ImageIcon} title={t('Photo and layout','Photo et disposition')} summary={positions[placement.indexOf(b.placement||'wide')]}>
      {picture}
    </InspectorFold>}
    <InspectorFold icon={button?Link2:photo?FileImage:b.kind==='video'?Film:AudioLines}
      title={button?t('Button link','Lien du bouton'):photo?t('Image details','Détails de l’image'):t('Media details','Détails du média')}
      summary={button?b.text:b.alt}>{details}</InspectorFold>
  </>
}
