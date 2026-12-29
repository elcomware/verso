import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calendarReminder,
  originalTime,
  resolveTime,
  articleFile,
  readArticleFile,
  newArticle,
} from '../../src/features/articles/articlePlan.ts'

test('article times resolve the selected occurrence, invalid clock gaps never move silently', () => {
  const zone = 'America/New_York'
  assert.equal(resolveTime('2038-03-14T02:30', zone, '').error, 'gap')
  const wall = '2038-11-07T01:30'
  assert.equal(resolveTime(wall, zone, '').error, 'fold')
  for (const fold of ['earlier', 'later']) {
    const at = resolveTime(wall, zone, fold).rows[0].at
    assert.deepEqual(originalTime({ zone, scheduledAt: at.toISOString() }), { wall, fold })
  }
})
test('calendar export uses UTC and escaped, folded text without including body copy', () => {
  const a = {
    ...newArticle('Africa/Lome'),
    title: 'réunion, visite; ' + 'É'.repeat(80) + '\r\nDESCRIPTION:test',
    scheduledAt: '2038-09-14T10:30:00Z',
  }
  assert.throws(() => calendarReminder(a, false, 0))
  a.status = 'queued'
  const lines = calendarReminder(a, false, 0).split('\r\n')
  assert.ok(lines.every((l) => Buffer.byteLength(l) <= 75))
  const data = lines.join('\r\n').replaceAll('\r\n ', '')
  assert.ok(data.includes('SUMMARY:Publish · réunion\\, visite\\; '))
  assert.ok(data.includes('\\nDESCRIPTION:test'))
  assert.ok(data.includes('DTEND:20380914T104500Z'))
  assert.equal(lines.filter((l) => l === 'BEGIN:VEVENT').length, 1)
  assert.throws(() => calendarReminder(a, true, Date.parse(a.scheduledAt)))
})
test('portable articles carry only editable content. Even with extra fields they reopen as fresh drafts', () => {
  const a = {
    ...newArticle('Africa/Lome'),
    title: 'Spring',
    site: 'https://example.org',
    revision: 5,
    status: 'confirmed',
    by: 'Editor',
    receipt: 'https://example.org/spring',
  }
  a.blocks[0].text = 'Write in **bold**'
  const file = JSON.parse(articleFile(a))
  assert.ok(!file.by && !file.receipt && !file.status && !file.revision && !file.id)
  const next = readArticleFile(
    JSON.stringify({ ...file, id: a.id, status: 'queued', by: 'Editor', revision: 7 }),
  )
  assert.equal(next.status, 'draft')
  assert.equal(next.revision, 0)
  assert.notEqual(next.id, a.id)
  assert.notEqual(next.blocks[0].id, a.blocks[0].id)
  assert.equal(next.by, undefined)
  assert.throws(() =>
    readArticleFile(
      JSON.stringify({
        ...file,
        blocks: [{ kind: 'image', text: '', url: 'http://example.org', alt: 'Photo' }],
      }),
    ),
  )
  assert.throws(() => readArticleFile(JSON.stringify({ ...file, zone: 'unknown' })))
  assert.throws(() => readArticleFile(JSON.stringify({ ...file, site: 'https://person@example.org/' })))
})
test('portable articles reject incomplete site addresses and impossible calendar dates', () => {
  const a = newArticle('Africa/Lome')
  a.blocks[0].text = 'Editable draft'
  for (const site of ['example.org', 'https://example.org?a=1', 'https://example.org/#test'])
    assert.throws(() => articleFile({ ...a, site }))
  assert.equal(readArticleFile(articleFile(a)).site, '')
  const file = JSON.parse(articleFile(a))
  for (const scheduledAt of ['2027-02-30T10:00:00Z', '2028-02-28T24:00:00Z'])
    assert.throws(() => readArticleFile(JSON.stringify({ ...file, scheduledAt })))
  const scheduledAt = '2028-02-29T10:00:00.123Z'
  assert.equal(readArticleFile(JSON.stringify({ ...file, scheduledAt })).scheduledAt, scheduledAt)
})

test('Verso imports earlier books and articles as independent editable drafts', () => {
  for (const kind of ['article', 'book']) {
    const source = newArticle('Africa/Lome', 'fr', kind)
    source.title = 'Lecture'
    source.blocks[0].text = 'Un départ'
    if (kind === "book") source.blocks[1].text = "Premier paragraphe."
    const file = JSON.parse(articleFile(source))
    assert.equal(file.format, 'verso.article.v1')
    for (const format of [file.format, 'social-studio.article.v1']) {
      const opened = readArticleFile(JSON.stringify({ ...file, format }))
      assert.equal(opened.kind, kind)
      assert.equal(opened.title, source.title)
      assert.equal(opened.blocks[0].text, source.blocks[0].text)
      assert.notEqual(opened.id, source.id)
      assert.equal(opened.status, 'draft')
      assert.match(opened.id, /^v-/)
    }
    assert.throws(() => readArticleFile(JSON.stringify({ ...file, format: 'verso.article.v99' })))
  }
})
