// Eligibility only. The host supplies facts for the selected workflow.
// Missing readings mean unknown, never zero cost or unlimited resources.
export type Mode = 'none' | 'local' | 'connected'
export type ModelRequirements = {
  modelId: string
  memoryMiB: number
  storageMiB: number
  accelerator?: { vramMiB: number }
  needsCodec?: boolean
}
export type LocalReport = {
  manifest: ModelRequirements
  osSupported: boolean | null
  architectureSupported: boolean | null
  runtimeSupported: boolean | null
  installedModelId: string | null
  modelCompatible: boolean | null
  availableMemoryMiB: number | null
  freeStorageMiB: number | null
  acceleratorSupported?: boolean | null
  availableVramMiB?: number | null
  codecSupported?: boolean | null
}

// Opaque IDs only. The host creates a fresh request ID for every attempt
// and whenever inputs, attachments, destination or data handling change.
// It must consume approval once. This pure check cannot track replays.
export type RequestReview = {
  draftId: string
  requestId: string
  providerId: string
  accountId: string
  modelId: string
  costMicros: number | null
  currency: string
}
export type ConnectedReport = {
  providerConfigured: boolean | null
  personalAccountAuthorized: boolean | null
  modelAvailable: boolean | null
  online: boolean | null
  quotaAvailable: boolean | null
  request: RequestReview
  consent?: RequestReview & { approved: true }
}
export type ModeReport = {
  mode?: Mode
  optedIn?: boolean
  local?: LocalReport
  connected?: ConnectedReport
}
export type ModeReason =
  | 'unknown-mode' | 'opt-in' | 'missing-report'
  | 'os' | 'architecture' | 'runtime' | 'manifest' | 'installed-model' | 'compatibility'
  | 'unknown-memory' | 'memory' | 'unknown-storage' | 'storage' | 'accelerator' | 'unknown-vram' | 'vram' | 'codec'
  | 'provider' | 'personal-account' | 'model-unavailable' | 'network' | 'quota' | 'request' | 'price' | 'consent'
export type ModeDecision = { mode: Mode; eligible: boolean; reasons: ModeReason[] }

const id = (value: string) => typeof value === 'string' && !!value.trim()
const amount = (value?: number | null): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

function localChecks(device: LocalReport, reasons: ModeReason[]) {
  if (device.osSupported !== true) reasons.push('os')
  if (device.architectureSupported !== true) reasons.push('architecture')
  if (device.runtimeSupported !== true) reasons.push('runtime')
  const model = device.manifest
  if (!model || !id(model.modelId) || !amount(model.memoryMiB) || model.memoryMiB === 0 ||
      !amount(model.storageMiB) || (model.accelerator !== undefined && !amount(model.accelerator?.vramMiB))) {
    reasons.push('manifest')
    return
  }
  if (device.installedModelId !== model.modelId) reasons.push('installed-model')
  if (device.modelCompatible !== true) reasons.push('compatibility')
  if (!amount(device.availableMemoryMiB)) reasons.push('unknown-memory')
  else if (device.availableMemoryMiB < model.memoryMiB) reasons.push('memory')
  if (!amount(device.freeStorageMiB)) reasons.push('unknown-storage')
  else if (device.freeStorageMiB < model.storageMiB) reasons.push('storage')
  if (model.accelerator) {
    if (device.acceleratorSupported !== true) reasons.push('accelerator')
    if (model.accelerator.vramMiB > 0) {
      if (!amount(device.availableVramMiB)) reasons.push('unknown-vram')
      else if (device.availableVramMiB < model.accelerator.vramMiB) reasons.push('vram')
    }
  }
  if (model.needsCodec && device.codecSupported !== true) reasons.push('codec')
}

const scope = ['draftId', 'requestId', 'providerId', 'accountId', 'modelId'] as const
function connectedChecks(report: ConnectedReport, reasons: ModeReason[]) {
  if (report.providerConfigured !== true) reasons.push('provider')
  if (report.personalAccountAuthorized !== true) reasons.push('personal-account')
  if (report.modelAvailable !== true) reasons.push('model-unavailable')
  if (report.online !== true) reasons.push('network')
  if (report.quotaAvailable !== true) reasons.push('quota')
  const { request, consent } = report
  if (!request || scope.some(k => !id(request[k]))) {
    reasons.push('request')
    return
  }
  if (!amount(request.costMicros) || !Number.isSafeInteger(request.costMicros) ||
      !/^[A-Z]{3}$/.test(request.currency)) reasons.push('price')
  if (consent?.approved !== true || scope.some(k => request[k] !== consent[k]) ||
      request.costMicros !== consent.costMicros || request.currency !== consent.currency) reasons.push('consent')
}

export function modeDecision({ mode = 'none', optedIn, local, connected }: ModeReport = {}): ModeDecision {
  if (mode === 'none') return { mode, eligible: true, reasons: [] }
  if (mode !== 'local' && mode !== 'connected') return { mode: 'none', eligible: false, reasons: ['unknown-mode'] }
  const reasons: ModeReason[] = []
  if (optedIn !== true) reasons.push('opt-in')
  if (mode === 'local' && local) localChecks(local, reasons)
  else if (mode === 'connected' && connected) connectedChecks(connected, reasons)
  else reasons.push('missing-report')
  return { mode, eligible: !reasons.length, reasons }
}
