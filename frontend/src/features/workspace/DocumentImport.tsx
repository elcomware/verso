import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, FileInput, FileText, Info, Newspaper } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { articleIssue } from '../articles/articleText'
import { newArticle, type Article, type ArticleKind } from '../articles/articlePlan'
import type { Conversion } from '../articles/documentConversion'
import './documentImport.css'

type Props={
  fr:boolean
  articles:boolean
  books:boolean
  initial:ArticleKind
  zone:string
  open:(kind:ArticleKind,pack?:Article)=>void
  close:()=>void
}

export function DocumentImport({fr,articles,books,initial,zone,open,close}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const [kind,target]=useState(initial)
  const [source,show]=useState<{name:string;size:number;draft:Conversion}>()
  const [error,fail]=useState(false)
  const [busy,read]=useState(false)
  const picker=useRef<HTMLInputElement>(null)
  const active=useRef<AbortController|undefined>(undefined)
  useEffect(()=>()=>active.current?.abort(),[])
  const available=(v:ArticleKind)=>v==='book'?books:articles
  const selected=available(kind)?kind:articles?'article':'book'
  const options=(['article','book'] as const).filter(available)
  const book=selected==='book'
  const draft=source?.draft
  const issue=useMemo(()=>draft && (articleIssue(draft.blocks,fr,book) ||
    (new Blob([JSON.stringify(draft.blocks)]).size>4096000 ?
      t('Remove some images from a copy of the source file.','Retirez des images d’une copie du document source.') : '')),[draft,fr,book])
  async function choose(file?:File){
    if(!file)return
    active.current?.abort()
    const operation=new AbortController()
    active.current=operation
    read(true)
    fail(false)
    show(undefined)
    try{
      const {convertDocument}=await import('../articles/documentConversion')
      const result=await convertDocument(file,fr,operation.signal)
      if(!operation.signal.aborted)show({name:file.name,size:file.size,draft:result})
    }catch{
      if(!operation.signal.aborted)fail(true)
    }finally{
      if(!operation.signal.aborted)read(false)
    }
  }
  function confirm(){
    if(!draft || issue || busy || !available(selected))return
    open(selected,{...newArticle(zone,fr?'fr':'en',selected),cms:'manual',title:draft.title,blocks:draft.blocks})
  }
  const label=t('Import document','Importer un document')
  return <Dialog title={source?t('Import a document','Importer un document'):label} closeLabel={t('Close','Fermer')} close={close} width={510}>
    <div className="document-import">
      <input hidden type="file" accept=".docx,.txt" aria-label={t('Source document','Document source')} ref={picker}
        onChange={event=>{void choose(event.target.files?.[0]);event.target.value=''}}/>
      <section aria-busy={busy}>
        <button className="doc-source" disabled={busy} onClick={()=>picker.current?.click()}
          title={t('Choose a file','Choisir un fichier')}>
          <FileText size={22}/>
          <span><strong>{busy?t('Reading document…','Lecture du document…'):source?.name||t('Choose a file','Choisir un fichier')}</strong>
          <small>{source ? (/\.txt$/i.test(source.name)?t('Plain text','Texte brut'):t('Word document','Document Word'))+
            ' · '+new Intl.NumberFormat(fr?'fr':'en',{maximumFractionDigits:1}).format(source.size>=1e6?source.size/1e6:source.size/1e3)+
            (source.size>=1e6?t(' MB',' Mo'):t(' KB',' ko')) : t('Word (.docx) up to 16 MiB or text (.txt) up to 2 MiB','Word (.docx) jusqu’à 16 Mio ou texte (.txt) jusqu’à 2 Mio')}</small></span>
        </button>
        {error && <p role="alert">{t('Choose a readable Word document or UTF-8 text file within the limits above. Encrypted files, macros and empty documents are unsupported.',
          'Choisissez un document Word lisible ou un texte UTF-8 respectant les limites. Les documents chiffrés, vides ou avec macros sont exclus.')}</p>}
        {!busy && !draft && <>
          <p>{t('Open an existing Verso file (.verso)','Ouvrir un fichier Verso existant (.verso)')}</p>
          <div className="sx">{options.map(v=><button key={v} className="sb" onClick={()=>open(v)}>
            {v==='article'?<Newspaper size={18}/>:<BookOpen size={18}/>}
            {v==='article'?t('Import article','Importer un article'):t('Import book','Importer un livre')}
          </button>)}</div>
        </>}
        {draft && <>
          <fieldset>
            <legend>{t('Choose how to open this document in Verso.','Choisissez comment ouvrir ce document dans Verso.')}</legend>
            {options.map(v=><label key={v}>
              <input type="radio" name="target" checked={selected===v} onChange={()=>target(v)}/>
              <span><strong>{v==='book'?t('Book','Livre'):'Article'}</strong>
                <small>{v==='book'?t('A cover, chapters and a table of contents.','Une couverture, des chapitres et un sommaire.'):
                  t('One continuous document with headings and images.','Un document continu avec titres et images.')}</small>
              </span>
            </label>)}
          </fieldset>
          <details>
            <summary>{t('Preview','Aperçu')} · {draft.blocks.length} {t('blocks','blocs')}</summary>
            <strong>{draft.title}</strong>
            {draft.blocks.map(b=><p key={b.id}>{b.src?<img src={b.src} alt={b.alt}/>:b.cells?.map(r=>r.join(' · ')).join('\n')||b.text}</p>)}
          </details>
          {draft.notes.map(note=><div key={note}>{note}</div>)}
          {issue ? <p role="alert">{issue}</p> :
            <div className="doc-note"><Info size={17}/>{t('You can review the layout before saving a .verso copy.','Vérifiez la mise en page avant d’enregistrer une copie .verso.')}</div>}
        </>}
      </section>
      <footer className="sx">
        <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        {draft && <button className="sb dark" disabled={!!issue} onClick={confirm}><FileInput size={17}/>{label}</button>}
      </footer>
    </div>
  </Dialog>
}
