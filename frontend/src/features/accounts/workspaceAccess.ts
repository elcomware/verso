export type WorkspaceAction =
  | 'projects.read'
  | 'projects.write'
  | 'projects.delete'
  | 'projects.sync'
  | 'revisions.read'
  | 'assets.read'
  | 'assets.write'
  | 'kits.publish'
  | 'channels.manage'
  | 'members.manage'
  | 'jobs.read'
  | 'articles.write'
  | 'jobs.write'
  | 'jobs.cancel'
  | 'jobs.comment'
  | 'jobs.approve'
  | 'jobs.publish'
  | 'reviews.read'
  | 'reviews.share'

export type Organisation = {
  id: string
  name: string
  locale: 'en' | 'fr'
  zone: string
  role: string
  pending?: boolean
  inviteExpiresAt?: string
  invitationExpired?: boolean
  guest?: boolean
}

export type WorkspaceGrant = {
  organisation?: Organisation
  id: string
  role: string
  actions: WorkspaceAction[]
}

// Only signed-in workspaces receive membership grants. Guests still use their
// local tools and plan controls. An absent or mismatched membership denies access.
export function workspaceAccess(status: {
  signedIn?: boolean
  accountId?: string
  organisationId?: string
  workspace?: WorkspaceGrant
}) {
  const { signedIn, accountId, workspace, organisationId } = status
  if (!signedIn && !accountId && !workspace && !organisationId)
    return (action: WorkspaceAction) => action !== 'kits.publish' && action !== 'members.manage'
  const allowed = new Set(
    signedIn &&
      accountId &&
      workspace && (organisationId
        ? /^[a-f0-9]{32}$/.test(organisationId) && workspace.id === organisationId &&
          workspace.organisation?.id === organisationId && workspace.organisation.role === workspace.role &&
          !workspace.organisation.pending
        : workspace.id === accountId && !workspace.organisation) &&
      ['owner', 'editor', 'brand-manager', 'reviewer'].includes(workspace.role) &&
      Array.isArray(workspace.actions)
      ? workspace.actions
      : [],
  )
  return (action: WorkspaceAction) => allowed.has(action)
}
