import { useEffect, useState } from 'react'
import { motionIssues } from '../animation/fitMotion'
import type { Project } from '../projects/model'
import { slots, slotLabel } from './audioMix'
import type { RenderOptions, VideoPreflight } from './encode'
import { audioIssues } from './timelineSafety'
import './videoCheck.css'
import {missingSource, type MissingSource} from './videoSources'

function timing(project: Project, result: VideoPreflight) {
  const motion = motionIssues(project)
  const cuts = audioIssues(result.tracks, result.duration)
  return { result, motion, cuts, needsReview: Boolean(motion.length || cuts.length) }
}

type Check = {
  project: Project
  workspace: string
  scale: number
  options: RenderOptions
  missing?: MissingSource
  error?: string
  plan?: ReturnType<typeof timing>
  keep?: boolean
}

// Only the current project and the current visit to Export can authorise a cut.
// Opening another format also releases the decoded audio and cancels any probe.
export function useVideoCheck(project: Project | undefined, workspace: string, revision: number, scale: number, options: RenderOptions) {
  const [state, update] = useState<Check>()
  useEffect(() => {
    update(undefined)
    if (!project) return
    const controller = new AbortController()
    const { signal } = controller
    missingSource(project, signal).then(async missing => {
        if (signal.aborted) return
        if (missing) return update({project,workspace,scale,options,missing})
        const {videoPreflight} = await import('./encode')
        const result = await videoPreflight(project, signal, scale, options)
        if (!signal.aborted) update({ project, workspace, scale, options, plan: timing(project, result) })
      })
      .catch(error => {
        if (!signal.aborted) update({ project, workspace, scale, options, error: error instanceof Error && error.message
          ? error.message
          : project.locale === 'fr' ? 'Impossible de vérifier la vidéo.' : 'Could not check this video.' })
      })
    return () => controller.abort()
  }, [project, workspace, revision, scale, options])

  const check = state && state.project === project && state.workspace === workspace && state.scale === scale && state.options === options ? state : undefined
  return {
    check,
    ready: !!check?.plan && (!check.plan.needsReview || !!check.keep),
    setKeep: (keep: boolean) => update(current => current && current === check ? { ...current, keep } : current),
  }
}

export function VideoCheck({ video, fr, busy, edit }: {
  video: ReturnType<typeof useVideoCheck>
  fr: boolean
  busy: boolean
  edit: (scene?: number) => void
}) {
  const t = (en: string, french: string) => fr ? french : en
  const { check, setKeep } = video
  const back = <button type="button" disabled={busy} onClick={() => edit(check?.plan?.motion[0]?.scene)}>
    {t('Return to editing', 'Revenir au montage')}
  </button>
  if (check?.error) return <div className="video-check">
    <div role="alert">{check.error}</div>{back}
  </div>
  if (!check?.plan) return <div className="video-check" role="status">
    {t('Checking video, timing and audio…', 'Vérification de la vidéo, du minutage et du son…')}
  </div>
  const { result, cuts, motion, needsReview } = check.plan
  const seconds = (n: number) => n.toLocaleString(fr ? 'fr' : 'en', { maximumFractionDigits: 2 }) + ' s'
  const frameRate = result.rate + t(' fps', ' i/s')
  const issues = motion.map(issue => <div key={issue.pageId + '/' + issue.layerId}>
    {t('Scene', 'Scène')} {issue.scene} · {issue.name} · {issue.reason === 'cue'
      ? t('Missing voice cue', 'Repère de voix manquant')
      : issue.reason === 'early' ? t('Animation starts before it becomes visible', 'Animation commencée avant son apparition')
      : t('Animation cut short', 'Animation interrompue')}
  </div>)
  return <div className="video-check" aria-live="polite">
    <strong>H.264 · {result.constant ? frameRate : t('Up to ', 'Jusqu’à ') + frameRate} · {result.audio ?? t('No audio', 'Sans audio')}
      {result.bitrate && ' · ≈' + (result.bitrate / 1e6).toLocaleString(fr ? 'fr' : 'en') + ' Mb/s'}
    </strong>
    <small data-output-resolution={`${result.width}x${result.height}`}>{t('Output','Sortie')} · {result.width} × {result.height} px</small>
    {result.audio&&check.project.masterLimiter&&<small>{check.project.masterLimiterMode==='true-peak'?t('Estimated true peak guard · −1 dBTP before encoding','Crêtes vraies estimées · −1 dBTP avant encodage'):t('Sample peak limiter · −1 dBFS','Limiteur de crêtes · −1 dBFS')}</small>}
    {result.audio&&check.project.masterGain!==undefined&&check.project.masterGain!==1&&<small>{t("Master gain · ","Volume général · ")}{Math.round(check.project.masterGain*100)}%</small>}
    {slots.map(slot => {
      const track = result.tracks[slot]
      if (!track) return null
      const span = track.duration - track.trimStart - track.trimEnd
      const heard = Math.min(span, Math.max(0, result.duration - track.start))
      const cut = cuts.find(c => c.slot === slot)
      return <div key={slot} className="video-track">
        <span title={track.name}>{slotLabel(slot,fr)} · {track.name}</span>
        <span>{track.muted || !track.gain ? t('Muted', 'Muet') : cut
          ? seconds(heard) + ' / ' + seconds(span) + ' · ' + seconds(cut.loss) + t(' cut', ' coupées')
          : seconds(heard)}</span>
      </div>
    })}
    {needsReview && <div className="video-review">
      <strong>{t('Check the timing before saving', 'Vérifiez le minutage avant d’enregistrer')}</strong>
      {issues[0]}
      {issues.length > 1 && <details>
        <summary>{t('More animation issues', 'Autres animations à vérifier')} ({issues.length - 1})</summary>
        {issues.slice(1)}
      </details>}
      <div className="video-decision">
        {back}
        <label><input type="checkbox" checked={!!check.keep} disabled={busy}
          onChange={e => setKeep(e.currentTarget.checked)} />{t('Keep this cut', 'Conserver cette coupe')}</label>
      </div>
    </div>}
  </div>
}
