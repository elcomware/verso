import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { AtSign, Bold, Hash, Italic, List, ListOrdered, RemoveFormatting, Underline } from 'lucide-react'
import { StyledCaption } from './StyledCaption'
import { continueList, emphasise, listEdit, matchingStyles, prefixEdit, reviseCaption, type CaptionDraft,
  type CaptionEdit, type Emphasis } from './captionEdit'
import './captionField.css'

type Props=CaptionDraft & {
  label:ReactNode
  ariaLabel?:string
  labelClass?:string
  field?: RefObject<HTMLTextAreaElement|null>
  placeholder?:string
  rows:number
  maxLength?:number
  disabled?:boolean
  readOnly?:boolean
  fr:boolean
  network?:string
  custom?:boolean
  queued?:boolean
  persisted?:boolean
  onFocus?:()=>void
  change:(draft:CaptionDraft)=>void
}

// Shared by the editor, article and book share sheets, and both common and
// per-account planner captions. Prefixes are ordinary editable characters.
// Only an explicit manual formatted copy carries HTML to another editor.
export function CaptionField({label,ariaLabel,labelClass,field,placeholder,rows,maxLength,disabled,readOnly,
  fr,network,custom,queued,persisted,onFocus,change,text,styles}:Props) {
  const input=useRef<HTMLTextAreaElement>(null)
  const [notice,say]=useState('')
  const t=(en:string,f:string)=>fr?f:en
  const draft={text,styles:matchingStyles(text,styles)}
  const scope=custom?t('Custom caption','Légende personnalisée')+' · ':''
  const selection=():CaptionEdit=>({...draft,start:input.current?.selectionStart??0,end:input.current?.selectionEnd??0})
  function apply(next:CaptionEdit) {
    const el=input.current
    if(!el || disabled || readOnly)return
    if(maxLength && next.text.length>maxLength)return say(t('Shorten this caption first.','Raccourcissez la légende.'))
    if((next.styles?.length??0)>1024)return say(t('Too many style changes.','Trop de changements de style.'))
    say('')
    change(next)
    el.focus()
    requestAnimationFrame(()=>{if(el.isConnected)el.setSelectionRange(next.start,next.end)})
  }
  function mark(kind:Emphasis) {
    const current=selection()
    if(current.start===current.end){
      input.current?.focus()
      say(t('Select words to format for copying.','Sélectionnez les mots à mettre en forme pour la copie.'))
      return
    }
    apply(emphasise(current,kind))
  }
  function keys(e:KeyboardEvent<HTMLTextAreaElement>) {
    if(readOnly||disabled||e.nativeEvent.isComposing||e.altKey)return
    if(e.ctrlKey||e.metaKey){
      const kind=({b:'bold',i:'italic',u:'underline'} as const)[e.key.toLowerCase() as 'b'|'i'|'u']
      if(kind){e.preventDefault();e.stopPropagation();mark(kind)}
    } else if(e.key==='Enter'&&!e.shiftKey){
      const next=continueList(selection())
      if(next){e.preventDefault();e.stopPropagation();apply(next)}
    }
  }
  const actions=[
    [List,t('Bullets','Liste à puces'),()=>apply(listEdit(selection(),false))],
    [ListOrdered,t('Numbered list','Liste numérotée'),()=>apply(listEdit(selection(),true))],
    [Hash,t('Hashtag','Mot-dièse'),()=>apply(prefixEdit(selection(),'#'))],
    [AtSign,t('Mention','Mention'),()=>apply(prefixEdit(selection(),'@'))],
    [Bold,t('Bold','Gras'),()=>mark('bold')],
    [Italic,t('Italic','Italique'),()=>mark('italic')],
    [Underline,t('Underline','Souligné'),()=>mark('underline')],
  ] as const
  return <>
    <label className={labelClass}>{label}
      <textarea ref={el=>{input.current=el;if(field)field.current=el}} aria-label={ariaLabel}
        rows={rows} maxLength={maxLength} disabled={disabled} readOnly={readOnly}
        dir="auto" value={text} placeholder={placeholder} onFocus={onFocus} onKeyDown={keys}
        onChange={e=>{say('');change(reviseCaption(draft,e.currentTarget.value))}}/>
    </label>
    {!readOnly&&<section className="cap-format">
      <div role="group" aria-label={scope+t('Caption tools','Outils de légende')}>
        {actions.map(([Icon,name,run],i)=><button key={name} type="button"
          onMouseDown={e=>e.preventDefault()} onClick={run}
          disabled={disabled} aria-label={scope+name} title={name+(i>=4?t(' · Manual copy',' · Copie manuelle'):'')}>
          <Icon size={15} aria-hidden/>
        </button>)}
      </div>
      {notice && <span role="status">{notice}</span>}
      {draft.styles && <div className="cap-manual">
        <div>
          <strong>{t('Formatted copy','Copie mise en forme')}</strong>
          <button type="button" disabled={disabled} onClick={()=>apply({...selection(),styles:undefined})}
            title={t('Clear formatting','Effacer la mise en forme')} aria-label={scope+t('Clear formatting','Effacer la mise en forme')}><RemoveFormatting size={15}/></button>
        </div>
        <StyledCaption key={JSON.stringify(draft.styles)} parts={draft.styles} fr={fr}
          copyLabel={scope+t('Copy formatted draft','Copier le texte enrichi')}/>
      </div>}
      <small>{network?.toLowerCase()==='linkedin'
        ?t('LinkedIn feed posts use plain text. Copy styles into the article editor.','Le fil LinkedIn utilise du texte brut. Copiez les styles dans un article.')
        : t('Lists stay in the post. Text styles are for copying into compatible editors.','Les listes restent dans le post. Copiez les styles dans un éditeur compatible.')}
        {draft.styles && (queued
          ? t(' Automatic posts use plain text.',' Les envois automatiques utilisent le texte brut.')
          : persisted?t(' Manual styles are saved with your project.',' Les styles manuels sont enregistrés avec votre projet.'):t(' Copy styles before closing.',' Copiez les styles avant de fermer.'))}
      </small>
    </section>}
  </>
}
