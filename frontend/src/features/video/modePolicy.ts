import type { Page } from '../projects/model.ts'
import type { Stage } from './stage3d/validateStage.ts'
import type { VideoMode } from './performance/check.ts'

export const modeFeatures={
 edit:['Footage, audio tracks, captions & overlays','Séquences, pistes audio, sous-titres et calques'],
 doodle:['Timed paths, fills & erase · photos use reveal masks','Tracés, remplissage et effacement · masques pour les photos'],
 animate:['Layer paths, key poses & illustrated cast','Trajectoires, poses clés et personnages illustrés'],
 '3d':['Native stages, embedded glTF, skin clips & orbit','Scènes natives, glTF intégré, animations et orbite'],
} as const
export const modeAccess = { edit:'video', doodle:'video.doodle', animate:'video.animation', '3d':'video.stage' } as const
export function initialMode(page: Page): VideoMode {
  if(page.timing?.model)return '3d'
  if(page.timing?.lesson||page.timing?.stage?.setting==='illustrated')return 'animate'
  if(page.timing?.stage) return '3d'
  if(page.timing?.source) return 'edit'
  const animated=page.layers?.filter(l=>l.motion&&!l.hidden)
  if(animated?.some(l=>l.motion?.presenterEnabled || ['draw_trace','scribble_reveal','hand_slide_in','hand_place'].includes(l.motion?.interactionType??'draw_trace')))return 'doodle'
  return animated?.length ? 'animate' : 'edit'
}
export function firstTab(mode:VideoMode) {
  return mode==='edit'?'Video':mode==='3d'?'Stage':'Animate'
}
export const studioStarters={
  presenter:{setting:'studio',camera:'pair',move:'still',pipModel:'maya',pip:'wave',pipMood:'happy',noriModel:'hidden',palette:'day'},
  pair:{setting:'studio',camera:'pair',move:'dolly',pipModel:'maya',noriModel:'leo',pip:'point',nori:'look',palette:'day'},
  workshop:{setting:'workshop',camera:'pair',move:'dolly',pip:'wave',nori:'look'},
} as const satisfies Record<string,Stage>
