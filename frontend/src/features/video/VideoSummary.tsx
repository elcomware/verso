import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Folder, Download } from 'lucide-react'
import { native, desktop } from '../../adapters/platform'
import type { VideoPreflight } from './encode'

// Copy the visible monitor once. Opening Export must not create a second renderer.
export function VideoSummary({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const target = ref.current!
    const source = document.querySelector<HTMLCanvasElement>('.pm-screen canvas[data-project]')
    target.hidden = true
    if (!source || source.dataset.project !== id || !source.width || !source.height) return
    const ctx = target.getContext('2d')
    if (!ctx) return
    const ratio = Math.min(216 / source.width, 124 / source.height)
    const w = source.width * ratio
    const h = source.height * ratio
    ctx.clearRect(0, 0, 216, 124)
    ctx.drawImage(source, (216 - w) / 2, (124 - h) / 2, w, h)
    target.hidden = false
  }, [id])
  return <div className="vm-project-summary">
    <canvas aria-hidden ref={ref} width={216} height={124} />
    <div><strong>{name}</strong>{children}</div>
  </div>
}

export function SaveLocation({ fr }: { fr: boolean }) {
  const Icon = native ? Folder : Download
  const description = desktop
    ? (fr ? 'Choisissez le dossier dans la fenêtre d’enregistrement.' : 'Choose the folder in the system save dialog.')
    : native
      ? (fr ? 'Choisissez la destination dans le menu de partage.' : 'Choose a destination in the share sheet.')
      : (fr ? 'Téléchargements du navigateur' : 'Browser downloads')
  return <div className="vm-destination">
    <strong>{fr ? 'Destination' : 'Save to'}</strong>
    <span><Icon aria-hidden size={16} />{description}</span>
  </div>
}

export function Estimate({ plan, fr }: { plan?: VideoPreflight; fr: boolean }) {
  if (!plan?.bitrate) return null
  const mb = (plan.bitrate + (plan.audio ? 128000 : 0)) * plan.duration / 8_000_000
  const value = mb < 0.1 ? '< 0.1' : mb.toLocaleString(fr ? 'fr' : 'en', { maximumFractionDigits: 1 })
  return <small>{fr ? 'Taille estimée' : 'Estimated size'} · {value} {fr ? 'Mo' : 'MB'}</small>
}
