export function mediaBlob(url: string) {
  const match = /^data:(image\/(?:jpeg|png));base64,/.exec(url)
  if (!match) throw new Error('The saved media is unavailable.')
  const raw = atob(url.slice(match[0].length))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Blob([bytes], { type: match[1] })
}
