// Clip-relative display only. The path follows the actual decoded sample
// envelope and never creates a minimum height when a bin contains silence.
export function signalEnvelope(channels:Float32Array[],start:number,length:number,bins:number,fade:(t:number)=>number) {
  const peaks:number[]=[], rms:number[]=[]
  for(let i=0;i<bins;i++){
    const left=Math.floor(start+i*length/bins),right=Math.ceil(start+(i+1)*length/bins)
    // Same bounded sample sweep for peaks and energy; no synthetic bars.
    const stride=Math.max(1,Math.floor((right-left)/2048))
    let peak=0,sum=0,count=0
    for(let n=left;n<right;n+=stride){
      for(const channel of channels){
        const value=channel[n]??0
        peak=Math.max(peak,Math.abs(value));sum+=value*value;count++
      }
    }
    const gain=fade(i/bins)
    peaks.push(peak*gain);rms.push(count?Math.sqrt(sum/count)*gain:0)
  }
  return {peak:peaks,rms}
}
export function peakEnvelope(channels:Float32Array[],start:number,length:number,bins:number,fade:(t:number)=>number) {
  return signalEnvelope(channels,start,length,bins,fade).peak
}

// Overlay real RMS on the same peak-relative scale, never normalize each
// envelope independently (which would make quiet and loud windows look alike).
export function envelopePoints(values:number[],referencePeak:number){
  const n=values.length
  if(!values.some(Boolean))return `0,18 ${n},18 ${n},18 0,18`
  const scale=17/Math.max(.01,referencePeak),y=(v:number,sign:number)=>+(18+v*scale*sign).toFixed(2)
  const top=values.map((v,i)=>`${i+.5},${y(v,-1)}`),bottom=values.map((v,i)=>`${i+.5},${y(v,1)}`).reverse()
  return [`0,${y(values[0],-1)}`,...top,`${n},${y(values[n-1],-1)}`,`${n},${y(values[n-1],1)}`,...bottom,`0,${y(values[0],1)}`].join(' ')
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
