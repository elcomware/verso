// Run from frontend with STUDIO_BROWSER pointing to Chromium.
// This test uses a local Vite server and inspects actual exported media on Linux.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const directory = await mkdtemp(join(tmpdir(), 'studio-audio-'))
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.STUDIO_BROWSER || undefined,
    args: ['--disable-gpu'],
  })
  const page = await browser.newPage({ acceptDownloads: true })
  await page.route('**/audio-test.html', (r) =>
    r.fulfill({ body: '<!doctype html><meta charset="utf-8">', contentType: 'text/html' }),
  )
  const url = server.resolvedUrls.local[0] + 'audio-test.html'
  // This standalone fixture bypasses the normal workspace bootstrap.
  await page.route('**/api/billing', (route) =>
    route.fulfill({ json: { accountEnabled: false, signedIn: false } }),
  )
  const ready = () => page.evaluate(async () => {
    const { studioFetch, localNamespace } = await import('/src/adapters/platform.ts')
    await studioFetch('/api/billing')
    if (localNamespace() !== 'social-studio.device') throw Error('Guest workspace missing')
  })
  await page.goto(url)
  await ready()
  await page.evaluate(async () => {
    const { importTrack, shoreline, saveMix } = await import('/src/features/video/motionAudio.ts')
    await importTrack('scene-test', shoreline())
    await saveMix('scene-test', { muted: false, gain: 0.5 })
  })
  await page.reload()
  await ready()
  const result = await page.evaluate(async () => {
    const { loadTrack, importTrack } = await import('/src/features/video/motionAudio.ts')
    let refused = false
    try {
      await importTrack('scene-test', new File(['invalid'], 'damaged.wav', { type: 'audio/wav' }))
    } catch {
      refused = true
    }
    const t = await loadTrack('scene-test')
    return {
      duration: t.buffer.duration,
      muted: t.muted,
      gain: t.gain,
      name: t.file.name,
      isolated: !(await loadTrack('different-project')),
      refused,
    }
  })
  assert.deepEqual(result, {
    duration: 32,
    muted: false,
    gain: 0.5,
    name: 'Shoreline.wav',
    isolated: true,
    refused: true,
  })
  const library=await page.evaluate(async()=>{
    const {loadTrack,importTrack,discardTrack,rememberAudio,savedAudio,forgetAudio,saveMix,attachMoonAudio,importSavedAudio,openSavedAudio}=await import('/src/features/video/motionAudio.ts')
    const {builtinId}=await import('/src/features/video/soundLibrary.ts')
    const source=await loadTrack('scene-test')
    await rememberAudio(source,'soundtrack')
    const [recording]=await savedAudio()
    const imported=await importSavedAudio(new File([source.file],'duplicate.wav',{type:source.file.type}),'voice',()=>{})
    if(!imported.duplicate||imported.id!==recording.id)throw Error('Canonical recording duplicate split')
    const exact=await openSavedAudio(recording.id,()=>{})
    if(exact.file.name!==source.file.name||exact.kind!=='soundtrack')throw Error('Existing saved media metadata changed')
    const blocked=async task=>{try{await task();return false}catch{return true}}
    if(!await blocked(()=>openSavedAudio('another-workspace:'+recording.id,()=>{})))throw Error('Foreign recording accepted')
    let calls=0
    if(!await blocked(()=>importSavedAudio(source.file,'voice',()=>{if(++calls===2)throw Error('revoked')})))
      throw Error('Revoked import accepted')
    if(!await blocked(()=>importSavedAudio(new File(['bad'],'bad.wav',{type:'audio/wav'}),'voice',()=>{})))throw Error('Invalid recording accepted')
    if((await savedAudio()).length!==1)throw Error('Denied import changed the vault')
    // Copying a file and giving it a bundled name never grants approval.
    const renamed=new File([recording.blob],'Moon · English narration.mp3',{type:recording.blob.type})
    const copy=await importTrack('duplicate-test',renamed,'voice')
    await importTrack('duplicate-test',renamed,'voice')
    const rows=await savedAudio()
    await forgetAudio(recording.id)
    const after=await loadTrack('duplicate-test','voice')
    await discardTrack('duplicate-test','voice')
    const original=await loadTrack('scene-test')
    const undo=await attachMoonAudio('builtin-test')
    const included=await loadTrack('builtin-test')
    await saveMix('builtin-test',{gain:.2,muted:false})
    const removeSecond=await attachMoonAudio('second-film')
    const independent=await loadTrack('second-film')
    const first=await loadTrack('builtin-test')
    await undo()
    const remained=await loadTrack('second-film','voice')
    await removeSecond()
    return {count:rows.length,refs:rows[0].refs,approved:copy.approved,active:!!after,
      saved:(await savedAudio()).length,original:original.gain,score:builtinId(included.file),
      narration:builtinId(remained.file),gain:first.gain,independent:independent.gain,
      absent:!(await loadTrack('builtin-test','voice'))}
  })
  assert.deepEqual(library,{count:1,refs:2,approved:false,active:true,saved:0,original:.5,
    score:'moon.score.1',narration:'moon.voice.1',gain:.2,independent:1,absent:true})
  const unavailable = await page.evaluate(async () => {
    const { prepareTrack } = await import('/src/features/video/motionAudio.ts')
    const previous = window.AudioEncoder
    try {
      window.AudioEncoder = undefined
      await prepareTrack('scene-test')
      return ''
    } catch (error) {
      return error.message
    } finally {
      window.AudioEncoder = previous
    }
  })
  assert.match(unavailable, /cannot encode audio/)
  async function render(muted) {
    const path = join(directory, muted ? 'muted.mp4' : 'mix.mp4')
    const pending = page.waitForEvent('download', { timeout: 45000 })
    await page.evaluate(async (mute) => {
      const { createProject, blankPage } = await import('/src/features/projects/model.ts')
      const { deliver } = await import('/src/features/export/export.ts')
      const { saveMix } = await import('/src/features/video/motionAudio.ts')
      await saveMix('scene-test', { gain: 0.5, muted: mute })
      const p = createProject()
      p.id = 'scene-test'
      p.format = 'cover'
      p.pages = [
        { ...blankPage(), duration: 1 },
        { ...blankPage(), duration: 1 },
      ]
      await deliver(p, 0, 'mp4', () => {})
    }, muted)
    await (await pending).saveAs(path)
    const streams = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', path], {
        encoding: 'utf8',
      }),
    ).streams
    for (const stream of streams)
      assert.ok(
        Math.abs(Number(stream.duration) - 2) < 0.05,
        JSON.stringify({ codec: stream.codec_name, duration: stream.duration }),
      )
    assert.ok(streams.some((s) => s.codec_type === 'video'))
    assert.equal(
      streams.some((s) => s.codec_type === 'audio'),
      !muted,
    )
    if (!muted) {
      const pcm = execFileSync('ffmpeg', [
        '-v',
        'error',
        '-i',
        path,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '48000',
        '-f',
        's16le',
        '-',
      ])
      assert.ok(pcm.length >= 1.94 * 48000 * 2)
      for (const start of [0, 48000]) {
        let sum = 0
        for (let k = start; k < start + 40000; k++) sum += Math.abs(pcm.readInt16LE(k * 2))
        assert.ok(sum / 40000 > 30)
      }
    }
    console.log(
      'Verified',
      muted ? 'muted' : 'audio',
      streams.map((s) => s.codec_name + ' ' + s.duration + 's').join(', '),
    )
  }
  await render(false)
  await render(true)
  const removed = await page.evaluate(async () => {
    const { discardTrack, loadTrack } = await import('/src/features/video/motionAudio.ts')
    await discardTrack('scene-test')
    return !(await loadTrack('scene-test'))
  })
  assert.ok(removed)
  const account = await page.evaluate(async () => {
    const {
      accountMixState, acknowledgeAccountMix, installAccountMix, readAccountMix, readAccountControls, saveMix,
      loadTrack, discardTrack, rememberAudio, savedAudio, forgetAudio, shoreline,
    } = await import('/src/features/video/motionAudio.ts')
    const { slots } = await import('/src/features/video/audioMix.ts')
    const { localNamespace } = await import('/src/adapters/platform.ts')
    const id = 'account-mix-test', scope = localNamespace()
    const initial = await accountMixState(id)
    // Identical bytes in different lanes must keep independent filenames
    // and settings, while referencing the same private library recording.
    const file = shoreline()
    const tracks = slots.map((slot, i) => ({
      slot, file: new File([file], 'Take ' + i + '.wav', { type: file.type }),
      mix: { gain: i / 12, muted: i % 2 === 0, approved: true, start: i,
        trimStart: i / 2, trimEnd: i / 3, fadeIn: i / 4, fadeOut: i / 5 },
    }))
    const state = () => accountMixState(id)
    const blocked = async action => {
      try { await action() } catch { return true }
      return false
    }
    await installAccountMix(id, tracks, 'one', 0, scope)
    const first = await readAccountMix(id)
    const exact = first.tracks.length === 12 && first.tracks.every(({ slot, file, mix }, i) =>
      slot === tracks[i].slot && file.name === tracks[i].file.name &&
      JSON.stringify(mix) === JSON.stringify(tracks[i].mix))
    await rememberAudio(await loadTrack(id), 'soundtrack')
    const [saved] = await savedAudio()
    const broken = { ...tracks[1], file: new File(['broken'], 'bad.wav') }
    const invalid = await blocked(() => installAccountMix(id, [tracks[0], broken], 'invalid', first.generation, scope))
    const unchanged = (await readAccountMix(id)).tracks.length === 12 && (await state()).version === 'one'
    const wrongWorkspace = await blocked(() => installAccountMix(id, [], 'invalid', first.generation, scope + '-other'))
    await saveMix(id, { gain: .62, muted: false }, 'effects-4')
    const edited = await state()
    const controls = await readAccountControls(id)
    const validControls = controls.tracks.length === 12 && controls.tracks[11].mix.gain === .62 &&
      controls.generation === edited.generation && !('file' in controls.tracks[11])
    const staleInstall = await blocked(() => installAccountMix(id, [], 'invalid', first.generation, scope))
    const staleAck = await blocked(() => acknowledgeAccountMix(id, 'invalid', first.generation, scope))
    await acknowledgeAccountMix(id, 'two', first.generation, scope, 'one')
    const concurrent = await state()
    const wrongVersion = await blocked(() => acknowledgeAccountMix(id, 'invalid', first.generation, scope, 'one'))
    await acknowledgeAccountMix(id, 'three', concurrent.generation, scope)
    const clean = await state()
    await installAccountMix(id, tracks.slice(-1), 'four', clean.generation, scope)
    const [remaining] = await savedAudio()
    await forgetAudio(saved.id)
    const survivor = (await loadTrack(id, 'effects-4')).file.name
    await discardTrack(id, 'effects-4')
    const emptied = await readAccountMix(id)
    return { initial, exact, validControls, refs: saved.refs, invalid, unchanged, wrongWorkspace, edited, staleInstall, staleAck,
      concurrent, wrongVersion, clean, remaining: remaining.refs, survivor, emptied }
  })
  assert.deepEqual(account, {
    initial: { version: '', generation: 0, dirty: false, filesChanged: false },
    exact: true, validControls: true, refs: 12, invalid: true, unchanged: true, wrongWorkspace: true,
    edited: { version: 'one', generation: 2, dirty: true, filesChanged: false },
    staleInstall: true, staleAck: true,
    concurrent: { version: 'two', generation: 2, dirty: true, filesChanged: false },
    wrongVersion: true, clean: { version: 'three', generation: 3, dirty: false, filesChanged: false },
    remaining: 1, survivor: 'Take 11.wav',
    emptied: { version: 'four', generation: 5, dirty: true, filesChanged: true, tracks: [] },
  })
} finally {
  await browser?.close()
  await server.close()
  await rm(directory, { recursive: true, force: true })
}
