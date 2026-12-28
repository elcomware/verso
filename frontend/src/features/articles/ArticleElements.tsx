import { useRef, useState, type CSSProperties } from 'react'
import { AudioLines, FileImage, Film, ImagePlus, Plus, ImageIcon, Minus } from 'lucide-react'
import { richCSS } from '../typography/richStyle.ts'
import { articleSpans, articleURL, fonts, richParts, tones, type Block } from './articleText.ts'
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
      <div className="ab-external"><Icon size={24}/><b>{b.alt || labels[b.kind][fr?1:0]}</b>
        <small>{fr?'Média distant masqué pour votre confidentialité':'Remote media hidden for privacy'}</small>
        {articleURL(b.url) && <small>{b.url}</small>}</div>}
    {b.caption && <figcaption>{b.caption}</figcaption>}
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
  const c=b.cells!,width=c[0].length
  const t=(en:string,f:string)=>fr?f:en
  function shrink(row:boolean) {
    const values=row?c.at(-1)!:c.map(r=>r.at(-1)!)
    if (values.some(v=>v.trim()) && !window.confirm(t('Remove the values in these cells?','Effacer le contenu de ces cellules ?'))) return
    patch({cells:row?c.slice(0,-1):c.map(r=>r.slice(0,-1))})
  }
  return <div className="ab-table-edit">
    <div className="ab-grid"><table><tbody>{c.map((row,r)=>
      <tr key={r}>{row.map((v,j)=><td key={j}><textarea rows={1}
        aria-label={t('Table','Tableau')+' '+n+' · '+(r+1)+' × '+(j+1)}
        placeholder={!r?t('Heading','Titre')+' '+(j+1):''} value={v} maxLength={500}
        onChange={e=>patch({cells:c.map((old,i)=>r===i?old.map((text,col)=>j===col?e.target.value:text):old)})}/></td>)}</tr>)}</tbody></table></div>
    <div className="ab-controls">
      <button type="button" disabled={c.length>=20} onClick={()=>patch({cells:[...c,Array(width).fill('')]})}><Plus/>{t('Row','Ligne')}</button>
      <button type="button" disabled={width>=8} onClick={()=>patch({cells:c.map(r=>[...r,''])})}><Plus/>{t('Column','Colonne')}</button>
      <button type="button" disabled={c.length===1} onClick={()=>shrink(true)}><Minus/>{t('Last row','Dernière ligne')}</button>
      <button type="button" disabled={width===1} onClick={()=>shrink(false)}><Minus/>{t('Last column','Dernière colonne')}</button>
    </div>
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
export async function localPhoto(file:File) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>16*1024**2) throw Error()
  const cv=document.createElement('canvas')
  const pic=new Image(), url=URL.createObjectURL(file)
  try {
    pic.src=url
    await pic.decode()
    for (const limit of [1600,1280,980,720]) {
      const scale=Math.min(1,limit/Math.max(pic.naturalWidth,pic.naturalHeight))
      cv.width=Math.max(1,Math.round(pic.naturalWidth*scale))
      cv.height=Math.max(1,Math.round(pic.naturalHeight*scale))
      const ctx=cv.getContext('2d')!
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,cv.width,cv.height)
      ctx.drawImage(pic,0,0,cv.width,cv.height)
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
export function MediaEdit({b,fr,n,patch}:Props) {
  const t=(en:string,f:string)=>fr?f:en
  const file=useRef<HTMLInputElement>(null)
  const [failure,fail]=useState(false)
  const [reading,read]=useState(false)
  const lastPatch=useRef(patch)
  lastPatch.current=patch
  async function addPhoto(f?:File) {
    if (!f) return
    fail(false);read(true)
    try {
      const src=await localPhoto(f)
      if (file.current) lastPatch.current({src, url:undefined})
    } catch {fail(true)} finally { read(false) }
  }
  const photo=b.kind==='image', button=b.kind==='button', title=labels[b.kind][fr?1:0]
  return <div className="ab-media">
    {photo && <>
      {b.src && <MediaPreview b={{...b,placement:b.placement==='behind'?'behind':'wide'}} fr={fr}/>}
      <input ref={file} type="file" hidden aria-label={t('Local photo','Photo locale')+' '+n} accept="image/jpeg,image/png,image/webp"
        onChange={e=>{void addPhoto(e.target.files?.[0]);e.target.value=''}}/>
      <div className="ab-controls">
        <button type="button" disabled={reading} onClick={()=>file.current?.click()}><ImagePlus/>{reading?'…':b.src?t('Replace photo','Remplacer la photo'):t('Choose photo','Choisir une photo')}</button>
        <button type="button" aria-pressed={!!b.featured} onClick={()=>patch({featured:!b.featured})}><ImageIcon/>{t('Featured image','Image à la une')}</button>
        <select aria-label={t('Image layout','Disposition de l’image')+' '+n} value={b.placement||'wide'} onChange={e=>patch({placement:e.target.value as Block['placement']})}>
          {['wide','left','right','behind','front'].map((v,i)=><option value={v} key={v}>{(fr?
            ['Pleine largeur','À gauche du texte','À droite du texte','Derrière la légende','Au premier plan']:
            ['Full width','Wrap left','Wrap right','Behind caption','Foreground'])[i]}</option>)}
        </select>
        {b.src && <button type="button" onClick={()=>patch({src:undefined})}>{t('Remove photo','Retirer la photo')}</button>}
      </div>
    </>}
    <div className="ab-meta">
      <label>{button?t('Button text','Texte du bouton'):photo?t('Alternative text','Texte alternatif'):t('Media title','Titre du média')}
        <input maxLength={button?16000:1000} aria-label={title+' '+n+' · '+(button?'Label':photo?'Alt':'Title')} value={button?b.text:b.alt||''}
          onChange={e=>patch(button?{text:e.target.value}:{alt:e.target.value})}/></label>
      <label>{t('Public URL','URL publique')}{b.src && t(' (optional)',' (facultative)')}
        <input aria-label={title+' URL '+n} type="url" value={b.url||''} maxLength={2048} placeholder="https://" onChange={e=>patch({url:e.target.value})}/></label>
      {!button && <label>{t('Caption','Légende')}<input aria-label={t('Caption ','Légende ')+n} value={b.caption||''} maxLength={1000} onChange={e=>patch({caption:e.target.value})}/></label>}
    </div>
    {(failure || (!!b.url&&!articleURL(b.url))) && <small role="alert">{failure?t('Choose a JPEG, PNG or WebP up to 16 MiB.','Choisissez un JPEG, PNG ou WebP de 16 Mio maximum.'):t('Use a public HTTPS address.','Utilisez une URL HTTPS publique.')}</small>}
  </div>
}
