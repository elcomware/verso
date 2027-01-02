import {createSampleLimiter,createTruePeakGuard} from './masterLimiter'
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

class VersoTruePeakLimiter extends AudioWorkletProcessor {
  private guard=createTruePeakGuard(sampleRate,2)
  private frame=new Float64Array(2)
  private result=new Float64Array(2)
  process(inputs:Float32Array[][],outputs:Float32Array[][]) {
    const input=inputs[0],output=outputs[0]
    if(!output?.length)return true
    for(let i=0;i<output[0].length;i++){
      for(let ch=0;ch<2;ch++)this.frame[ch]=input?.[ch]?.[i]??0
      this.guard(this.frame,this.result)
      for(let ch=0;ch<output.length;ch++)output[ch][i]=this.result[ch]??0
    }
    return true
  }
}
registerProcessor('verso-true-peak-limiter',VersoTruePeakLimiter)
