export type WorkspaceAction =
  | 'projects.read'
  | 'projects.write'
  | 'projects.delete'
  | 'projects.sync'
  | 'revisions.read'
  | 'assets.read'
  | 'assets.write'
  | 'jobs.read'
  | 'jobs.write'
  | 'jobs.cancel'
  | 'jobs.comment'
  | 'jobs.approve'
  | 'jobs.publish'
  | 'reviews.read'
  | 'reviews.share'

export type WorkspaceGrant = {
  id: string
  role: string
  actions: WorkspaceAction[]
}

// Only signed-in workspaces receive membership grants. Guests still use their
// local tools and plan controls. An absent or mismatched membership denies access.
export function workspaceAccess(status: {
  signedIn?: boolean
  accountId?: string
  workspace?: WorkspaceGrant
}) {
  const { signedIn, accountId, workspace } = status
  if (!signedIn && !accountId && !workspace) return (_action: WorkspaceAction) => true
  const allowed = new Set(
    signedIn &&
      accountId &&
      workspace?.id === accountId &&
      ['owner', 'editor', 'reviewer'].includes(workspace.role) &&
      Array.isArray(workspace.actions)
      ? workspace.actions
      : [],
  )
  return (action: WorkspaceAction) => allowed.has(action)
}
