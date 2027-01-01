import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight, Bookmark, ChartNoAxesColumn, Ellipsis, Globe2, Heart, MessageCircle,
  MessageSquare, MoreVertical, Repeat2, Reply, Send, Share, Share2, Star, ThumbsUp,
  type LucideIcon,
} from 'lucide-react'
import { channelFor } from './copy'
import type { PreviewDevice } from './previewDevices'
import './socialPost.css'

// Local card presentation profiles, not the design/export resolution.
export type PostPreviewDevice = PreviewDevice

type SocialProps = {
  network: string
  author?: string
  handle?: string
  fr: boolean
  text: string
  media: ReactNode
  title?: string
  audience?: string
  compact?: boolean
  previewDevice?: PostPreviewDevice
  individual?: boolean
  portraitVideo?: boolean
  avatar?: string
}

function highlighted(text: string) {
  return text.split(/(https?:\/\/[^\s]+|(?:^|(?<=\s))[#@][\p{L}\p{N}_.@-]+)/gu)
    .map((part, i) => i%2 ? <span key={i} className="svp-link">{part}</span> : part)
}

// Locally model the reading order and line wrapping. Never contact a network,
// infer follower counts or make the simulated controls perform social actions.
export function SocialPost({network,author,handle,fr,text,media,title,audience,compact,previewDevice,individual,portraitVideo,avatar}:SocialProps) {
  const service = channelFor(network)
  const net = service?.id ?? 'other'
  const t = (en:string, french:string) => fr ? french : en
  const linkedin = net === 'linkedin'
  const facebook = net === 'facebook'
  const instagram = net === 'instagram'
  const story = net === 'whatsapp'||net === 'snapchat'
  const vertical = story || net === 'tiktok' || (portraitVideo && (instagram || facebook || net === 'youtube'))
  const stream = ['x','threads','bluesky','mastodon'].includes(net)
  const account = author?.trim() || handle?.trim() || t('Your profile','Votre profil')
  const tag = handle?.trim().replace(/^@/,'') || ''
  const byline = tag && (instagram || net === 'threads') ? tag : account
  const captionId = useId()
  const [expanded,expand] = useState(false)
  const [folded,fold] = useState(false)
  const paragraph = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { expand(false) },[net,text,vertical,byline,compact])
  useLayoutEffect(()=>{
    const node = paragraph.current
    if (!node || expanded) return
    const check = ()=>{
      // Measure the natural line count first. Keeping the disclosure's space
      // while measuring would make a formerly long caption stay collapsed.
      node.removeAttribute('data-truncated')
      const clipped=node.scrollHeight > node.clientHeight + 1
      if(clipped)node.setAttribute('data-truncated','')
      fold(clipped)
    }
    const observer = new ResizeObserver(check)
    observer.observe(node)
    check()
    return ()=>observer.disconnect()
  },[net,text,expanded,vertical,byline,compact])
  const photo = <span className="svp-photo" aria-hidden="true">{avatar?.startsWith('data:image/') ?
    <img src={avatar} alt=""/> : Array.from(account)[0]?.toUpperCase()}</span>
  const identity = <div className="svp-id">
    {photo}
    <div className="svp-who">
      <span className="svp-user">{byline}</span>
      {stream && tag && byline!==tag && <span className="svp-tag"> @{tag}</span>}
      {stream && <span className="svp-tag"> · {t('now','maintenant')}</span>}
      {!instagram && !stream && !story && net!=='pinterest' &&
        <span className="svp-meta">{t('Just now','À l’instant')}{audience && <> · {audience}</>}
          {(linkedin||facebook) && !audience && <> · <Globe2 aria-hidden size={12}/></>}</span>}
      {story && <span className="svp-meta">{t('Just now','À l’instant')}</span>}
    </div>
    <Ellipsis size={19} aria-hidden/>
  </div>
  const more = facebook ? t('See more','Voir plus') : instagram ? t('more','plus') :
    net==='x' ? t('Show more','Voir plus') : t('…more','…voir plus')
  const copy = text && <div className="svp-caption" data-open={expanded}>
    <div className="sv-social-copy" ref={paragraph} id={captionId} dir="auto" data-expanded={expanded}>
      {instagram && !vertical && <b>{byline} </b>}{highlighted(text)}
    </div>
    {(folded || expanded) && <button type="button" className="svp-expand" aria-controls={captionId} aria-expanded={expanded} onClick={()=>expand(!expanded)}>
      {expanded ? t('Show less','Voir moins') : more}
    </button>}
  </div>
  const picture = <div className="svp-media">{media}</div>
  const actions = (icons:LucideIcon[], labels?:string[]) => <div className="svp-actions" aria-hidden="true">
    {icons.map((Icon,n)=><span key={n}><Icon size={19} strokeWidth={1.8}/>{labels?.[n] && <i>{labels[n]}</i>}</span>)}
  </div>
  const like=t('Like','J’aime'), comment=t('Comment','Commenter'), share=t('Share','Partager')
  let content:ReactNode
  if (vertical) {
    content = <>
      {picture}
      {story ? <div className="svp-status"><div/>{identity}</div> :
        actions(net==='youtube' ? [ThumbsUp, MessageSquare, Share2, MoreVertical] : [Heart,MessageCircle, Bookmark, Send])}
      <div className="svp-overlay">
        {!story && <strong>{tag ? '@'+tag : account}</strong>}
        {copy}
      </div>
    </>
  } else if (instagram) {
    content=<>{identity}{picture}{actions([Heart,MessageCircle,Send,Bookmark])}{copy}</>
  } else if (net==='pinterest') {
    content=<>{picture}<div className="svp-pin">{actions([Heart, MessageCircle,Share,Ellipsis])}<span>{t('Save','Enregistrer')}</span></div>
      {title && <div className="svp-title">{title}</div>}{copy}{identity}</>
  } else if (net==='youtube') {
    content=<>{picture}<div className="svp-watch">{photo}<div><div className="svp-title">{title || account}</div>
      <span className="svp-meta">{account}</span></div><MoreVertical size={18} aria-hidden/></div>{copy}</>
  } else if (stream) {
    const symbols = net==='x' ? [MessageCircle,Repeat2,Heart,ChartNoAxesColumn,Bookmark,Share] :
      net==='threads' ? [Heart,MessageCircle,Repeat2,Send] :
      net==='mastodon' ? [Reply,Repeat2,Star,Bookmark,Ellipsis] : [MessageCircle,Repeat2,Heart,Bookmark,ArrowUpRight]
    content=<>{identity}<div className="svp-thread">{copy}{picture}{actions(symbols)}</div></>
  } else {
    content=<>{identity}{copy}{picture}
      {linkedin ? actions([ThumbsUp,MessageSquare,Repeat2,Send],[like,comment,t('Repost','Republier'),t('Send','Envoyer')]) :
        actions([ThumbsUp,MessageCircle,Share2],[like,comment,share])}</>
  }
  return <div className="sv-social" data-network={net} data-vertical={!!vertical} data-compact={previewDevice?previewDevice==='mobile':!!compact} data-preview-device={previewDevice} data-individual={!!individual}
    role="group" lang={fr?'fr':'en'} aria-label={(service?.name || network)+' '+t('post preview','aperçu de publication')}>
    <div className="svp-post">{content}</div>
  </div>
}
