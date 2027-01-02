import {createSampleLimiter} from './masterLimiter'
declare const sampleRate:number
declare abstract class AudioWorkletProcessor {
  abstract process(inputs:Float32Array[][],outputs:Float32Array[][]):boolean
}
declare function registerProcessor(name:string, type:typeof AudioWorkletProcessor):void

class VersoSampleLimiter extends AudioWorkletProcessor {
  private limit=createSampleLimiter(sampleRate)
  process(inputs:Float32Array[][],outputs:Float32Array[][]) {
    const input=inputs[0],output=outputs[0]
    if(!output?.length)return true
    for(let i=0;i<output[0].length;i++){
      let peak=0
      for(const channel of input??[])peak=Math.max(peak,Math.abs(channel[i]??0))
      const gain=this.limit(peak)
      for(let ch=0;ch<output.length;ch++)output[ch][i]=(input?.[ch]?.[i]??0)*gain
    }
    return true
  }
}
registerProcessor('verso-sample-peak-limiter',VersoSampleLimiter)
