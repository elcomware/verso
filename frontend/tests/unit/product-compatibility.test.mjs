import assert from 'node:assert/strict'
import test from 'node:test'
import { profileKeys } from '../../src/adapters/profileKeys.ts'
import {
  articleFormat, isArticleFormat, brandFormat, isBrandFormat,
  backgroundFormat, backgroundVersion, reminderUID,
} from '../../src/features/projects/fileFormats.ts'

test('Verso upgrades preserve the original device and account boundaries', () => {
  assert.equal(profileKeys.device, 'social-studio.device')
  assert.equal(profileKeys.accountPrefix, profileKeys.namespace + 'account.')
  assert.ok(!profileKeys.device.startsWith(profileKeys.accountPrefix))
  assert.equal(profileKeys.guestDrafts, 'social-studio:guest-drafts:v1')
  assert.equal(profileKeys.soundtracks, 'social-studio-soundtracks')
  assert.equal(profileKeys.clips, 'social-studio-local-clips')
})

test('Verso exporters write current identifiers and importers recognise only supported versions', () => {
  assert.equal(brandFormat, 'verso-brand-v1')
  assert.equal(backgroundFormat, 'verso-backgrounds-v2')
  assert.equal(articleFormat, 'verso.article.v1')
  for (const format of [brandFormat, 'studio-brand-v1']) assert.equal(isBrandFormat(format), true)
  for (const format of [articleFormat, 'social-studio.article.v1']) assert.equal(isArticleFormat(format), true)
  for (const format of [backgroundFormat, 'studio-backgrounds-v2']) assert.equal(backgroundVersion(format), 2)
  assert.equal(backgroundVersion('studio-backgrounds-v1'), 1)
  for (const format of [null, {}, 'verso-brand-v2', 'verso.article.v2', 'studio-backgrounds-v99']) {
    assert.equal(isBrandFormat(format), false)
    assert.equal(isArticleFormat(format), false)
    assert.equal(backgroundVersion(format), 0)
  }
})

test('existing calendar entries keep their UID when the reminder is exported again', () => {
  assert.equal(reminderUID('old'), 'old@social-studio.local')
  assert.equal(reminderUID('v-new'), 'v-new@verso.local')
})
