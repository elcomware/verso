import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, Monitor, Smartphone, Tablet } from 'lucide-react'
import { Mark } from '../../ui/UI'
import { Reader } from './ArticleElements'
import { WebExport } from './WebExport'
import type { Article } from './articlePlan'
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
  const ref = useRef<HTMLDialogElement>(null)
  const [width, setWidth] = useState(1200)
  const [exporting, transfer] = useState(false)
  const sizes = [
    [1200, Monitor, t('Desktop', 'Ordinateur')],
    [768, Tablet, t('Tablet', 'Tablette')],
    [390, Smartphone, t('Mobile', 'Mobile')],
  ] as const
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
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
        <div role="group" aria-label={t('Preview width', 'Largeur de l’aperçu')}>
          {sizes.map(([size, Icon, label]) => (
            <button
              key={size}
              aria-label={label}
              aria-pressed={width === size}
              onClick={() => setWidth(size)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button onClick={tools}>{t('Publishing tools', 'Outils de publication')}</button>
        <button className="wr-export" onClick={() => transfer(true)}>
          <Download size={15} />
          {t('Export HTML', 'Exporter HTML')}
        </button>
      </header>
      <div className="wr-web-scroll" key={width}>
        <article lang={article.locale} data-phone={width === 390} style={{ width }}>
          <h1>{article.title || t('Untitled article', 'Article sans titre')}</h1>
          {article.excerpt && <p>{article.excerpt}</p>}
          <Reader blocks={article.blocks} fr={fr} locale={article.locale} />
        </article>
      </div>
      {exporting && (
        <WebExport article={article} fr={fr} changed={changed} close={() => transfer(false)} />
      )}
    </dialog>
  )
}
