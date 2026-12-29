// Reproduce using node --expose-gc frontend/experiments/grammar.mjs.
// The isolated import has no editor, dictionaries, client prompts or network.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
global.gc?.()
const heap=process.memoryUsage().heapUsed
const t=performance.now()
const {versoAgent:agent}=await import('../src/verso-agent/index.ts')
const init=performance.now()-t
const scripts={
  en:'The new application is ready. The school checks the form. The parents has the file. ',
  fr:'La nouvelle demande est prête. Les parents vérifient les documents. Les écoles reçoit le dossier. ',
}
const cold=performance.now()
assert.equal(agent.reviewSentence(scripts.en,agent.context(agent.start('en').brief,'article','paragraph')).length,1)
console.log({node:process.version,arch:process.arch,importMs:init,firstCheckMs:performance.now()-cold})
for (const [lang,line] of Object.entries(scripts)) {
  const plan=agent.context(agent.start(lang).brief,'article','paragraph')
  for(const count of [1,Math.floor(15000/line.length)]){
    const paragraph=line.repeat(count)
    const times=[]
    for(let i=0;i<(count===1?3000:250)+30;i++){
      const sample=paragraph+(i%10)
      const start=performance.now()
      const found=agent.reviewSentence(sample,plan)
      if(i>=30)times.push(performance.now()-start)
      assert.equal(found.length,count)
    }
    times.sort((a,b)=>a-b)
    const percentile=n=>Number(times[Math.floor(n*times.length)].toFixed(3))
    console.log(lang,paragraph.length,times.length,{p50Ms:percentile(.50),p95Ms:percentile(.95)})
  }
}
global.gc?.()
console.log({retainedDeltaKiB:Math.round((process.memoryUsage().heapUsed-heap)/1024),nodePeakRSSKiB:process.resourceUsage().maxRSS})
