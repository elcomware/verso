import type { VideoMode } from './performance/check'

// Keep dispatch and permission keys independent of the active language.
export function inspectorTabs(mode: VideoMode, fr: boolean) {
  const tab = (key: string, label: string, title: string, english = key) =>
    ({ key, label: fr ? label : english, title: fr ? title : key + ' settings' })
  const video = mode === 'edit'
    ? tab('Video', 'Vidéo', 'Réglages vidéo')
    : tab('Video', 'Durée', 'Réglages de durée', 'Timing')
  const text = tab('Text', 'Texte', 'Réglages du texte')
  const lead = mode === '3d' ? tab('Stage', 'Scène', 'Réglages de la scène')
    : mode === 'doodle' ? tab('Motion', 'Dessiner', 'Dessiner · Réglages', 'Draw')
    : mode === 'animate' ? tab('Motion', 'Animer', 'Animer · Réglages', 'Animate')
    : tab('Motion', 'Effets', 'Réglages des effets')
  return [
    ...(mode === 'edit' ? [video, text, lead] : [lead, video, text]),
    tab('Colour', 'Couleur', 'Réglages de couleur'),
    tab('Audio', 'Audio', 'Réglages audio'),
  ]
}
