import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import { usePreviewIdentity } from '../publishing/PreviewIdentity'
import { CaptionField } from '../publishing/CaptionField'
import type { Piece } from '../planner/socialSchedule'
import { useRef, useState } from 'react'
import { Copy, PenLine, RotateCcw, Save, Share2 } from 'lucide-react'
import { SocialPost, type PostPreviewDevice } from '../publishing/SocialPost'
import { PostPreviewDevices } from '../publishing/PostPreviewDevices'
import { channels, writingCount, type PostCaptions } from '../publishing/copy'
import { articleSite, type Article } from './articlePlan'
import { bookCoverSVG } from './bookCover'
import './documentPost.css'

type Network = keyof PostCaptions
type Preview = {
  article: Article
  workspace: string
  fr: boolean
  network: Network
  text: string
  switchTo: (network: Network) => void
  focusCaption: () => void
}

// Keep the thumbnail evidence and the social card on exactly the same
// authored source; never resolve a remote URL to fill in missing media.
function featuredImage(a: Article) {
  const image=a.blocks.find(b=>b.kind==='image'&&b.featured)??a.blocks.find(b=>b.kind==='image'&&b.src)
  return image?.src&&/^data:image\/(png|jpeg|webp);base64,/.test(image.src)?image:undefined
}

// Never fetch a remote photograph or visit the CMS to assemble a preview.
// Show only the featured local image, or the first local one if none is set.
function PostMedia({ article: a, fr, network }: Pick<Preview, 'article' | 'fr' | 'network'>) {
  const book = a.kind === 'book'
  const title = a.title || (fr ? 'Sans titre' : 'Untitled')
  const layout = a.layout
  const origin = !book && articleSite(a.site) ? new URL(a.site).hostname : ''
  if (book && layout?.cover) {
    const front = bookCoverSVG(layout.cover, title, layout.author, layout.paper, 'front')
    return <div className="wr-social-cover">
      <img src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(front)}
        alt={(fr ? 'Couverture de ' : 'Cover of ') + title} />
    </div>
  }
  const image = featuredImage(a)
  const local = !!image
  const link=!book && ['linkedin','facebook','x','threads','bluesky','mastodon'].includes(network)
  return <div className="wr-social-card" data-link={link} data-photo={!!local}>
    {image && <img src={image.src} alt={image.alt || ''} />}
    <div>
      <small>{origin || (book ? fr ? 'Livre' : 'Book' : 'Article')}</small>
      <strong>{title}</strong>
    </div>
  </div>
}

export function DocumentPost({ article:a, workspace, fr, network, text, switchTo, focusCaption }: Preview) {
  const t = (en:string, french:string) => fr ? french : en
  const {profile,selector}=usePreviewIdentity(workspace,network,fr)
  const [device,setDevice]=useState<PostPreviewDevice>('desktop')
  return <div className="wr-social-view">
    <div className="wr-social-bar">
      <label>{t('Preview network','Réseau à prévisualiser')}
        <select data-access="action.articles.preview_network" value={network} aria-label={t('Preview network','Réseau à prévisualiser')}
          onChange={e=>switchTo(e.target.value as Network)}>
          {channels.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {selector}
      <PostPreviewDevices fr={fr} device={device} change={setDevice}/>
      <button data-access="action.articles.post_text" type="button" onClick={focusCaption}><PenLine size={15}/>{t('Post text','Texte du post')}</button>
    </div>
    <SocialPost network={network} fr={fr} author={profile?.name || a.layout?.author.trim() || workspace} handle={profile?.handle} individual={profile?.kind==='profile'}
      title={a.title} text={text} previewDevice={device} media={<PostMedia article={a} fr={fr} network={network}/>} />
    <p className="wr-social-note">{t('Local preview only. Copy your text and share manually in the app.',
      'Aperçu local. Copiez le texte et publiez vous-même dans l’application.')}</p>
  </div>
}

type Caption = Pick<Preview,'article'|'network'|'fr'|'text'> & {
  custom:boolean
  editable:boolean
  change:(next?:string)=>void
  saveDraft?:()=>void
  saveDisabled?:boolean
}

export function DocumentCaption({article,network,fr,text,custom,editable,change,saveDraft,saveDisabled}:Caption) {
  const t = (en:string, french:string) => fr ? french : en
  const field=useRef<HTMLTextAreaElement>(null)
  const [message,say]=useState('')
  const [formats,setFormats]=useState<Partial<Record<Network,Piece[]|undefined>>>({})
  const {count,target,over}=writingCount(text,network)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      say(t('Post text copied.','Texte du post copié.'))
    } catch {
      revealSetting(field.current)
      field.current?.focus()
      field.current?.select()
      say(t('Copy the selected text manually.','Copiez le texte sélectionné.'))
    }
  }
  return <section className="wr-social-caption">
    <InspectorFold title={t('Post text','Texte du post')} icon={Share2} summary={count+' / '+target}>
      <CaptionField key={network} field={field} ariaLabel={t('Post text','Texte du post')} rows={6} maxLength={4000}
        label={t('Post text','Texte du post')} text={text} readOnly={!editable} network={network} fr={fr}
        placeholder={t('Write a caption…','Rédigez une légende…')} styles={formats[network]}
        change={draft=>{say('');if(draft.text!==text)change(draft.text);setFormats(last=>({...last,[network]:draft.styles}))}}/>
      <small data-over={over}>{count} {t('characters','caractères')} · {t('Suggested','Conseil')} {target}</small>
      {editable&&<p>{article.kind==='book'?t('Each network starts with your excerpt. Copy your changes before closing or submitting for review. They are not saved with the document.',
        'Chaque réseau reprend votre extrait. Copiez vos modifications avant de fermer le document ou de le soumettre. Elles ne sont pas enregistrées.'):
        t('Each network starts with your article excerpt. Save the private caption text with the draft; it does not change the excerpt or send anything to the CMS or social network. Formatting is for manual copying only.',
        'Chaque réseau reprend l’extrait de l’article. Enregistrez le texte privé avec le brouillon ; il ne modifie pas l’extrait et ne transmet rien au CMS ou au réseau. La mise en forme est réservée à la copie manuelle.')}</p>}
      {article.kind!=='book'&&<small className="wr-caption-draft-label">{custom?
        t('Private network caption','Légende privée du réseau'):t('Using article excerpt','Extrait de l’article utilisé')}</small>}
    </InspectorFold>
    <InspectorFold title={editable?t('Copy & reset','Copier et réinitialiser'):t('Copy text','Copier le texte')} icon={Copy}>
      <div className="wr-social-actions">
        {saveDraft&&<button type="button" className="wr-caption-save" disabled={saveDisabled} onClick={saveDraft}>
          <Save size={15}/>{t('Save with article','Enregistrer avec l’article')}
        </button>}
        <button type="button" className="ar-primary" disabled={!text.trim()} onClick={copy}>
          <Copy size={15}/>{t('Copy text','Copier le texte')}
        </button>
        {editable && <button data-access="action.articles.use_excerpt" type="button" disabled={!custom} onClick={()=>{say('');setFormats(last=>({...last,[network]:undefined}));change()}}>
          <RotateCcw size={14}/>{t('Use excerpt','Utiliser l’extrait')}
        </button>}
      </div>
      {!!message&&<small role="status">{message}</small>}
    </InspectorFold>
  </section>
}

// These labels describe the local article preview only, not an approved
// attachment or remotely published card. Dimensions come from the decoded
// source image, not an assumed social platform crop or synthetic file name.
export function CaptionSource({article,fr}:Pick<Preview,'article'|'fr'>) {
  const t=(en:string,french:string)=>fr?french:en
  const image=featuredImage(article)
  const [size,measure]=useState<{source:string;w:number;h:number}>()
  return <section className="wr-caption-source" aria-label={t('Caption source','Source de la légende')}>
    <small>{article.kind==='book'?t('Source · Book','Source · Livre'):t('Source · Article','Source · Article')}</small>
    <strong>{article.title||t('Untitled','Sans titre')}</strong>
    <small>{t('Preview media','Média aperçu')}</small>
    {image?<div className="wr-caption-media">
      <img src={image.src} alt="" onLoad={e=>{const el=e.currentTarget;measure({source:image.src!,w:el.naturalWidth,h:el.naturalHeight})}}/>
      <div>
        <strong>{image.caption||t('Article image','Image de l’article')}</strong>
        {size&&size.source===image.src&&<small>{size.w} × {size.h} px</small>}
        <small>{image.alt?.trim()?t('Alt text added','Description ajoutée'):t('Alt text missing','Description manquante')}</small>
      </div>
    </div>:<p>{t('No local article image','Aucune image locale dans l’article')}</p>}
    <small>{t('Local preview only · Attach separately when posting','Aperçu local · Joignez le média lors de la publication')}</small>
  </section>
}
