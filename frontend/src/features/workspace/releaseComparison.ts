// Stable channel results never compare against a source hash or build label.
const stablePattern=/^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/
const versionPattern=/^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/

export function compareStableRelease(installed:unknown,release:unknown):'available'|'current'|'unknown' {
  const latest=typeof release==='string'&&release.length<=32?stablePattern.exec(release):null
  if(!latest)throw Error('Invalid stable release')
  const current=typeof installed==='string'&&installed.length<=128?versionPattern.exec(installed):null
  if(!current||current[4]?.split('.').some(part=>/^0\d+$/.test(part)))return 'unknown'
  for(let i=1;i<=3;i++){
    const difference=Number(latest[i])-Number(current[i])
    if(difference!==0)return difference>0?'available':'current'
  }
  return current[4]?'available':'current'
}

const previewPattern=/^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})-(alpha|beta|preview|rc)\.(0|[1-9]\d{0,5})$/
export function comparePreviewRelease(installed:unknown,release:unknown):'available'|'current'|'unknown' {
  const latest=typeof release==='string'&&release.length<=48?previewPattern.exec(release):null
  if(!latest)throw Error('Invalid preview release')
  const current=typeof installed==='string'&&installed.length<=128?versionPattern.exec(installed):null
  if(!current||current[4]?.split('.').some(part=>/^0\d+$/.test(part)))return 'unknown'
  for(let i=1;i<=3;i++){
    const difference=Number(latest[i])-Number(current[i])
    if(difference!==0)return difference>0?'available':'current'
  }
  if(!current[4])return 'current'
  const a=[latest[4],latest[5]],b=current[4].split('.')
  for(let i=0;i<Math.max(a.length,b.length);i++){
    if(i===a.length)return 'current'
    if(i===b.length)return 'available'
    if(a[i]===b[i])continue
    const numericA=/^\d+$/.test(a[i]),numericB=/^\d+$/.test(b[i])
    if(numericA&&numericB)return BigInt(a[i])>BigInt(b[i])?'available':'current'
    if(numericA!==numericB)return numericA?'current':'available'
    return a[i]>b[i]?'available':'current'
  }
  return 'current'
}
