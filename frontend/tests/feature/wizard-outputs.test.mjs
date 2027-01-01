import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { importProject, platforms } from '../../src/features/projects/model.ts'
import { neutral, contrast } from '../../src/features/brand/brand.ts'
import { channelFor } from '../../src/features/publishing/copy.ts'
import { content, stack } from '../../src/features/layers/layers.ts'
import { articleFile, readArticleFile } from '../../src/features/articles/articlePlan.ts'
import { wizardDocument } from '../../src/features/articles/wizardDocument.ts'
import { compose as generate, headings } from '../../src/verso-agent/index.ts'
import { defaults } from '../../src/verso-agent/index.ts'

// Resolve the renderer’s bundler imports. A basic ruler makes wrapping
// deterministic in Node. Browser tests exercise the installed fonts.
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../../src/features/wizard/outputs.ts', import.meta.url))],
  bundle: true, format: 'esm', write: false,
})
const { visual, documentDraft } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const ruler = {
  measureText(s) { return { width: Array.from(s).length * Number(this.font.match(/([\d.]+)px/)[1]) * .56 } },
}
globalThis.document = { createElement: () => ({ getContext: () => ruler }) }
after(() => { delete globalThis.document })

const brief = { topic: 'Making tea', goal: 'guide', tone: 'warm', lang: 'en', audience: '', facts: [], action: '' }
const fixture = n => ({
  title: 'Tea for two', caption: 'An invitation to tea.',
  sections: Array.from({ length: n }, (_, i) => ({ title: 'Heading ' + i, body: 'Passage ' + i + '. **Literal** <text>.' })),
})
const photo = { url: 'data:image/jpeg;base64,/9j/2Q==', credit: 'Photo by Ava', alt: 'Two mugs' }

test('every channel opens editable, portable projects without losing approved text or inventing translated copy', () => {
  for (const lang of ['en', 'fr']) for (const platform of platforms) {
    for (const kind of ['post', 'diagram', 'infographic', 'carousel', 'video']) {
      const copy = fixture(kind === 'post' ? 1 : 8)
      const project = importProject(JSON.stringify(visual(copy, kind, { ...brief, lang }, platform)))
      const { pages } = project
      const cover = pages[0]
      assert.equal(project.locale, lang)
      assert.equal(project.platform, platform)
      assert.equal(project.revision, 0)
      assert.equal(pages.length, ['video', 'carousel'].includes(kind) ? 9 : 1)
      assert.equal(!!project.videoProject, kind === 'video')
      if (kind === 'video') assert.ok(pages.every(p => p.duration >= 4 && p.timing.effect === 'Rise' && !p.timing.source))
      assert.equal(cover[lang].caption, copy.caption)
      assert.equal(cover[lang === 'en' ? 'fr' : 'en'].caption, '')
      const channel = channelFor(platform)
      if (channel) assert.deepEqual(cover.channelCaptions, { [lang]: { [channel.id]: copy.caption } })
      else assert.equal(cover.channelCaptions, undefined)
      const values = pages.flatMap(p => stack(p).filter(l => l.kind === 'text').map(l => content(p, l, lang)))
      for (const line of [copy.title, ...copy.sections.flatMap(s => [s.title, s.body])])
        assert.equal(values.filter(x => x === line).length, 1)
    }
  }
})

test('accepted photo and credit appear only once in the project', () => {
  const copy = fixture(4)
  const project = visual(copy, 'carousel', brief, 'Instagram', undefined, photo)
  assert.equal(project.pages.flatMap(p => stack(p).filter(l => l.photo === photo.url)).length, 1)
  assert.equal(project.pages[0].en.alt, photo.alt)
  assert.equal(project.pages[0].channelCaptions.en.instagram, copy.caption + '\n\n' + photo.credit)
  assert.doesNotThrow(() => importProject(JSON.stringify(project)))
  assert.notEqual(project.id, visual(copy, 'carousel', brief, 'Instagram').id)
})

test('readable artwork keeps the selected brand intact even with low-contrast ink', () => {
  const brand = Object.freeze({ ...neutral, name: 'Teahouse', ink: '#FEFEFE' })
  const [post] = visual(fixture(1), 'post', brief, 'X', brand).pages
  assert.deepEqual(post.brand, brand)
  for (const layer of stack(post).filter(l => l.kind === 'text'))
    assert.ok(contrast(post.fill, layer.ink) >= 4.5)
})

test('article and book drafts survive a file round trip and keep social copy separate from CMS metadata', () => {
  for (const kind of ['article', 'book']) {
    const copy = fixture(4)
    const { wizard } = documentDraft(copy, kind, { ...brief, lang: 'fr' }, 'Facebook', photo)
    assert.equal(wizard.network, 'facebook')
    assert.equal(wizard.caption, copy.caption + '\n\n' + photo.credit)
    const draft = wizardDocument(wizard, 'Africa/Lome')
    const doc = readArticleFile(articleFile(draft))
    assert.equal(doc.title, copy.title)
    assert.equal(doc.locale, 'fr')
    assert.equal(doc.status, 'draft')
    assert.equal(doc.scheduledAt, '')
    assert.equal(doc.excerpt, '')
    assert.equal(doc.site, '')
    assert.equal(doc.blocks[0].src, photo.url)
    assert.equal(doc.blocks[0].alt, photo.alt)
    assert.equal(doc.blocks[0].caption, photo.credit)
    assert.deepEqual(doc.blocks.filter(b => b.rich).map(b => b.text), copy.sections.flatMap(s => [s.title, s.body]))
    assert.equal(doc.blocks.filter(b => b.kind === 'pagebreak').length, kind === 'book' ? 3 : 0)
    assert.equal(!!doc.layout?.cover, kind === 'book')
    if (kind === 'book') {
      const [layer] = doc.layout.cover.elements
      assert.equal(layer.panel, 'front')
      assert.equal(layer.src, photo.url)
      assert.equal(layer.text, photo.alt)
    }
  }
})

test('local WAV source is an editable article/book block, stays in the saved native file and is removable', () => {
  // One second of synthetic PCM silence; no protected audio or live network.
  const wav = Buffer.alloc(44+16000)
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34)
  wav.write('data',36); wav.writeUInt32LE(16000,40)
  const audio={name:'courtyard-interview.wav',src:'data:audio/wav;base64,'+wav.toString('base64')}
  for(const kind of ['article','book']) {
    const copy=fixture(2)
    const seed=documentDraft(copy,kind,brief,'LinkedIn',photo,audio).wizard
    const restored=readArticleFile(articleFile(wizardDocument(seed,'UTC')))
    const block=restored.blocks.find(b=>b.kind==='audio')
    assert.equal(block.src,audio.src)
    assert.equal(block.alt,audio.name)
    assert.equal(block.transcript,undefined,'No invented transcription')
    assert.equal(restored.blocks.filter(b=>b.rich).map(b=>b.text).join(' '),copy.sections.flatMap(x=>[x.title,x.body]).join(' '))
    const removed=readArticleFile(articleFile({...restored,blocks:restored.blocks.filter(b=>b.id!==block.id)}))
    assert.ok(!removed.blocks.some(b=>b.kind==='audio'))
    assert.throws(()=>documentDraft(copy,kind,brief,'LinkedIn',undefined,{...audio,src:'https://third-party.example/audio.wav'}),/WAV/)
  }
})

test('unsupported media and text that will not fit return actionable errors instead of truncation', () => {
  const copy = fixture(1)
  const post = p => visual(copy, 'post', brief, 'LinkedIn', undefined, p)
  assert.throws(() => post({ ...photo, url: 'https://example.com/photo.jpg' }), /JPEG/)
  assert.throws(() => post({ ...photo, alt: '' }), /Describe/)
  copy.caption = 'x'.repeat(3999)
  assert.throws(() => post(photo), /caption/)
  copy.caption = ''
  copy.sections[0].body = 'Too long. '.repeat(390)
  assert.throws(() => post(), /Shorten/)
  assert.throws(() => visual(copy, 'post', { ...brief, lang: 'fr' }, 'Instagram'), /Raccourcissez/)
})

test('generated English and French campaigns transfer to all seven formats', () => {
  for (const lang of ['en', 'fr']) {
    const input = { ...brief, topic: lang === 'en' ? 'School admissions' : 'Inscriptions scolaires', lang }
    const title = headings(input)[0].title
    for (const kind of ['post', 'diagram', 'infographic', 'carousel', 'video', 'article', 'book']) {
      const { count, budget } = defaults(kind, 20)
      const { copy, issues } = generate({ brief: input, kind, title, count, maxWords: budget, seed: 0 })
      assert.deepEqual(issues, [])
      if (kind === 'article' || kind === 'book')
        wizardDocument(documentDraft(copy, kind, input, 'LinkedIn').wizard, 'UTC')
      else importProject(JSON.stringify(visual(copy, kind, input, 'LinkedIn')))
    }
  }
})

test('the editor and independent agent agree on every destination identifier', async () => {
  const agent = await import('../../src/verso-agent/index.ts')
  assert.deepEqual(agent.platforms, platforms)
})

test('Two contrasted grounded briefs produce seven real editable artifacts in their authored language',()=>{
  for(const b of [
    {...brief,lang:'en',literal:true,topic:'Town pottery circle',audience:'Families',facts:['Registration is free.','Saturday at 10 am.','Bring a towel.','Venue details by email.'],goal:'invite',action:'Reserve a place.'},
    {...brief,lang:'fr',literal:true,topic:'Atelier de céramique',audience:'Parents',facts:['Le tarif est de 5 000 XOF.','Samedi à 10 h.','Apportez une serviette.','Renseignements par courriel.'],goal:'explain',action:'Posez votre question.'},
  ]){
    for(const kind of ['post','carousel','infographic','diagram','video','article','book']){
      const {count,budget}=defaults(kind,10), result=generate({brief:b,kind,count,maxWords:budget,title:b.topic,seed:0})
      assert.deepEqual(result.issues,[],kind+' '+b.lang)
      const copy=result.copy
      if(kind==='book'||kind==='article'){
        const doc=readArticleFile(articleFile(wizardDocument(documentDraft(copy,kind,b,'LinkedIn').wizard,'Africa/Lome')))
        assert.equal(doc.locale,b.lang);assert.equal(doc.status,'draft');assert.equal(doc.layout?.cover!==undefined,kind==='book')
        const words=doc.blocks.filter(x=>x.rich).map(x=>x.text)
        for(const section of copy.sections){assert.ok(words.includes(section.title));assert.ok(words.includes(section.body))}
        for(const fact of b.facts)assert.ok(words.some(text=>text.includes(fact)),kind+' contains exact authored text')
      }else{
        const project=importProject(JSON.stringify(visual(copy,kind,b,'LinkedIn')))
        assert.equal(project.locale,b.lang);assert.equal(project.contentType,kind==='post'?'poster':kind)
        assert.equal(project.pages.length,['carousel','video'].includes(kind)?count+1:1)
        const text=project.pages.flatMap(p=>stack(p).filter(l=>l.kind==='text').map(l=>content(p,l,b.lang)))
        for(const fact of b.facts)assert.ok(text.some(line=>line.includes(fact)),kind+' contains exact authored text')
        if(kind==='video')assert.ok(project.pages.every(p=>p.timing&&!p.timing.source&&p.duration>=4))
        if(kind==='diagram')assert.ok(project.pages[0].layers.some(l=>l.id==='connector'))
        if(kind==='infographic')assert.ok(!project.pages[0].layers.some(l=>l.id==='connector'))
      }
    }
  }
})
