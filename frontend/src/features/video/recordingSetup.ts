import {slots,trackSegment,type Mix,type Segment,type Slot} from './audioMix.ts'

// enumerateDevices returns empty IDs/labels until the browser permits their
// exposure. Never request a stream just to populate a list, never invent IDs.
export function microphoneChoices(devices: readonly Pick<MediaDeviceInfo,'kind'|'deviceId'|'label'>[]) {
  const seen=new Set(['','default'])
  return devices.flatMap(device=>{
    if(device.kind!=='audioinput'||seen.has(device.deviceId))return []
    seen.add(device.deviceId)
    return [{id:device.deviceId,label:device.label}]
  })
}
export function microphoneConstraints(id:string): MediaStreamConstraints {
  return {audio:id ? {deviceId:{exact:id}} : true}
}
export function validRecordingStart(value:number,duration:number) {
  return Number.isFinite(value)&&value>=0&&value<duration
}

// Recording monitor is a read-only view of actual film inputs. It cannot
// admit the selected/replaced voice or bypass existing mute/solo/access.
export function recordingMonitorInputs({tracks,clips,duration,offset,excluded,solo,previewMuted,allowed,clipsAllowed}:{
  tracks:Partial<Record<Slot,Mix&{buffer:AudioBuffer}>>
  clips:Segment[]
  duration:number
  offset:number
  excluded:Slot
  solo?:Slot
  previewMuted:boolean
  allowed:(slot:Slot)=>boolean
  clipsAllowed:boolean
}):{cut:Segment;slot?:Slot}[]{
  if(previewMuted||!validRecordingStart(offset,duration))return []
  const result:{cut:Segment;slot?:Slot}[]=[]
  for(const slot of slots){
    const track=tracks[slot]
    if(!track||slot===excluded||!allowed(slot)||track.muted||track.gain<=0||(solo&&solo!==slot))continue
    const cut=trackSegment(track,duration)
    if(cut&&cut.end>offset)result.push({cut,slot})
  }
  if(clipsAllowed&&!solo)for(const cut of clips)if(cut.gain>0&&cut.end>offset)result.push({cut})
  return result
}
export type RecordingMonitor={stop:()=>void;active:()=>boolean}
