import assert from 'node:assert/strict'
import test from 'node:test'
import { createPeakMonitor, peakSample, peakBar, peakDb } from '../../src/features/video/previewMonitor.ts'

test('Real meter maths keeps asymmetric stereo peaks and reports clipping without inventing gain',()=>{
  assert.equal(peakSample(new Float32Array([-.5,.25,0])),.5)
  assert.equal(peakSample(new Float32Array([0,1.25,-.1])),1.25)
  assert.equal(peakBar(0),0)
  assert.equal(peakBar(1.25),1)
  assert.equal(peakBar(.001),0)
  assert.equal(peakDb(.5),-6)
  assert.equal(peakDb(0),-Infinity)
})

test('Monitor branches preserve audio routing, sample independent channels and disconnect only their own connections',()=>{
  const all=[]
  function node(kind){
    const result={
      kind, connections:new Set(), disconnects:[], fftSize:2048,
      connect(target,output=0){this.connections.add(target);this.lastOutput=output;return target},
      disconnect(target){this.disconnects.push(target);if(target)this.connections.delete(target);else this.connections.clear()},
    }
    all.push(result)
    return result
  }
  const source=node('source'), destination=node('destination')
  source.connect(destination)
  const streams=[new Float32Array([.2,-.3]),new Float32Array([-.75,.2])]
  const c={
    createGain:()=>node('tap'),
    createChannelSplitter:()=>node('split'),
    createAnalyser:()=>{
      const n=node('analyser'), stream=streams.shift()
      n.getFloatTimeDomainData=target=>{target.fill(0);target.set(stream)}
      return n
    },
  }
  const meter=createPeakMonitor(c,source)
  assert.ok(meter)
  assert.equal(meter.read(),.75)
  const tap=all.find(n=>n.kind==='tap')
  assert.deepEqual([tap.channelCount,tap.channelCountMode,tap.channelInterpretation],[2,'explicit','speakers'])
  assert.equal(source.connections.size,2)
  assert.ok(source.connections.has(destination))
  meter.dispose()
  meter.dispose()
  assert.deepEqual([...source.connections],[destination])
  for(const n of all.filter(n=>['tap','split','analyser'].includes(n.kind)))assert.equal(n.connections.size,0)
})

test('Unavailable analyser is optional and removes partially constructed graph without touching audio destination',()=>{
  const source={links:new Set(),connect(n){this.links.add(n);return n},disconnect(n){this.links.delete(n)}}
  const destination={}
  source.connect(destination)
  const target={connect(){throw Error('Unsupported')},disconnect(){}}
  const meter=createPeakMonitor({createGain:()=>target,createChannelSplitter:()=>target,createAnalyser:()=>target},source)
  assert.equal(meter,undefined)
  assert.deepEqual([...source.links],[destination])
})
