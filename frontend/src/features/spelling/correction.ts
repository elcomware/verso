// DOM ranges and both editors use UTF-16 offsets. Keep this context strictly
// synchronous: the native input event is the single source of an edit.
type Replacement = { before: string; after: string; from: number; to: number }
let active: Replacement | undefined

export function withCorrection<T>(edit: Replacement, apply: () => T) {
  const previous = active
  try {
    active = edit
    return apply()
  } finally {
    active = previous
  }
}

export function correctionMarks<T>(before: string, after: string, marks: T[]): T[] | undefined {
  if (!active || before !== active.before || after !== active.after) return
  const { from, to } = active
  const end = to + after.length - before.length
  // Keep equal prefixes and suffixes (including partial emphasis). Insertions
  // at the start of a word inherit the first letter, not the preceding space.
  let a = from, b = to, c = end
  while (a < b && a < c && before[a] === after[a]) a++
  while (b > a && c > a && before[b - 1] === after[c - 1]) { b--; c-- }
  const result = marks.slice(0, a)
  for (let i = a; i < c; i++) {
    const j = b > a ? a + Math.floor((i - a) * (b - a) / (c - a)) : Math.max(from, a - 1)
    result.push(marks[j])
  }
  return result.concat(marks.slice(b))
}
