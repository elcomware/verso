export function remembered(key: string): string[] {
  try {
    const words = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(words) ? words.filter(w => typeof w === 'string' && w.length <= 48).slice(0, 500) : []
  } catch { return [] }
}
