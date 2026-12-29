// Only the build process expands affixes. UI and Agent read the same sorted
// language index. No editor text or user dictionaries enter a build.
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { HunspellReader } from 'hunspell-reader'
import { zipSync } from 'fflate'
import { sortedSpellings } from '../src/verso-agent/spelling.ts'

const packages = ['dictionary-en-gb', 'dictionary-en', 'dictionary-fr']
// Fixed public vocabulary for the editor. No account, team or client names.
const editorWords = ['Verso', 'LinkedIn', 'TikTok', 'Pinterest', 'Snapchat', 'Bluesky',
  'WhatsApp', 'YouTube', 'Instagram', 'Facebook', 'Mastodon', 'Threads', 'CMS', 'SEO']
const extra = {
  en: [...editorWords, 'carousel', 'infographic', 'infographics', 'ebook', 'ebooks', 'repost', 'reposts'],
  fr: [...editorWords, 'carrousel', 'infographie', 'infographies', 'email', 'emails'],
}
const terms = readFileSync(new URL('../src/features/spelling/MPL-2.0.txt', import.meta.url))
const root = name => dirname(fileURLToPath(import.meta.resolve(name)))
const notice = `Verso · Offline dictionaries / Dictionnaires hors ligne

English combines SCOWL British and American spelling. French uses the
Grammalecte 7.5 dictionary by Olivier R. and contributors under MPL 2.0.
The French spelling index, including its expanded word forms, is under MPL 2.0.
The unmodified affix files, word lists, notices and index source are included
in /spelling/sources.zip (Spelling → Sources). The licences below apply
to the respective dictionaries.

Le français repose sur le dictionnaire Grammalecte 7.5 sous licence MPL 2.0.
Les formes fléchies et l’index français restent sous cette licence.
Les sources sont disponibles hors ligne dans Orthographe → Sources.

Build recipe
Expand standalone forms with hunspell-reader, normalise to NFC and lowercase,
convert curly apostrophes to straight ones and sort by accent-folded keys.
The French index resolves productive elisions on demand instead of listing
every prefix. British and US tables are combined and deduplicated.
Additional public terms are listed in editor-words.json.
`

export async function buildDictionaries() {
  const sources = {}
  const output = {}
  const notices = [notice]
  const words = new Set()
  for (const name of packages) {
    const dir = root(name)
    const meta = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    for (const file of ['index.aff', 'index.dic', 'license', 'package.json']) {
      sources[name + '/' + file] = readFileSync(join(dir, file))
    }
    notices.push(name + ' ' + meta.version + ' (' + meta.license + ')\n' +
      'https://registry.npmjs.org/' + name + '/-/' + name + '-' + meta.version + '.tgz\n\n' +
      sources[name + '/license'].toString('utf8'))
    const reader = await HunspellReader.createFromFiles(join(dir, 'index.aff'), join(dir, 'index.dic'))
    const fr = name === 'dictionary-fr'
    for (const form of reader) {
      const word = form.normalize('NFC').toLowerCase().replaceAll('’', "'")
      if (fr && /^(?:[djlmnst]|qu)'/.test(word)) continue
      words.add(word)
    }
    if (name === 'dictionary-en-gb') continue
    const lang = fr ? 'fr' : 'en'
    const rows = sortedSpellings([...words, ...extra[lang]])
    words.clear()
    if (rows.length < (fr ? 400000 : 120000)) throw Error('Incomplete spelling index ' + lang)
    // The decompressed output is the editable data, not executable code.
    const bytes = Buffer.from(rows.join('\n'))
    output['spelling/' + lang + '.bin'] = gzipSync(bytes, { level: 9 })
    if (fr) sources['french-expanded.txt'] = Buffer.from(rows.map(row => row.slice(row.indexOf('\0') + 1)).join('\n'))
    console.log('Verso dictionary', lang, rows.length, 'forms,', output['spelling/' + lang + '.bin'].length, 'bytes')
  }
  const text = Buffer.from([...notices, terms.toString('utf8')].join('\n\n'))
  sources['editor-words.json'] = Buffer.from(JSON.stringify(extra, null, 2))
  sources['notices.txt'] = text
  output['spelling/notices.txt'] = text
  output['spelling/sources.zip'] = zipSync(sources, { level: 6, mtime: new Date(2020, 0, 1) })
  return output
}

export function dictionaryAssets() {
  let work
  const load = () => work ??= buildDictionaries()
  return {
    name: 'verso-offline-dictionaries',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!/^\/spelling\/(?:en\.bin|fr\.bin|notices\.txt|sources\.zip)$/.test(req.url)) return next()
        try {
          const assets = await load()
          res.setHeader('Content-Type', req.url.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream')
          res.end(assets[req.url.slice(1)])
        } catch (err) { next(err) }
      })
    },
    async generateBundle() {
      for (const [fileName, source] of Object.entries(await load())) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}
