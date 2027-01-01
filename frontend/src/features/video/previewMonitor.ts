// Read-only peak meter for the actual preview graph. No microphone, recording,
// exported mix, normalisation or gain correction is involved.
export function peakSample(values: Float32Array) {
  let peak=0
  for(const value of values)if(Number.isFinite(value))peak=Math.max(peak,Math.abs(value))
  return peak
}
export function peakDb(peak:number) {
  return Number.isFinite(peak)&&peak>0?Math.round(20*Math.log10(peak)):-Infinity
}
export function peakBar(peak:number) {
  return Number.isFinite(peak)&&peak>0?Math.min(1,Math.max(0,(20*Math.log10(peak)+60)/60)):0
}
export type PeakMonitor = {read:()=>number; dispose:()=>void}

// A dedicated, stereo speaker-interpreted tap preserves mono upmixing and
// independent channel peaks (opposite-phase stereo must not cancel in a mono
// analyser). The source retains its original destination connection. Analyser
// output is intentionally unconnected: this is a meter, not another speaker.
export function createPeakMonitor(context:BaseAudioContext, source:AudioNode):PeakMonitor|undefined {
  const nodes:AudioNode[]=[]
  let tap:GainNode|undefined
  let attached=false
  let disposed=false
  function dispose() {
    if(disposed)return
    disposed=true
    if(tap&&attached)try{source.disconnect(tap)}catch{}
    for(const node of nodes)try{node.disconnect()}catch{}
  }
  try{
    tap=context.createGain()
    nodes.push(tap)
    tap.channelCount=2
    tap.channelCountMode='explicit'
    tap.channelInterpretation='speakers'
    const splitter=context.createChannelSplitter(2)
    nodes.push(splitter)
    source.connect(tap)
    attached=true
    tap.connect(splitter)
    const channels=[0,1].map(channel=>{
      const analyser=context.createAnalyser()
      nodes.push(analyser)
      analyser.fftSize=1024
      splitter.connect(analyser,channel)
      return {analyser,samples:new Float32Array(analyser.fftSize)}
    })
    return {dispose,read:()=>{
      if(disposed)return 0
      let peak=0
      for(const {analyser,samples} of channels){
        analyser.getFloatTimeDomainData(samples)
        peak=Math.max(peak,peakSample(samples))
      }
      return peak
    }}
  }catch{
    dispose()
    return undefined
  }
}
