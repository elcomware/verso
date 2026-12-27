// One immutable, sorted row per spelling. Unaccented words reuse the input
// string. For accents, put the search key before a NUL and the spelling after
// it. This keeps prefix search and accent variants adjacent without a trie,
// a deletion index or a scan of every word for each correction.
export interface Speller {
  has(word: string): boolean
  suggest(word: string): string[]
  prefix(start: string, limit?: number): string[]
}

const term = /^[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*$/u
const apostrophes = /[’‘ʼ]/g
const normalize = (s: string) => s.normalize('NFC').toLowerCase().replace(apostrophes, "'")
const fold = (s: string) => /^[a-z'-]+$/.test(s) ? s :
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae')
const spelling = (row: string) => row.slice(row.indexOf('\0') + 1)
const key = (word: string, flat: string) => flat === word ? word : flat + '\0' + word
const maxLetters = 64

export function sortedSpellings(words: string[]): string[] {
  const rows: string[] = []
  for (const input of words) {
    if (!input || input.length > 2 * maxLetters) continue
    const word = normalize(input.trim())
    if (word.length <= maxLetters && term.test(word)) rows.push(key(word, fold(word)))
  }
  rows.sort()
  let size = 0
  for (const row of rows) if (!size || row !== rows[size-1]) rows[size++] = row
  rows.length = size
  return rows
}

function first(rows: readonly string[], needle: string) {
  let lo = 0, hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (rows[mid] < needle) lo = mid + 1
    else hi = mid
  }
  return lo
}

function parse(input: string, fr: boolean) {
  if (!input || input.length > 2 * maxLetters) return
  const parts = /^([^\p{L}\p{N}]*)(\p{L}.*?)([^\p{L}\p{M}\p{N}]*)$/u.exec(input)
  if (!parts) return
  const [, before, raw, after] = parts
  const source = raw.normalize('NFC')
  const whole = normalize(source)
  if (whole.length > maxLetters || !term.test(whole)) return
  // Only split productive French elisions. Full lexical entries like
  // aujourd’hui and listed English contractions are always checked intact.
  const elision = fr && /^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu|quoiqu|quelqu|presqu)'/.exec(whole)
  const split = elision ? elision[0].length : 0
  const stem = source.slice(split)
  const word = whole.slice(split)
  const flat = fold(word)
  const allowed = (candidate: string) => !split || /^[aehiouy]/.test(fold(candidate))
  const apostrophe = source.match(apostrophes)?.[0] || "'"
  const render = (match: string) => {
    let out = match
    if (stem === stem.toUpperCase()) out = match.toUpperCase()
    else if (stem.length === match.length && /\p{Lu}/u.test(stem.slice(1))) {
      out = Array.from(match, (c, i) => /\p{Lu}/u.test(stem[i]) ? c.toUpperCase() : c).join('')
    } else if (stem[0] !== stem[0].toLowerCase()) out = match[0].toUpperCase() + match.slice(1)
    return before + source.slice(0, split) + out.replaceAll("'", apostrophe) + after
  }
  return { whole, word, flat, allowed, render }
}

// Generate a bounded one-edit neighbourhood over the folded English/French
// alphabet. Visit likely slips first. A transposition counts as a single edit.
function* edits(word: string) {
  for (let i = 1; i < word.length; i++) {
    if (word[i] === word[i-1]) yield word.slice(0,i) + word.slice(i+1)
    else yield word.slice(0,i-1) + word[i] + word[i-1] + word.slice(i+1)
  }
  for (let i = 0; i < word.length; i++) {
    yield word.slice(0,i) + word.slice(i+1)
    yield word.slice(0,i) + word.slice(i,i+1) + word.slice(i)
  }
  for (const letter of "'-abcdefghijklmnopqrstuvwxyz") {
    for (let i = word.length; i >= 0; i--) {
      const head = word.slice(0,i) + letter
      yield head + word.slice(i)
      if (i < word.length && word[i] !== letter) yield head + word.slice(i+1)
    }
  }
}

export function createSpeller(words: string[], lang: 'en' | 'fr'): Speller {
  return spellerFromRows(sortedSpellings(words), lang)
}

// For bundled dictionaries built with sortedSpellings. The host owns the
// sorted rows and may share them across instances without another copy.
export function spellerFromRows(rows: readonly string[], lang: 'en' | 'fr'): Speller {
  const fr = lang === 'fr'
  const exact = (word: string) => {
    const entry = key(word, fold(word))
    return rows[first(rows, entry)] === entry
  }
  const known = (token: ReturnType<typeof parse>) => !!token && (exact(token.whole) ||
    (token.word !== token.whole && token.allowed(token.word) && exact(token.word)))
  return {
    has(input) {
      return known(parse(input, fr))
    },
    suggest(input) {
      const token = parse(input, fr)
      if (!token || known(token)) return []
      const choices = new Set<string>()
      const collect = (flat: string, form = token) => {
        if (!form.allowed(flat)) return
        let i = first(rows, flat)
        if (i === rows.length || !rows[i].startsWith(flat)) return
        const accented = flat + '\0'
        while (choices.size < 6 && i < rows.length && (rows[i] === flat || rows[i].startsWith(accented))) {
          choices.add(form.render(spelling(rows[i++])))
        }
      }
      if (token.whole !== token.word) {
        const full = parse(input, false)
        if (full) collect(full.flat, full)
      }
      collect(token.flat)
      // Do not offer a random list of single letters or enumerate edits of
      // long pasted identifiers. Exact and accent checks still work for them.
      if (token.flat.length >= 2 && token.flat.length <= 40) {
        for (const edit of edits(token.flat)) {
          if (choices.size === 6) break
          collect(edit)
        }
      }
      return [...choices]
    },
    prefix(start, limit = 8) {
      const token = parse(start, fr)
      if (!token || !Number.isFinite(limit)) return []
      const result: string[] = []
      const max = Math.min(32, Math.trunc(limit))
      if (!token.allowed(token.flat)) return []
      for (let i = first(rows,token.flat); result.length < max && i < rows.length && rows[i].startsWith(token.flat); i++) {
        result.push(token.render(spelling(rows[i])))
      }
      return result
    },
  }
}
