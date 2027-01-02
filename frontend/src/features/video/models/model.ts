import {validSourceName} from '../../animation/videoSource.ts'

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
export type Model3D = ReturnType<typeof newModel> & {clipSpeed?:number;cameraDistance?:number;name?:string}
// The offset remains world time, shared with orbit. Speed changes only
// authored clip playback; both halves of a split sample the same clip phase.
export function modelAnimationTime(model:Model3D,time:number) {
  return (time+model.offset)*(model.clipSpeed??1)
}
// Distance is dimensionless: glTF scene scales are arbitrary. A unit is
// the imported model's bounding radius, not a claimed physical metre.
export const modelCameraDistance=(model:Model3D)=>model.cameraDistance??3.3
export const modelViewPresets=[{yaw:0,en:'Front',fr:'Face'},{yaw:45,en:'Three-quarter',fr:'Trois quarts'},{yaw:90,en:'Side',fr:'Profil'},{yaw:180,en:'Back',fr:'Dos'}] as const
const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
export function validModel(m: Model3D) {
  return (
    !!m &&
    Object.keys(m).length === 11+Number(m.clipSpeed!==undefined)+Number(m.cameraDistance!==undefined)+Number(m.name!==undefined) &&
    (m.cameraDistance===undefined||within(m.cameraDistance,2.5,8)) &&
    (m.name===undefined||validSourceName(m.name)) &&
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
