import assert from 'node:assert/strict'
import test from 'node:test'
import { createSpeller, sortedSpellings, spellerFromRows } from '../../src/verso-agent/spelling.ts'

test('Membership uses supplied spellings, not guessed plurals or conjugations', () => {
  const words = Object.freeze(['school', 'admissions', 'student', 'students', 'Read', 'read', '', '  welcome  '])
  const english = createSpeller(words, 'en')
  for (const value of ['School', 'ADMISSIONS!', '(Students)', '“Read”', 'welcome']) {
    assert.equal(english.has(value), true, value)
    assert.deepEqual(english.suggest(value), [])
  }
  for (const value of ['schools', 'admission', 'reading', 'we read', 'read2', '']) assert.equal(english.has(value), false, value)
  assert.deepEqual(english.prefix('rea'), ['read'])
  assert.equal(words[0], 'school')
})

test('Transposition, omitted, duplicate and wrong letters preserve case and punctuation', () => {
  const english = createSpeller(['school', 'receive', 'application', 'forms', 'contact', 'address', 'admission', 'eBook'], 'en')
  for (const [input, correction] of [
    ['“Sc hool”', undefined], ['“Shcool!”', '“School!”'], ['(RECIEVE)', '(RECEIVE)'],
    ['aplication', 'application'], ['formss.', 'forms.'], ['contuct?', 'contact?'],
    ['Adress', 'Address'], ['admissio', 'admission'], ['eBoko', 'eBook'],
  ]) {
    assert.equal(english.suggest(input)[0], correction, input)
    if (correction) assert.ok(english.has(correction))
  }
})

test('French accent checks normalise Unicode without losing distinctions', () => {
  const french = createSpeller(['école', 'écoles', 'élève', 'sûr', 'sur', 'garçon', 'œuvre', 'cœur', 'être'], 'fr')
  assert.equal(french.has('e\u0301cole'), true)
  assert.equal(french.has('ecole'), false)
  assert.equal(french.has('sur'), true)
  assert.equal(french.has('sûr'), true)
  for (const [input, correction] of [
    ['ECOLE', 'ÉCOLE'], ['Ecle', 'École'], ['« Eleve ! »', '« Élève ! »'],
    ['Garcon', 'Garçon'], ['coeur', 'cœur'], ['OEUVRE', 'ŒUVRE'], ['etre', 'être'],
  ]) assert.equal(french.suggest(input)[0], correction, input)
})

test('Apostrophes are equivalent in lookup and retained in corrections', () => {
  const english = createSpeller(["don't", "can't", 'school', 'check-in'], 'en')
  assert.equal(english.has('DON’T'), true)
  assert.equal(english.has("l'school"), false)
  assert.equal(english.suggest('don’t!').length, 0)
  assert.equal(english.suggest('Ca’nt?')[0], 'Can’t?')
  assert.equal(english.suggest('checkin')[0], 'check-in')
  const french = createSpeller(['école', 'élève', 'il', 'arrive', 'livre', 'aujourd’hui', 'hôpital'], 'fr')
  for (const word of ["l'école", 'L’ÉCOLE', 'd’élève', 'qu’il', 'j’arrive', "aujourd'hui", 'l’hôpital'])
    assert.equal(french.has(word), true, word)
  for (const word of ["q'école", 'l’livre', 'd’élèves']) assert.equal(french.has(word), false, word)
  assert.equal(french.suggest('« L’ecole ! »')[0], '« L’école ! »')
  assert.equal(french.suggest("D'ELEVE")[0], "D'ÉLÈVE")
  assert.equal(french.suggest('l’ecole,')[0], 'l’école,')
  assert.equal(french.suggest('l’éocle')[0], 'l’école')
  assert.equal(createSpeller(['d’où'], 'fr').suggest("d'ou")[0], "d'où")
})

test('Prefix suggestions are bounded, deduplicated and deterministic', () => {
  const words = ['École', 'école', 'écologie', 'écolier', 'écoles', 'écoliers', 'économie']
  const a = createSpeller(words,'fr')
  const b = createSpeller(words.toReversed(),'fr')
  assert.deepEqual(a.prefix('Ecol', 3), ['École', 'Écoles', 'Écolier'])
  assert.deepEqual(a.prefix('éco'), b.prefix('eco'))
  assert.deepEqual(a.prefix('l’eco', 1), ['l’école'])
  assert.deepEqual(a.prefix('eco', -2), [])
  assert.deepEqual(a.prefix('', 12), [])
  assert.deepEqual(a.suggest('ecole'), b.suggest('ecole'))
})

test('Degenerate inputs and large result sets stay bounded', () => {
  const words = Array.from('abcdefghijklmnopqrstuvwxyz', ch => 'stu' + ch + 'y')
  const speller = createSpeller([...words, ...words.map(w => w + 'ing')], 'en')
  const corrections = speller.suggest('stuuyy')
  assert.ok(corrections.length > 0 && corrections.every(w => speller.has(w)))
  assert.equal(speller.prefix('s', 100_000).length, 32)
  assert.deepEqual(speller.suggest('stuzyy'), ['stuzy', 'stuyy'])
  assert.equal(speller.suggest('stuay').length, 0)
  assert.equal(speller.suggest('stu-y').length, 6)
  for (const token of ['', '---', '!!!', 'https://example.com', '12345', 'foo bar', 'x'.repeat(50_000)]) {
    assert.deepEqual(speller.suggest(token), [])
    assert.deepEqual(speller.prefix(token), [])
  }
  assert.equal(createSpeller([], 'fr').has('Bonjour'), false)
})

test('The prebuilt newline index round-trips without a runtime sort or duplicate spellings', () => {
  const words = ['çà','ça','École','e\u0301cole','lune','cœur','sortir','écoles','voir','a','à', 'bad\nentry']
  const rows = sortedSpellings(words)
  assert.equal(rows.length, 10)
  assert.deepEqual(rows, rows.toSorted())
  const loaded = spellerFromRows(Object.freeze(rows.join('\n').split('\n')), 'fr')
  const reference = createSpeller(words, 'fr')
  for (const value of ['çà','a','ecole','L’ÉCOLE','coeur', 'à', 'ca', 'éco', 'lune', 'ça']) {
    assert.equal(loaded.has(value), reference.has(value))
    assert.deepEqual(loaded.suggest(value), reference.suggest(value))
    assert.deepEqual(loaded.prefix(value), reference.prefix(value))
  }
})

test('the agent combines approved words by role without editing evidence or inventing missing forms', async () => {
  const { versoAgent } = await import('../../src/verso-agent/index.ts')
  const brief = { ...versoAgent.start('fr').brief, topic: 'Inscriptions scolaires',
    facts: ['Le dossier a été reçu.'], action: 'Conservez cet original.' }
  const state = JSON.stringify(brief)
  const bank = createSpeller(['vérifier','vérifiez','la','liste','des','pièces','à','fournir'], 'fr')
  const options = versoAgent.sentences(brief, bank)
  assert.deepEqual(options, [{role:'guide', verb:'vérifier', text:'Vérifiez la liste des pièces à fournir.'}])
  assert.deepEqual(versoAgent.sentences(brief, createSpeller(['vérifiez'],'fr')), [])
  assert.deepEqual(versoAgent.sentences(brief, bank, 1), options)
  assert.deepEqual(versoAgent.sentences({...brief, literal:true}, bank), [])
  assert.equal(state, JSON.stringify(brief))
})

test('language-specific action, invitation and question patterns follow the selected purpose', async () => {
  const { versoAgent } = await import('../../src/verso-agent/index.ts')
  const brief = { ...versoAgent.start('en').brief, topic: 'Website design', goal: 'invite' }
  const bank = createSpeller('test check the contact form on a phone how would you could we together'.split(' '),'en')
  const options = versoAgent.sentences(brief, bank)
  assert.deepEqual(options.map(v => v.role), ['invite','guide','explain'])
  assert.equal(options[0].text, 'Could we test the contact form on a phone together?')
  assert.notEqual(versoAgent.sentences(brief, bank, 1)[0].verb, options[0].verb)
})
