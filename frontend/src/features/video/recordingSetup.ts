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
