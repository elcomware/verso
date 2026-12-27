import { gunzipSync } from 'fflate'
import { spellerFromRows, type Speller, type Language } from '../../verso-agent/index.ts'

// Cache at most one active language. Publishing, opening a project and
// typing do not require a dictionary fetch. Never submit a user's text.
let cache: { lang: Language; task: Promise<Speller> } | undefined
let timer: ReturnType<typeof setTimeout> | undefined

async function open(lang: Language): Promise<Speller> {
  if (lang !== 'en' && lang !== 'fr') throw Error('Unsupported spelling language')
  const response = await fetch('/spelling/' + lang + '.bin', { credentials: 'omit' })
  if (!response.ok) throw Error('Dictionary unavailable')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const text = new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(bytes))
  const rows = text.split('\n')
  if (rows.length < (lang === 'fr' ? 400000 : 120000)) throw Error('Incomplete dictionary')
  return spellerFromRows(rows, lang)
}

export function releaseSpeller() {
  clearTimeout(timer)
  cache = undefined
}

export function loadSpeller(lang: Language): Promise<Speller> {
  clearTimeout(timer)
  if (!cache || cache.lang !== lang) {
    const task = open(lang)
    cache = { lang, task }
    task.catch(() => { if (cache?.task === task) releaseSpeller() })
  }
  timer = setTimeout(releaseSpeller, 60_000)
  return cache.task
}
