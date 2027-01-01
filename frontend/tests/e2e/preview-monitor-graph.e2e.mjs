// Isolated Chromium WebAudio graph test; no real microphone, music or account.
// Test the exact imported production meter on genuine preview AudioNodes.
import { chromium } from 'playwright'
import ts from 'typescript'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const code=ts.transpileModule(await readFile(new URL('../../src/features/video/previewMonitor.ts',import.meta.url),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--autoplay-policy=user-gesture-required']})
try{
  const page=await browser.newPage()
  await page.setContent('<button id="play">Play test noise</button>')
  await page.evaluate(async moduleCode=>{
    const uri=URL.createObjectURL(new Blob([moduleCode],{type:'text/javascript'}))
    const {createPeakMonitor}=await import(uri)
    URL.revokeObjectURL(uri)
    document.getElementById('play').onclick=async()=>{
      const context=new AudioContext()
      const clip=context.createGain(),master=context.createGain()
      clip.connect(master)
      master.connect(context.destination)
      const monitor=createPeakMonitor(context,master)
      const clipMonitor=createPeakMonitor(context,clip)
      const buffer=context.createBuffer(2,context.sampleRate,context.sampleRate)
      let random=77
      for(let i=0;i<buffer.length;i++){
        random=(random*1664525+1013904223)>>>0
        const value=(random/0xffffffff-.5)*.5
        buffer.getChannelData(0)[i]=value
        // Inversion proves independent stereo readings, not a mono downmix.
        buffer.getChannelData(1)[i]=-value
      }
      const source=context.createBufferSource()
      source.buffer=buffer;source.loop=true;source.connect(clip)
      await context.resume()
      source.start()
      window.probe={monitor,clipMonitor,master,clip,context,source}
    }
  },code)
  await page.getByRole('button',{name:'Play test noise'}).click()
  await page.waitForFunction(()=>window.probe?.monitor?.read()>.12)
  let levels=await page.evaluate(()=>[probe.monitor.read(),probe.clipMonitor.read()])
  assert.ok(levels.every(level=>level>.12&&level<=.251),JSON.stringify(levels))
  await page.evaluate(()=>{probe.master.gain.value=0})
  await page.waitForFunction(()=>probe.monitor.read()===0&&probe.clipMonitor.read()>.12)
  await page.evaluate(()=>{probe.master.gain.value=1;probe.clip.gain.value=0})
  await page.waitForFunction(()=>probe.monitor.read()===0&&probe.clipMonitor.read()===0)
  await page.evaluate(()=>{probe.clip.gain.value=.5})
  await page.waitForFunction(()=>probe.monitor.read()>.06&&probe.monitor.read()<=.126)
  levels=await page.evaluate(async()=>{
    probe.monitor.dispose();probe.clipMonitor.dispose()
    probe.source.stop();probe.source.disconnect();probe.clip.disconnect();probe.master.disconnect()
    await probe.context.close()
    return [probe.monitor.read(),probe.clipMonitor.read(),probe.context.state]
  })
  assert.deepEqual(levels,[0,0,'closed'])
  console.log('Actual stereo analyser, clip gain, preview mute and resource release passed.')
} finally {await browser.close()}
