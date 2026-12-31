import type { ComponentProps } from 'react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import type { Project } from '../projects/model'
import { ExportQueue } from './ExportQueue'

const types = [
  ['png', 'PNG', 'Current page'],
  ['jpg', 'JPEG', 'Current page'],
  ['webp', 'WebP', 'Current page'],
  ['pdf', 'PDF document', 'All pages'],
  ['zip', 'PNG + JPEG carousel', 'ZIP · images, copy and manifest'],
  ...(features.video ? [['mp4', 'MP4 motion', 'All pages · optional audio']] : []),
  ['verso', 'Portable backup', 'Design + original clips and audio'],
]
const movieTypes = [...types].sort(([a], [b]) => Number(b === 'mp4') - Number(a === 'mp4'))
const videoDetails: Record<string, [string, string]> = {
  mp4: ['All scenes · optional audio', 'Toutes les scènes · audio facultatif'],
  pdf: ['All scenes', 'Toutes les scènes'],
  zip: ['ZIP · stills and copy', 'ZIP · images et textes'],
  verso: ['Project, clips and audio', 'Projet, vidéos et audio'],
}
export function runtime(project: Project) {
  const ms = Math.round(project.pages.reduce((sum, scene) => sum + scene.duration, 0) * 1000)
  return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    (ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0').replace(/0+$/, '') : '')
}

export const hasFormat = (value: string) => types.some(([format]) => format === value)

type Props = ComponentProps<typeof ExportQueue> & {
  motion: boolean
  restricted: (format: string) => boolean
  explain: (message: string) => void
  select: (format: string) => void
}

export function ExportFormats({ motion, restricted, explain, select, ...queue }: Props) {
  const { project, kind, busy } = queue
  const rights = usePolicy()
  const fr = project.locale === 'fr'
  const video = motion || kind === 'mp4'
  const count = project.pages.length
  const choices = motion ? movieTypes : types
  return (
    <div className="types" role="group" aria-label={fr ? 'Format d’export' : 'Export format'}>
      {choices.map(([format, title, detail]) => {
        const locked = restricted(format)
        if (locked && !features.plans) return null
        // The active MP4 is already displayed by the disclosure button.
        if (kind === 'mp4' && format === kind && !locked) return null
        const plans = locked ? (rights.matrix ? rights.exportPlans(format, count) : format === 'mp4' ? 'Max' : 'Mini') : ''
        const name = format === 'verso' && fr ? 'Sauvegarde portable'
          : motion && format === 'zip' ? 'PNG + JPEG' : title
        const description = video
          ? (videoDetails[format] ?? ['Current scene', 'Scène actuelle'])[fr ? 1 : 0]
          : format === 'verso' && fr ? 'Visuel, vidéos et audio' : detail
        function choose() {
          if (!locked) return select(format)
          if (fr) return explain('Offres disponibles · ' + plans + '. Les sauvegardes modifiables restent disponibles.')
          if (rights.matrix) return explain('Available plans · ' + plans + '. Editable backups remain available.')
          explain(format === 'mp4'
            ? 'Motion export requires Max or Ultimate. You can export still images for free.'
            : 'Mini or higher exports longer carousels. Single images and editable backups remain available.')
        }
        return (
          <button key={format} disabled={busy} onClick={choose}
            data-access={format === 'verso' ? undefined : 'export.' + format}
            aria-pressed={format === kind} className={format === kind ? 'chosen' : ''}>
            {name}
            <small>{plans && plans + ' · '}{description}</small>
          </button>
        )
      })}
      <ExportQueue {...queue} />
    </div>
  )
}
