import assert from 'node:assert/strict'
import test from 'node:test'
import { workspaceAccess } from '../../src/features/accounts/workspaceAccess.ts'

test('signed-in UI requires a matching active membership and an explicit action', () => {
  const account = { signedIn: true, accountId: 'a'.repeat(32) }
  const workspace = { id: account.accountId, role: 'owner', actions: ['projects.read', 'jobs.read'] }
  const can = workspaceAccess({ ...account, workspace })
  assert.ok(can('projects.read'))
  assert.ok(can('jobs.read'))
  assert.ok(!can('projects.write'))
  assert.ok(!can('jobs.approve'))
  for (const grant of [
    undefined,
    { ...workspace, id: 'b'.repeat(32) },
    { ...workspace, role: 'revoked' },
    { ...workspace, role: 'unknown' },
    { ...workspace, actions: 'jobs.read' },
  ])
    assert.equal(workspaceAccess({ ...account, workspace: grant })('jobs.read'), false)
  assert.ok(!workspaceAccess({ ...account, signedIn: false, workspace })('jobs.read'))
  assert.ok(workspaceAccess({ signedIn: false })('projects.write'))
  assert.ok(!workspaceAccess({ signedIn: false })('kits.publish'))
  assert.ok(!can('kits.publish'))
})

test('client grants cannot cross workspaces or survive an invitation or removal', () => {
  const id = 'b'.repeat(32)
  const profile = { signedIn: true, accountId: 'a'.repeat(32), organisationId: id }
  const organisation = { id, role: 'editor' }
  const workspace = { id, role: 'editor', actions: ['projects.write'], organisation }
  assert.ok(workspaceAccess({ ...profile, workspace })('projects.write'))
  for (const change of [{ id: profile.accountId }, { pending: true }, { role: 'revoked' }, { role: 'owner' }])
    assert.ok(!workspaceAccess({ ...profile, workspace: { ...workspace, organisation: { ...organisation, ...change } } })('projects.write'))
  assert.ok(!workspaceAccess({ ...profile, organisationId: undefined, workspace })('projects.write'))
})
