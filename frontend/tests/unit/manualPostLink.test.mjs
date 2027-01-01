import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { manualPostLink, invalidManualPostLink, supportsManualPostLink } from '../../src/features/planner/manualPostLink.ts'
test('human links use direct network-specific HTTPS paths, not provider receipts',()=>{
  const ok=[
    ['instagram','https://www.instagram.com/p/VersoReview03_test/'],
    ['instagram','https://instagram.com/reel/A-b_09'],
    ['linkedin','https://www.linkedin.com/feed/update/urn:li:share:242/'],
    ['facebook','https://www.facebook.com/420/posts/315'],
  ]
  for(const [channel,link] of ok){
    assert.equal(manualPostLink(channel,' '+link+' '),link)
    assert.equal(invalidManualPostLink(channel,link),false)
  }
  for(const [channel,link] of [
    ['instagram','http://www.instagram.com/p/Test/'],
    ['instagram','https://www.instagram.com.evil.test/p/Test/'],
    ['instagram','https://www.instagram.com@evil.test/p/Test/'],
    ['instagram','https://evil.test@www.instagram.com/p/Test/'],
    ['instagram','https://www.instagram.com:443/p/Test/'],
    ['instagram','https://www.instagram.com/p/Test/?token=private'],
    ['instagram','https://www.instagram.com/p/%2E%2E/'],
    ['instagram','https://www.instagram.com/p/Test/#fragment'],
    ['instagram','https://www.instagram.com/p/Test/extra'],
    ['facebook','https://www.instagram.com/p/Test/'],
    ['mastodon','https://mastodon.example/@a/123'],
    ['__proto__','https://www.instagram.com/p/Test/'],
    ['instagram','javascript:alert(1)'],
  ]) {
    assert.equal(manualPostLink(channel,link),'')
    assert.equal(invalidManualPostLink(channel,link),true)
  }
  assert.equal(supportsManualPostLink('mastodon'),false)
  assert.equal(invalidManualPostLink('instagram',' '),false)
})
