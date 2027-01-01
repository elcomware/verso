// World time (including camera velocity) survives a split. Placement is in
// frame percentages, not device pixels. -1 selects the authored bind pose.
export const newModel = (asset: string) => ({
  version: 1,
  asset,
  x: 50,
  y: 50,
  size: 80,
  yaw: 20,
  pitch: 10,
  orbit: 0,
  light: 1,
  clip: -1,
  offset: 0,
})
export type Model3D = ReturnType<typeof newModel> & {clipSpeed?:number}
// The offset remains world time, shared with orbit. Speed changes only
// authored clip playback; both halves of a split sample the same clip phase.
export function modelAnimationTime(model:Model3D,time:number) {
  return (time+model.offset)*(model.clipSpeed??1)
}
const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
export function validModel(m: Model3D) {
  return (
    !!m &&
    Object.keys(m).length === 11+(m.clipSpeed===undefined?0:1) &&
    (m.clipSpeed===undefined||within(m.clipSpeed,.25,2)) &&
    m.version === 1 &&
    typeof m.asset === 'string' &&
    /^[a-f0-9]{64}$/.test(m.asset) &&
    within(m.x, 0, 100) &&
    within(m.y, 0, 100) &&
    within(m.size, 1, 300) &&
    within(m.yaw, -360, 360) &&
    within(m.pitch, -90, 90) &&
    within(m.orbit, -180, 180) &&
    within(m.light, 0, 4) &&
    Number.isInteger(m.clip) &&
    within(m.clip, -1, 63) &&
    within(m.offset, 0, 86400)
  )
}
