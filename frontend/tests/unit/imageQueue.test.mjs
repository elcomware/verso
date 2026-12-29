import test from 'node:test'
import assert from 'node:assert/strict'
import { createImageQueue } from '../../src/features/media/imageQueue.ts'

const file = (size) => ({ filename: size + '.webp', blob: new Blob([size]) })
test('queue deduplicates sizes and discards cancelled attempts before an isolated retry', async () => {
  const rendered = []
  let jobs, release
  const q = createImageQueue(
    ['square', 'story', 'portrait', 'square'],
    async (size) => {
      rendered.push(size)
      if (rendered.length === 1) await new Promise((res) => (release = res))
      if (size === 'story' && rendered.filter((s) => s === size).length === 1)
        throw Error('offline source')
      return file(size)
    },
    (results) => (jobs = results),
  )
  const work = q.run()
  q.cancel('portrait')
  q.cancel('square')
  q.retry('square')
  q.retry('square')
  release()
  await work
  assert.deepEqual(rendered, ['square', 'square', 'story'])
  assert.deepEqual(
    jobs.map((j) => j.state),
    ['ready', 'failed', 'cancelled'],
  )
  assert.equal(jobs[1].error, 'offline source')
  await Promise.all([q.retry('story'), q.retry('story'), q.run()])
  assert.deepEqual(rendered, ['square', 'square', 'story', 'story'])
  const files = []
  const save = async (entries) => {
    files.push(...entries.map((e) => e.filename))
    return 'saved'
  }
  await Promise.all([q.save(save), q.save(save, 'story')])
  await q.save(save)
  assert.deepEqual(files, ['square.webp', 'story.webp'])
  assert.deepEqual(
    jobs.map((j) => j.state),
    ['saved', 'saved', 'cancelled'],
  )
  assert.ok(jobs.every((j) => !j.file))
})
test('native cancellations and write failures keep unsaved images without repeating renders', async () => {
  let jobs,
    renders = 0
  const q = createImageQueue(
    ['portrait', 'square'],
    async (size) => {
      renders++
      return file(size)
    },
    (result) => (jobs = result),
  )
  await q.run()
  await q.save(async () => 'cancelled', 'square')
  await assert.rejects(
    q.save(async () => {
      throw Error('out of space')
    }),
    /out of space/,
  )
  assert.ok(jobs.every((j) => j.state === 'ready' && j.file))
  await q.save(async () => 'shared', 'portrait')
  assert.deepEqual(
    jobs.map((j) => j.state),
    ['shared', 'ready'],
  )
  assert.equal(renders, 2)
})
test('closing a batch releases pending work and ignores late results', async () => {
  let release
  const events = []
  const q = createImageQueue(
    ['square', 'portrait'],
    async (size) => {
      await new Promise((res) => (release = res))
      return file(size)
    },
    (results) => events.push(results),
  )
  const work = q.run()
  q.dispose()
  release()
  await work
  assert.equal(events.length, 1)
  await q.save(() => assert.fail('saved after closing'))
})
test('a multi-page cancellation discards the entire size and retries save slides in order', async () => {
  let release
  const rendered = []
  const q = createImageQueue(
    ['square', 'story'],
    async (size, current) => {
      const images = []
      for (let page = 1; page <= 2; page++) {
        if (!current()) break
        rendered.push(size+page)
        if (rendered.length === 1) await new Promise(resolve => (release = resolve))
        images.push(file(size+page))
      }
      return images
    },
    () => {},
  )
  const run = q.run()
  q.cancel('square')
  release()
  await run
  assert.deepEqual(rendered, ['square1','story1','story2'])
  await q.retry('square')
  await q.save(async images => {
    assert.deepEqual(images.map(image => image.filename), [
      'square1.webp', 'square2.webp', 'story1.webp', 'story2.webp',
    ])
    return 'saved'
  })
})
