// Only the installed host may provision the current local workspace.
// Imported names, pack metadata and persisted browser state are never grants.
import { invoke, native } from './wails.ts'
let authorized: string | undefined
export function ownerScope(workspace?: string) {
  return workspace === undefined || workspace === authorized ? authorized : undefined
}
export function revokeOwnerScope() {
  authorized = undefined
}
export async function bindOwnerScope(workspace: string) {
  revokeOwnerScope()
  if (!native || !/^social-studio\.device\.organisation\.[a-f0-9]{32}$/.test(workspace)) return
  const id = await invoke<string>('OwnerWorkspace').catch(() => '')
  if (id && workspace === 'social-studio.device.organisation.' + id) authorized = workspace
}
