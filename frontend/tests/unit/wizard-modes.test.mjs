import test from 'node:test'
import assert from 'node:assert/strict'
import { modeDecision } from '../../src/verso-agent/index.ts'

const manifest = Object.freeze({ modelId: 'author-model', memoryMiB: 2048, storageMiB: 256 })
const local = Object.freeze({
  manifest, osSupported: true, architectureSupported: true, runtimeSupported: true,
  installedModelId: manifest.modelId, modelCompatible: true, availableMemoryMiB: 2048, freeStorageMiB: 256,
})
const request = Object.freeze({
  draftId: 'draft-1', requestId: 'review-1', providerId: 'provider-1', accountId: 'personal-1',
  modelId: 'chosen-model', costMicros: 1300, currency: 'EUR',
})
const connected = Object.freeze({
  providerConfigured: true, personalAccountAuthorized: true, modelAvailable: true, online: true,
  quotaAvailable: true, request, consent: Object.freeze({ ...request, approved: true }),
})
const device = patch => modeDecision({ mode: 'local', optedIn: true, local: { ...local, ...patch } })
const provider = patch => modeDecision({ mode: 'connected', optedIn: true, connected: { ...connected, ...patch } })

test('No AI remains the default even on a capable, configured host', () => {
  const baseline = { mode: 'none', eligible: true, reasons: [] }
  assert.deepEqual(modeDecision(), baseline)
  assert.deepEqual(modeDecision({ local, connected, optedIn: true }), baseline)
  assert.equal(modeDecision({ mode: 'automatic' }).eligible, false)
  for (const mode of ['local', 'connected']) {
    assert.deepEqual(modeDecision({ mode, local, connected }), { mode, eligible: false, reasons: ['opt-in'] })
    assert.deepEqual(modeDecision({ mode, optedIn: true }).reasons, ['missing-report'])
  }
})

test('a CPU-only model runs offline at the declared boundary without a provider or GPU', () => {
  assert.deepEqual(device({}), { mode: 'local', eligible: true, reasons: [] })
  assert.deepEqual(device({ availableMemoryMiB: 2047, freeStorageMiB: 255 }).reasons, ['memory', 'storage'])
  for (const value of [null, undefined, NaN, Infinity, -1])
    assert.deepEqual(device({ availableMemoryMiB: value, freeStorageMiB: value }).reasons, ['unknown-memory', 'unknown-storage'])
})

test('an incompatible host, mismatched model or invalid manifest never selects a substitute', () => {
  assert.deepEqual(device({ osSupported: false, architectureSupported: null, runtimeSupported: false,
    installedModelId: 'other', modelCompatible: false }).reasons,
  ['os', 'architecture', 'runtime', 'installed-model', 'compatibility'])
  assert.deepEqual(device({ manifest: { ...manifest, storageMiB: NaN } }).reasons, ['manifest'])
  assert.deepEqual(modeDecision({ mode: 'local', optedIn: true, connected, local: { ...local, installedModelId: null } }),
    { mode: 'local', eligible: false, reasons: ['installed-model'] })
})

test('accelerator, VRAM and codec checks follow the selected model requirements', () => {
  const media = { ...manifest, accelerator: { vramMiB: 4096 }, needsCodec: true }
  const setup = { manifest: media, acceleratorSupported: true, codecSupported: true }
  assert.deepEqual(device({ manifest: media }).reasons, ['accelerator', 'unknown-vram', 'codec'])
  assert.deepEqual(device({ ...setup, availableVramMiB: 4095 }).reasons, ['vram'])
  assert.ok(device({ ...setup, availableVramMiB: 4096 }).eligible)
  assert.ok(device({ ...setup, manifest: { ...media, accelerator: { vramMiB: 0 } } }).eligible)
})

test('connected eligibility requires a configured provider, authorised personal account, exact model, network and quota', () => {
  assert.deepEqual(provider({}), { mode: 'connected', eligible: true, reasons: [] })
  assert.deepEqual(provider({ providerConfigured: false, personalAccountAuthorized: false, modelAvailable: false,
    online: false, quotaAvailable: null }).reasons, ['provider', 'personal-account', 'model-unavailable', 'network', 'quota'])
  assert.deepEqual(provider({ consent: undefined }).reasons, ['consent'])
  assert.deepEqual(provider({ request: { ...request, draftId: '' } }).reasons, ['request'])
})

test('approval is scoped to this draft, attempt, provider, account, model and quoted cost', () => {
  for (const [field, value] of Object.entries(request)) {
    const changed = { ...request, [field]: field === 'currency' ? 'USD' : field === 'costMicros' ? 2300 : value + '-2' }
    assert.deepEqual(provider({ request: changed }).reasons, ['consent'], field)
  }
  assert.deepEqual(provider({ consent: { ...request, approved: false } }).reasons, ['consent'])
})

test('explicit zero is allowed, unknown or malformed prices are blocked even with matching approval', () => {
  const priced = costMicros => {
    const next = { ...request, costMicros }
    return provider({ request: next, consent: { ...next, approved: true } })
  }
  assert.ok(priced(0).eligible)
  for (const value of [null, undefined, Infinity, -1, 1.5, '0', Number.MAX_SAFE_INTEGER + 1])
    assert.deepEqual(priced(value).reasons, ['price'])
})
