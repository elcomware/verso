// A dispatcher to existing, distinct native import owners, not a new asset store.
// Workspace images/fonts and project-local video/audio/models have different
// retention, validation and rights contracts. Do not offer unavailable routes.
type IntakeAuthority = {
  fullWorkspace: boolean
  canRead: boolean
  canWriteAssets: boolean
  canWriteProjects: boolean
  videoScenes: number
  enabled: (key: string) => boolean
}
export type IntakeDestination =
  | { kind: 'images' }
  | { kind: 'fonts' }
  | { kind: 'models' }
  | { kind: 'video'; clips: boolean; audio: boolean }

export function intakeDestinations(a: IntakeAuthority): IntakeDestination[] {
  if (!a.canRead) return []
  const result: IntakeDestination[] = []
  if (a.canWriteAssets) result.push({kind:'images'})
  if (!a.fullWorkspace) return result
  if (a.canWriteAssets && a.enabled('tool.fontImport')) result.push({kind:'fonts'})
  if (a.canWriteProjects && a.videoScenes>0 && a.enabled('video')) {
    if (a.enabled('video.stage')) result.push({kind:'models'})
    const clips=a.enabled('video.import')
    const audio=a.enabled('video.audio')&&a.enabled('audio.import')&&a.enabled('audio.add')
    if (clips||audio) result.push({kind:'video',clips,audio})
  }
  return result
}
