import assert from 'node:assert/strict'
import test from 'node:test'
import {
  articleIssue, articleSpans, articleURL, htmlBody, makeBlock, markdownBody, moveBlock, textBody,
} from '../../src/features/articles/articleText.ts'

const paragraph = (text) => ({ ...makeBlock('paragraph'), text })
const image = {
  ...makeBlock('image'),
  url: 'https://example.org/photo.jpg?size=full&region=TG',
  alt: 'A woman reads the "Design & art" issue.',
  caption: 'Lomé, Togo',
}

test('An ordered article emits predictable markup and never inserts author-supplied HTML', () => {
  const body = [
    { ...makeBlock('h2'), text: '  Meet the team  ' },
    paragraph('**First** *steps*\n[Join us](https://example.org/?x=1&y=2)'),
    { ...makeBlock('h3'), text: 'Atelier' },
    { ...makeBlock('list'), text: ' Bring paper\n\n   Bring a pen' },
    { ...makeBlock('quote'), text: 'See <b>you</b> soon!' },
    image,
    { ...makeBlock('button'), url: 'https://example.org/rsvp', text: 'Book a seat' },
  ]
  assert.equal(articleIssue(body, false), '')
  assert.equal(htmlBody(body), [
    '<h2>Meet the team</h2>',
    '<p><strong>First</strong> <em>steps</em><br><a href="https://example.org/?x=1&amp;y=2">Join us</a></p>',
    '<h3>Atelier</h3>',
    '<ul><li>Bring paper</li><li>Bring a pen</li></ul>',
    '<blockquote><p>See &lt;b&gt;you&lt;/b&gt; soon!</p></blockquote>',
    '<figure><img src="https://example.org/photo.jpg?size=full&amp;region=TG" alt="A woman reads the &#34;Design &amp; art&#34; issue."><figcaption>Lomé, Togo</figcaption></figure>',
    '<p><a href="https://example.org/rsvp">Book a seat</a></p>',
  ].join('\n'))
  const md = markdownBody(body)
  assert.match(md, /^## Meet the team\n\n\*\*First\*\* \*steps\*  \n\[Join us\]\(/)
  assert.match(md, /### Atelier\n\n- Bring paper\n- Bring a pen\n\n> See &lt;b&gt;/)
  assert.ok(md.includes('![A woman reads the "Design &amp; art" issue.](https://example.org/photo.jpg?size=full&amp;region=TG)'))
  assert.ok(md.endsWith('[Book a seat](https://example.org/rsvp)'))
  const plain = textBody(body)
  assert.ok(plain.startsWith('Meet the team\n\nFirst steps\nJoin us (https://example.org/?x=1&y=2)'))
  assert.ok(plain.includes('• Bring paper\n• Bring a pen'))
  assert.ok(plain.includes(image.alt + '\n' + image.url + '\n' + image.caption))
  assert.ok(plain.endsWith('Book a seat (https://example.org/rsvp)'))
})

test('Public addresses, inline links, image markup and button links share one validation rule', () => {
  assert.ok(articleURL('https://studio.example.com/path?x=4&y=2'))
  assert.ok(articleURL('https://actualité.example.org/événement'))
  for (const url of [
    '', 'abc', 'http://example.org', 'data:text/plain,hello', 'https://name@example.org',
    'https://example.org:0', 'https://example.org:', 'https://example.2u', 'https://example.org/%zz',
    'https://localhost/path', 'https://foo.local/', 'https://127.0.0.1', 'https://[::1]',
    'https://example.org/image"test', 'https://example.org/<tag>',
    'https://example.org/' + 'é'.repeat(1020),
  ]) {
    assert.equal(articleURL(url), false)
    const photo = { ...image, url }
    assert.ok(articleIssue([photo], true))
    assert.equal(htmlBody([photo]), '')
    assert.equal(htmlBody([{ ...makeBlock('button'), url, text: 'Open' }]), '<p>Open</p>')
    assert.doesNotMatch(htmlBody([paragraph('[Open](' + url + ')')]), /href=/)
  }
  const raw = '<aside> & [unfinished](without-scheme) *still typing'
  assert.equal(htmlBody([paragraph(raw)]), '<p>&lt;aside&gt; &amp; [unfinished](without-scheme) *still typing</p>')
  assert.equal(markdownBody([paragraph(raw)]), '&lt;aside&gt; &amp; \\[unfinished\\](without-scheme) \\*still typing')
  assert.equal(textBody([paragraph(raw)]), raw)
  assert.deepEqual(articleSpans('**hello** [a](https://example.org/)'), [
    { kind: 'bold', text: 'hello' }, { kind: 'plain', text: ' ' },
    { kind: 'link', text: 'a', url: 'https://example.org/' },
  ])
})

test('Drafts may be incomplete. Submission reports the exact missing block and enforces limits.', () => {
  assert.match(articleIssue([], false), /Add a block/)
  assert.match(articleIssue([paragraph('Welcome'), paragraph(' ')], false), /^Block 2/)
  assert.match(articleIssue([{ ...image, alt: '' }], true), /Bloc 1.*Décrivez/)
  assert.ok(articleIssue([image, image], false))
  assert.equal(articleIssue([paragraph('🍏'.repeat(16000))], true), '')
  assert.ok(articleIssue([paragraph('🍏'.repeat(16001))], false))
  assert.ok(articleIssue([{ ...image, alt: 'x'.repeat(1001) }], true))
  const body = Array.from({ length: 200 }, () => paragraph('Text'))
  assert.equal(articleIssue(body, true), '')
  assert.ok(articleIssue([...body, paragraph('One more')], true))
})

test('Moving blocks preserves their identity and leaves the original draft unchanged', () => {
  const before = [paragraph('one'), image, paragraph('two')]
  const moved = moveBlock(before, 2, 0)
  assert.deepEqual(moved.map((block) => block.text), ['two', 'one', ''])
  assert.deepEqual(before.map((block) => block.text), ['one', '', 'two'])
  assert.strictEqual(moved[2], image)
  assert.strictEqual(moveBlock(before, 0, -1), before)
  assert.strictEqual(moveBlock(before, 3, 1), before)
})
