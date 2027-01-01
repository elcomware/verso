// Clip-relative display only. The path follows the actual decoded sample
// envelope and never creates a minimum height when a bin contains silence.
export function peakEnvelope(channels:Float32Array[], start:number, length:number, bins:number, fade:(t:number)=>number) {
  return Array.from({length:bins},(_,i)=>{
    const left=Math.floor(start+i*length/bins)
    const right=Math.ceil(start+(i+1)*length/bins)
    // Scan every sample in ordinary clips, cap reads for very long recordings.
    const stride=Math.max(1,Math.floor((right-left)/2048))
    let peak=0
    for(let n=left;n<right;n+=stride){
      for(const channel of channels) peak=Math.max(peak,Math.abs(channel[n]??0))
    }
    return peak*fade(i/bins)
  })
}

export function envelopePath(values:number[]) {
  const n=values.length
  const scale=17/Math.max(.01,...values)
  if (!values.some(Boolean)) return `M0 18L${n} 18L${n} 18L0 18Z`
  const y=(v:number,sign:number)=>+(18+v*scale*sign).toFixed(2)
  const top=values.map((v,i)=>`L${i+.5} ${y(v,-1)}`).join('')
  const bottom=values.map((v,i)=>`L${i+.5} ${y(v,1)}`).reverse().join('')
  return `M0 ${y(values[0],-1)}${top}L${n} ${y(values[n-1],-1)}L${n} ${y(values[n-1],1)}${bottom}L0 ${y(values[0],1)}Z`
}

// Represents material still present beyond the movie's right boundary.
export function sourceOverhang(start:number,length:number,trimStart:number,trimEnd:number,movieDuration:number) {
  return Math.max(0,start+length-trimStart-trimEnd-movieDuration)
}
