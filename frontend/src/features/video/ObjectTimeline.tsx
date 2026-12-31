import {MotionAssets} from '../animation/MotionAssets'
import {PoseTrack} from './PoseTrack'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { InspectorFold } from '../editor/InspectorFold'
import { Play, Pause, PenLine, ListVideo, Shapes } from 'lucide-react'
import { drawingMembers } from '../animation/groupDrawing'
import { GroupDrawing } from '../animation/GroupDrawing'
import { inFolder } from '../layers/folderTree'
import { timeline } from '../animation/engine'
import { MotionPanel } from '../animation/MotionPanel'
import { content, stack, update, type Layer } from '../layers/layers'
import type { Page, Project } from '../projects/model'
import './objectTimeline.css'

type Props = {
  workspaceKey?:string
  page: Page
  project: Project
  selected: string
  choose: (id: string) => void
  editHeading: () => void
  design: () => void
  draw?: () => void
  mode?: 'doodle' | 'animate'
  addElement?: () => void
  folderId?: string
  playing: boolean
  preview: (ms: number) => void
  change: (patch: Partial<Page>) => void
  time: number
  seek: (ms: number) => void
}

export function ObjectTimeline({ workspaceKey,page, project, selected, choose, change, time, seek, editHeading, design, draw, mode, addElement, folderId, playing, preview }: Props) {
  const fr = project.locale === 'fr'
  const visible = stack(page).filter(l => !l.hidden && !(l.kind === 'brand' && page.logo === 'none'))
  const empty = (l:Layer)=>l.kind==='text' && !content(page,l,project.locale).trim()
  // An explicit Layers selection may be animated before its copy is
  // written. Keep other blank placeholders out of the target list.
  const layers = visible.filter(l => l.id===selected || !empty(l) || l.motion)
  const placeholders = visible.some(empty)
  const editable = layers.filter(l => !l.locked)
  const target = editable.find(l => l.id === selected) ??
    editable.find(l => folderId && inFolder(l,folderId)) ?? editable.find(l=>l.motion) ??
    editable.find(l=>l.field==='title') ?? editable.find(l=>l.kind!=='brand') ?? editable[0]
  const group = target && folderId && inFolder(target,folderId) ? folderId : target?.folderId
  const groupSize = group ? drawingMembers(page,group,project.locale).length : 0
  const whole = !!(folderId && folderId === group)
  const name = (l: Layer) => l.name || (l.kind === 'text' && content(page,l,project.locale).trim().slice(0,32)) || l.kind
  const clips = useMemo(() => timeline(page,project), [page,project])
  const animated = layers.filter(l => clips.has(l.id))
  const list = useRef<HTMLDivElement>(null)
  function scrollToTrack() {
    const box=list.current
    const row=box?.querySelector<HTMLElement>('[aria-pressed=true]')
    if(!box||!row)return
    const rect=box.getBoundingClientRect(), at=row.getBoundingClientRect()
    if(at.top<rect.top)box.scrollTop+=at.top-rect.top
    if(at.bottom>rect.bottom)box.scrollTop+=at.bottom-rect.bottom
  }
  useLayoutEffect(scrollToTrack,[target?.id,animated.length])
  const duration = Math.max(1, Math.round(page.duration * 1000))
  const percent = (v: number) => (100 * v / duration) + '%'
  const seconds = (ms: number) => (ms/1000).toFixed(2).replace('.',fr ? ',' : '.') + ' s'
  const previewLabel = playing ? (fr?'Mettre en pause':'Pause animation') : (fr?'Lire à partir du calque':'Play from layer')
  const start = target ? Math.max(clips.get(target.id)?.start ?? 0, (target.window?.start ?? 0) * duration) : 0
  return <section className="pe-section pm-object-timing vf-inspect">
    {workspaceKey&&mode&&<MotionAssets key={workspaceKey} workspace={workspaceKey} page={page} project={project} drawing={mode==="doodle"} change={change} choose={choose}/> }
    {!editable.length && <p>
      {placeholders && (fr ? 'Les champs de texte vides apparaissent ici dès que vous écrivez.' :
        'Empty text layers appear here once you add words.')}
      {layers.length>0 && (fr ? ' Déverrouillez un calque pour l’animer.' : ' Unlock a layer to animate it.')}
      {!visible.length && (fr ? 'Ajoutez un dessin ou du texte pour commencer.' : 'Start with an illustration or text.')}
    </p>}
    {target && empty(target) && <>
      <p>{fr?'Ce calque est vide. Ajoutez du texte pour voir son animation.':
        'This text layer is empty. Add words to see its animation.'}</p>
      <button type="button" onClick={editHeading}>{fr?'Modifier le texte':'Edit scene text'}</button>
    </>}
    {mode==='animate' && addElement && <button type="button" className="pe-btn" data-access="tool.graphics" onClick={addElement}>
      <Shapes aria-hidden/>{fr?'Ajouter un élément':'Add element'}
    </button>}
    {mode!=='animate' && draw && <button type="button" className="pe-btn" data-access="video.draw" onClick={draw}>
      <PenLine aria-hidden/>{fr?'Dessiner une illustration':'Draw an illustration'}
    </button>}
    {editable.length ? <label className="pm-choice">
      {fr ? 'Calque à animer' : 'Animation target'}
      <select data-access="action.video.animation_target" value={whole ? '' : target?.id ?? ''} onChange={e => choose(e.target.value)}>
        {whole && <option disabled value="">{fr?'Groupe entier':'Whole group'}</option>}
        {editable.map((l,n) => <option value={l.id} key={l.id}>{n+1} · {l.folderName && l.folderName+' / '}{name(l)}</option>)}
      </select>
    </label> : <>
      <button type="button" onClick={editHeading}>{fr?'Modifier le texte':'Edit scene text'}</button>
      <button data-access="action.video.add_artwork_in_design" type="button" onClick={design}>{fr?'Ajouter un dessin':'Add artwork in Design'}</button>
    </>}
    {target&&!whole&&(mode==='animate'||target.motion?.poses)&&<PoseTrack layer={target} time={time} duration={duration} fr={fr} seek={seek} change={motion=>change(update(page,target,{motion}))}/>}
    {group && groupSize>0 && <InspectorFold key={group} icon={PenLine} summary={groupSize}
      title={fr?'Dessin du groupe':'Group drawing'}>
      <GroupDrawing compact={!whole} folderId={group} page={page} project={project} fr={fr} change={change}/>
    </InspectorFold>}
    {animated.length > 0 && <InspectorFold className="pm-animation-tracks" icon={ListVideo}
      title={fr ? 'Animations de la scène' : 'Scene animations'} summary={animated.length}
      onToggle={e=>{if(e.currentTarget.open)scrollToTrack()}}>
      <div className="pm-track-cursor">
        <button type="button" aria-label={previewLabel} title={previewLabel}
          disabled={!playing && start >= duration} onClick={()=>preview(start)}>
          {playing ? <Pause/> : <Play/>}
        </button>
        <output>{seconds(time)}</output>
        <input data-access="action.video.scene_playhead" type="range" min="0" max={duration} step="1" value={Math.round(time)}
          aria-label={fr ? 'Lecture de la scène' : 'Scene playhead'} aria-valuetext={seconds(time)}
          onChange={e => seek(e.target.valueAsNumber)} />
      </div>
      <div className="pm-track-list" ref={list}>
        {animated.map(l => {
          const clip = clips.get(l.id)!
          const from = Math.max((page.timing?.overlay?.start ?? 0)*1000, (l.window?.start ?? 0) * duration)
          const until = Math.min((page.timing?.overlay?.end ?? page.duration)*1000, (l.window?.end ?? 1) * duration)
          const start = Math.max(clip.start, from)
          const stop = Math.min(clip.stop, until)
          const segment = (a: number, b: number, phase: string) => {
            const left = Math.max(a, from)
            const width = Math.min(b, until) - left
            return width > 0 && <i className={phase} style={{ left: percent(left), width: percent(width) }}/>
          }
          const title = (fr ? 'Aller à ' : 'Jump to ') + name(l)
          const status = start >= stop ? (fr ? 'Hors champ' : 'Out of range') : seconds(start) + ' – ' + seconds(stop)
          return <button type="button" key={l.id} aria-pressed={l.id === target?.id}
            className="pm-object-track" aria-label={title} title={title + ' · ' + status}
            onClick={() => {
              if (!l.locked) choose(l.id)
              seek(start)
            }}>
            <span>{name(l)}</span>
            <span className="pm-object-bar" aria-hidden="true">
              {segment(clip.start,clip.end,'entry')}
              {segment(clip.end,clip.filled,'fill')}
              {segment(clip.filled,clip.exit,'hold')}
              {segment(clip.exit,clip.stop,'exit')}
              <b style={{ left: percent(time) }}/>
            </span>
          </button>
        })}
      </div>
      <div className="pm-track-key">
        <span className="entry">{fr ? 'Entrée' : 'In'}</span>
        <span className="fill">{fr ? 'Couleur' : 'Fill'}</span>
        <span className="hold">{fr ? 'Pause' : 'Hold'}</span>
        <span className="exit">{fr ? 'Sortie' : 'Out'}</span>
      </div>
    </InspectorFold>}
    {!whole && target && <MotionPanel workspaceKey={workspaceKey} key={target.id} workspace={mode} l={target} page={page} project={project} fr={fr} changePage={change}
      patch={patch => change(update(page, target, patch))}/>}
  </section>
}
