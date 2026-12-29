import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogue, entryRule, fonts, instantiate } from '../../src/features/creative/catalogue.ts'
import { accessLabel, canReuseLayers, eligible, entitled } from '../../src/features/creative/access.ts'
import { pageTemplateKind, fitPageTemplate } from '../../src/features/catalog/pageTemplate.ts'
import { doodleStarter } from '../../src/features/creative/explainers.ts'
import { approach, flow } from '../../src/features/creative/flow.ts'
import { blankPage, formats, importProject } from '../../src/features/projects/model.ts'
import { validLayers } from '../../src/features/layers/layers.ts'
import { plans } from '../../src/features/plans/plans.ts'
import { allows, catalogue as rules } from '../../src/features/plans/catalogue.ts'
import { frameClock, layersAt, validTiming } from '../../src/features/animation/timing.ts'

function rights(plan, overrides = {}) {
  return {
    plan, fr: false, can: () => true, signedIn: false, licences: {},
    enabled: (key, minimum = 'Free') => allows(plan,key,undefined,undefined,minimum),
    ...overrides,
  }
}

test('catalogue keys are unique and every recipe yields valid editable layers for every preset', () => {
  assert.equal(new Set(catalogue.map(e => e.key)).size, catalogue.length)
  assert.equal(new Set(fonts.map(f => f.id)).size, fonts.length)
  for (const [kind, count] of [['vector', 244], ['pattern', 15], ['component', 17]])
    assert.equal(catalogue.filter(e => e.kind === kind).length, count)
  const owner = rights('Ultimate')
  for (const format of Object.keys(formats)) {
    const page = blankPage()
    for (const entry of catalogue) {
      const layers = instantiate(entry.key, format, page, owner)
      const where = entry.key + ' / ' + format
      assert.ok(layers?.length && validLayers({ layers }), where)
      assert.ok(layers.every(l => l.libraryPack === entry.pack), where)
    }
  }
})

test('plan hints match insert and reuse permissions, including mixed selections', () => {
  const page = blankPage()
  const examples = [
    ['Violet Grid', 'part/tab', plans],
    ['Coral Noir', 'part/discount', plans],
    ['Process Studio', 'part/sequence', plans],
  ]
  for (const plan of plans) {
    const user = rights(plan)
    const badge = instantiate('part/number', 'square', page, user)
    assert.ok(badge.length)
    for (const [pack, key, tiers] of examples) {
      const allowed = tiers.includes(plan)
      assert.deepEqual(eligible(pack, user), tiers)
      assert.equal(accessLabel(pack, user), allowed ? 'Available' : tiers.join(' · '))
      assert.equal(Boolean(instantiate(key, 'square', page, user)), allowed)
      assert.equal(canReuseLayers([...badge, { libraryPack: pack }], user), allowed)
    }
  }
  const insert = user => instantiate('part/number', 'square', page, user)
  for (const denied of ['projects.write', 'assets.read'])
    assert.equal(insert(rights('Ultimate', { can: key => key !== denied })), undefined)
  assert.equal(insert(rights('Ultimate', { enabled: key => key !== 'tool.graphics' })), undefined)
  assert.equal(instantiate('part/missing', 'square', page, rights('Ultimate')), undefined)
  assert.equal(entitled('Unlisted pack', rights('Ultimate')), false)
})

test('each asset can be locked separately or by its group, including after local reuse',()=>{
  const page=blankPage()
  const deny=key=>rights('Ultimate',{enabled:k=>allows('Ultimate',k,{ultimate:{[key]:0}})})
  for(const entry of catalogue) {
    const key=entryRule(entry)
    assert.ok(rules.has(key),key)
    const owner=rights('Ultimate')
    const layers=instantiate(entry.key,'square',page,owner)
    assert.equal(instantiate(entry.key,'square',page,deny(key)),undefined,key)
    assert.equal(canReuseLayers(structuredClone(layers),deny(key)),false,key)
    if(entry.pack) {
      const pack=deny('pack.'+entry.pack)
      assert.equal(instantiate(entry.key,'square',page,pack),undefined,key)
      assert.equal(canReuseLayers(layers,pack),false,key)
    }
  }
  for(const plan of plans){
    const user=rights(plan)
    assert.ok(instantiate('vector/2','square',page,user))
    for(const key of ['vector/191','vector/232','vector/167']){
      assert.equal(!!instantiate(key,'square',page,user),plan==='Ultimate',key)
    }
  }
})

test('hosted access follows the owner matrix and rechecks expiry even when the effective grant is cached', () => {
  const key = 'pack.Coral Noir'
  const base = { free: { packs: 1, [key]: 0 }, mini: { packs: 1, [key]: 1 }, max: { packs: 1, [key]: 0 } }
  const user = rights('Free', { base, signedIn: true, enabled: () => true })
  const withExpiry = expiry => ({ ...user, licences: { [key]: expiry } })
  const active = withExpiry(new Date(Date.now() + 86400000).toISOString())
  assert.deepEqual(eligible('Coral Noir', active), ['Mini'])
  const layers = instantiate('part/discount', 'square', blankPage(), active)
  assert.ok(canReuseLayers(layers, active))
  for (const revoked of [
    user, withExpiry('2001-01-01'), withExpiry('invalid'), { ...active, signedIn: false },
    { ...active, enabled: k => k !== 'packs' }, { ...active, enabled: k => k !== key },
  ]) {
    assert.equal(canReuseLayers(layers, revoked), false)
    assert.equal(instantiate('part/discount', 'square', blankPage(), revoked), undefined)
  }
  assert.equal(entitled('Coral Noir', { ...user, plan: 'Mini' }), true)
  assert.equal(entitled('Coral Noir', { ...user, plan: 'Max' }), false)
})

test('configuring a badge makes independent copies with bilingual labels and bounded values', () => {
  const make = value => instantiate('part/discount', 'portrait', blankPage(), rights('Max', { fr: true }), value, '#ab3456')
  const first = make(12.5), second = make(125)
  assert.ok(first.every(l => !second.some(other => other.id === l.id)))
  assert.equal(first[0].ink, '#ab3456')
  assert.equal(first[1].en, '13%')
  assert.equal(first[1].fr, '13 %')
  assert.equal(second[1].fr, '100 %')
  assert.equal(make(-3)[1].en, '0%')
  first[0].cornerRadius = 0
  assert.equal(second[0].cornerRadius, 50)
})

test('2–5 steps create one independently editable group per step and survive project import in both languages', () => {
  const steps = [...approach, ...approach]
  for (const count of [1, 6]) assert.throws(() => flow('video', 'en', steps.slice(0, count)), /2–5/)
  for (const count of [2, 3, 4, 5]) {
    for (const kind of ['infographic', 'diagram', 'video']) {
      for (const locale of ['en', 'fr']) {
        const project = flow(kind, locale, steps.slice(0, count))
        const page = project.pages[0]
        assert.equal(project.format, kind === 'infographic' ? 'portrait' : 'landscape')
        assert.equal(project.name, page[locale].title)
        assert.equal(new Set(page.layers.map(l => l.folderId).filter(Boolean)).size, count)
        assert.ok(page.layers.every(l => l.libraryPack === (kind === 'infographic' ? undefined : 'Process Studio')))
        if (kind === 'video') assert.ok(validTiming(page.timing, page.duration))
        else assert.ok(!page.timing && page.layers.every(l => !l.window))
        const copy = importProject(JSON.stringify(project))
        assert.equal(copy.contentType, kind)
        assert.equal(copy.locale, locale)
        assert.deepEqual(copy.pages, JSON.parse(JSON.stringify(project.pages)))
      }
    }
  }
})

test('explainer reveals connectors before the next symbol and removes focus rings without mutating the scene', () => {
  const { pages } = flow('video', 'en')
  const [page] = pages
  assert.equal(frameClock(pages).frames, 330)
  assert.equal(page.timing.effect, 'Line reveal')
  const visible = time => layersAt(page, time).layers.filter(l => !l.hidden)
  const symbols = time => visible(time).filter(l => l.kind === 'element').map(l => l.elementId)
  const rings = time => visible(time).filter(l => l.name === 'Focus ring')
  assert.deepEqual(symbols(0), [])
  assert.deepEqual(symbols(2), [approach[0].symbol])
  assert.equal(rings(2).length, 1)
  assert.deepEqual(symbols(3), [approach[0].symbol, 23])
  assert.deepEqual(symbols(4), [approach[0].symbol, 23, approach[1].symbol])
  const end = page.duration - 1 / 30
  assert.deepEqual(symbols(end), [approach[0].symbol, 23, approach[1].symbol, 23, approach[2].symbol])
  assert.equal(rings(end).length, 0)
  assert.equal(page.layers.some(l => l.hidden), false)
})

test('Page templates follow the project kind and the active video stage', () => {
  const single = {pages:[blankPage()]}
  for(const contentType of ['video','carousel','poster','diagram','infographic']){
    assert.equal(pageTemplateKind({...single,contentType},false,true),contentType)
    assert.equal(pageTemplateKind({...single,contentType},true,true),'video')
  }
  assert.equal(pageTemplateKind(single,false,true),'poster')
  assert.equal(pageTemplateKind({pages:[blankPage(),blankPage()]},false,true),'carousel')
  assert.equal(pageTemplateKind({...single,videoProject:true},false,true),'video')
  assert.equal(pageTemplateKind({...single,contentType:'video'},true,false),'poster')
})

test('A landscape scene fits each canvas and keeps its final animation in a short scene', () => {
  const source=doodleStarter('en').pages[0]
  const original=structuredClone(source)
  for(const format of Object.keys(formats)){
    const page=fitPageTemplate(source,'landscape',format,3)
    assert.ok(validLayers(page),format)
    for(const {motion} of page.layers){
      assert.ok(motion.startTime+motion.drawDuration<=3000)
    }
  }
  assert.deepEqual(source,original)
})
