// A development benchmark, separate from both the application and its tests.
// Optional argument is an evaluator's local jsRealB 5.6.0 distribution.
// No downloading and no real user material.
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { versoAgent } from '../src/verso-agent/index.ts'

function measure(label, count, warmup, run) {
  const samples = []
  for (let i = 0; i < warmup; i++) run(i)
  for (let i = 0; i < count; i++) {
    const t = performance.now()
    run(i)
    samples.push(performance.now() - t)
  }
  samples.sort((a,b) => a-b)
  console.log(label, { count, medianMs:samples[count / 2], p95Ms:samples[Math.floor(count * .95)] })
}
const briefs = ['en','fr'].map(lang => ({
  ...versoAgent.start(lang).brief, topic:'School admissions', audience:'parents',
}))
const input = ['The schools checks the documents.', 'Les parents reçoit le document.']
measure('Verso context and agreement', 10000, 500, i => {
  const lang = i & 1
  const plan = versoAgent.context(briefs[lang], 'article', 'paragraph')
  assert.equal(versoAgent.reviewSentence(input[lang], plan).length, 1)
})

if (process.argv[2]) {
  const module = pathToFileURL(resolve(process.argv[2]))
  global.gc?.()
  const memory = process.memoryUsage().heapUsed
  const start = performance.now()
  const { default:realizer } = await import(module.href)
  const importMs = performance.now()-start
  const { S, NP, VP, D, N, A, V, loadEn, loadFr } = realizer
  function sentence(fr, number, mode) {
    if (fr) loadFr()
    else loadEn()
    const subject = NP(D(fr?'le':'the'), N(fr?'école':'school')).n(number)
    const object = NP(D(fr?'le':'the'), N(fr?'demande':'application'), A(fr?'nouveau':'new')).n(number)
    const clause = S(subject, VP(V(fr?'vérifier':'check'), object))
    if (mode==='future') clause.t('f')
    if (mode==='question') clause.typ({int:'yon'})
    if (mode==='negative') clause.typ({neg:true})
    return String(clause).trim()
  }
  const cases = []
  for (const fr of [false,true]) for (const number of ['s','p']) {
    for (const mode of ['statement','future','question','negative']) {
      const result = sentence(fr, number, mode)
      console.log(result)
      cases.push([fr, number, mode, result])
    }
  }
  assert.equal(cases[0][3], 'The school checks the new application.')
  assert.equal(cases[12][3], 'Les écoles vérifient les nouvelles demandes.')
  global.gc?.()
  console.log('Import and retained JS heap after examples', { importMs, additionalMiB: (process.memoryUsage().heapUsed-memory)/1048576 })
  measure('External sentence realisation', 4000, 160, i => {
    const [fr, number, mode, expected] = cases[(i*7)%16]
    assert.equal(sentence(fr,number,mode), expected)
  })
}
