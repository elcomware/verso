import { useModalFocus } from '../../ui/useModalFocus'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Download } from 'lucide-react'
import { Mark } from '../../ui/UI'
import { PostPreviewDevices } from '../publishing/PostPreviewDevices'
import { webPreviewWidths, type PreviewDevice } from '../publishing/previewDevices'
import { Reader } from './ArticleElements'
import { WebExport } from './WebExport'
import { articleSite, type Article } from './articlePlan'
import { readingMinutes } from './webReading.ts'
import './webPreview.css'

export function WebPreview({
  article,
  fr,
  changed,
  close,
  tools,
}: {
  article: Article
  fr: boolean
  changed: boolean
  close: () => void
  tools: () => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const readTime=readingMinutes(article)
  const destination=articleSite(article.site)?new URL(article.site).hostname:''
  const ref = useModalFocus()
  const [device, setDevice] = useState<PreviewDevice>('desktop')
  const width=webPreviewWidths[device]
  const [exporting, transfer] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const [dimensions, measure] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const viewport = scroll.current
    const articleFrame = frame.current
    if (!viewport || !articleFrame) return
    const update = () => {
      const bounds = articleFrame.getBoundingClientRect()
      const style = window.getComputedStyle(viewport)
      const available =
        viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      const next = {
        width: Math.round(bounds.width),
        height: Math.round(Math.max(0, Math.min(bounds.height, available))),
      }
      measure((old) => old.width === next.width && old.height === next.height ? old : next)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    observer.observe(articleFrame)
    return () => observer.disconnect()
  }, [width])
  return (
    <dialog
      className="wr-web"
      ref={ref}
      aria-label={t('Web article preview', 'Aperçu web de l’article')}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
    >
      <header>
        <Mark size={26} />
        <button onClick={close}>
          <ArrowLeft size={16} />
          {t('Back to editor', 'Retour à l’éditeur')}
        </button>
        <PostPreviewDevices fr={fr} device={device} change={setDevice} web/>
        {dimensions.width > 0 && dimensions.height > 0 && (
          <output className="wr-preview-dimensions" aria-label={t('Preview dimensions', 'Dimensions de l’aperçu')}>
            {dimensions.width} × {dimensions.height} px
          </output>
        )}
        <button onClick={tools}>{t('Publishing tools', 'Outils de publication')}</button>
        <button className="wr-export" onClick={() => transfer(true)}>
          <Download size={15} />
          {t('Export HTML', 'Exporter HTML')}
        </button>
      </header>
      <div className="wr-web-scroll" key={width} ref={scroll}>
        <article ref={frame} lang={article.locale} data-phone={device === 'mobile'} data-preview-device={device} style={{ width }}>
          <h1>{article.title || t('Untitled article', 'Article sans titre')}</h1>
          {article.excerpt && <p className="wr-preview-excerpt">{article.excerpt}</p>}
          {(readTime>0||destination)&&<div className="wr-preview-meta">
            {destination&&<span>{t('Destination:','Destination :')} {destination}</span>}
            {readTime>0&&<span aria-label={t('Estimated reading time','Temps de lecture estimé')}>
              {t(`About ${readTime} min read`,`Environ ${readTime} min de lecture`)}
            </span>}
          </div>}
          <Reader blocks={article.blocks} fr={fr} locale={article.locale} />
        </article>
      </div>
      {exporting && (
        <WebExport article={article} fr={fr} changed={changed} close={() => transfer(false)} />
      )}
    </dialog>
  )
}
