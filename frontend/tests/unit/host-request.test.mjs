import assert from 'node:assert/strict'
import test from 'node:test'
import { nativeRequest } from '../../src/adapters/nativeRequest.ts'
import { bridgeMethod } from '../../src/adapters/wails.ts'

test('Wails resolves methods on the Go host package', () => {
  assert.equal(bridgeMethod('Request'), 'github.com/elcomware/verso/internal/adapters/host.Bridge.Request')
})

test('the native request adapter preserves the workspace, body and response status', async () => {
  const calls = []
  const request = nativeRequest(async (...args) => {
    calls.push(args)
    return { status: 204, headers: { 'X-Studio-Sync': 'local' }, body: '' }
  })
  const response = await request('/api/projects/123', {
    method: 'PUT',
    body: '{}',
    headers: { 'X-Studio-Workspace': 'sample' },
  })
  assert.deepEqual(calls, [['Request', 'PUT', '/api/projects/123', '{}', { 'x-studio-workspace': 'sample' }]])
  assert.equal(response.status, 204)
  assert.equal(response.body, null)
  assert.equal(response.headers.get('X-Studio-Sync'), 'local')
})

test('cancelled and unsupported requests never reach the host', async () => {
  const request = nativeRequest(() => assert.fail('unexpected host call'))
  await assert.rejects(request('/api/projects', { signal: AbortSignal.abort() }), { name: 'AbortError' })
  await assert.rejects(request('/api/projects', { body: new Blob(['data']) }), /Expected a JSON request/)
})

test('Drive downloads retain the workspace and use a separate cancellation call on failure', async () => {
  const calls = []
  const request = nativeRequest(async (method, verb, path, payload, headers) => {
    assert.deepEqual([method, verb, path], ['Request', 'POST', '/api/drive/part'])
    assert.equal(headers['x-studio-workspace'], 'sample')
    const part = JSON.parse(payload)
    calls.push(part)
    return { status: part.op === 'download' ? 409 : 204, headers: {}, body: '' }
  })
  const response = await request('/api/drive/download?id=example', {
    headers: { 'X-Studio-Workspace': 'sample' },
  })
  assert.equal(response.status, 409)
  assert.deepEqual(calls.map(call => call.op), ['download', 'cancel'])
  assert.equal(calls[0].id, 'example')
  assert.equal(calls[0].key, calls[1].key)
})
