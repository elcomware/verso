// Strictly bounded TeX subset. Only the fixed MathML vocabulary below is emitted.
// Unsupported macros remain readable text. There are no URLs, commands or plugins.
export function displayMath(input: string) {
  const chars = Array.from(input)
  let cursor = 0
  const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const read = (command: string) => {
    if (chars.slice(cursor, cursor + command.length).join('') !== command) return false
    cursor += command.length
    return true
  }
  function atom(depth: number): string {
    if (depth > 8 || cursor >= chars.length) throw Error()
    if (chars[cursor] === '{') {
      cursor++
      const result = group(depth + 1)
      if (chars[cursor++] !== '}') throw Error()
      return result
    }
    if (read('\\frac')) return '<mfrac>' + atom(depth + 1) + atom(depth + 1) + '</mfrac>'
    if (read('\\sqrt')) return '<msqrt>' + atom(depth + 1) + '</msqrt>'
    const value = chars[cursor++]
    if (/\d/.test(value)) {
      const start = cursor - 1
      while (cursor < chars.length && /\d/.test(chars[cursor])) cursor++
      return '<mn>' + chars.slice(start,cursor).join('') + '</mn>'
    }
    const tag = /\p{L}/u.test(value) ? 'mi' : /\s/.test(value) ? 'mtext' : 'mo'
    return '<' + tag + '>' + escape(value) + '</' + tag + '>'
  }
  function group(depth: number): string {
    const parts: string[] = []
    while (cursor < chars.length && chars[cursor] !== '}') {
      const base = atom(depth)
      let sub = '', sup = ''
      for (let j=0; j<2; j++) {
        if (!sup && read('^')) sup = atom(depth+1)
        else if (!sub && read('_')) sub = atom(depth+1)
        else break
      }
      const tag = sub && sup ? 'msubsup' : sub ? 'msub' : sup ? 'msup' : ''
      parts.push(tag ? '<' + tag + '>' + base + sub + sup + '</' + tag + '>' : base)
    }
    return '<mrow>' + parts.join('') + '</mrow>'
  }
  try {
    const result = group(0)
    if (cursor === chars.length) return '<math display="block">' + result + '</math>'
  } catch { /* Incomplete formula while typing. */ }
  return '<math display="block"><mtext>' + escape(input) + '</mtext></math>'
}
