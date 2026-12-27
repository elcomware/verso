import { useId, useRef, type ReactNode } from 'react'
import { CircleHelp, ExternalLink, X, type LucideIcon } from 'lucide-react'
import './studioHelp.css'

type Props = {
  title: string
  children: ReactNode
  icon?: LucideIcon
  tone?: 'green' | 'blue' | 'amber'
  footer?: ReactNode
  link?: { text: string; url: string }
  action?: { text: string; run: () => void }
  fr?: boolean
}

// Keep the native dialog inside its parent so closing a nested tip restores
// the focus to its own trigger, including in the video and article editors.
export function StudioHelp({ title, children, icon: Icon = CircleHelp, tone = 'green', footer, link, action, fr }: Props) {
  const id = useId()
  const panel = useRef<HTMLDialogElement>(null)
  const close = () => panel.current?.close()
  return <>
    <button type="button" aria-label={title} title={title} aria-haspopup="dialog" aria-controls={id}
      className="studio-help-trigger" data-tone={tone}
      onClick={e => { e.stopPropagation(); panel.current?.showModal() }}>
      <CircleHelp aria-hidden size={17}/>
    </button>
    <dialog id={id} ref={panel} className="studio-help-panel" data-tone={tone}
      aria-labelledby={id+'-label'} aria-describedby={id+'-body'}
      onKeyDown={e => e.stopPropagation()} onCancel={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation()
        if (e.target !== panel.current) return
        const b = e.currentTarget.getBoundingClientRect()
        if (e.clientX < b.left || e.clientY < b.top || e.clientX > b.right || e.clientY > b.bottom) close()
      }}>
      <div className="studio-help-head">
        <Icon size={21} aria-hidden/><strong id={id+'-label'}>{title}</strong>
        <button type="button" onClick={close} aria-label={fr ? 'Fermer l’aide' : 'Close help'}><X size={17}/></button>
      </div>
      <div className="studio-help-body" id={id+'-body'}>{children}</div>
      {(footer || link || action) && <div className="studio-help-foot">
        {footer && <span>{footer}</span>}
        {link && /^https:\/\//i.test(link.url) && <a href={link.url} target="_blank" rel="noopener noreferrer">
          {link.text}<ExternalLink size={14} aria-hidden/>
        </a>}
        {action && <button type="button" onClick={() => { close(); action.run() }}>{action.text}</button>}
      </div>}
    </dialog>
  </>
}
