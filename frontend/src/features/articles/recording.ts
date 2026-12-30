// Keep the bounds and chunk checks aligned with domain/articles/recording.go.
export function validRecording(kind: string, src: unknown): src is string {
  const wav = kind === 'audio'
  if ((!wav && kind !== 'video') || typeof src !== 'string' || src.length > 3 << 20) return false
  const comma = src.indexOf(',')
  if (comma < 0 || !src.startsWith('data:') || !src.slice(0,comma).endsWith(';base64')) return false
  if (src.slice(5,comma-7) !== (wav ? 'audio/wav' : 'video/mp4')) return false
  const data = src.slice(comma + 1)
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4) return false
  const bytes = atob(data)
  if (bytes.length < 44 || btoa(bytes) !== data) return false
  const word = (i:number) => bytes.slice(i,i+4)
  const size = (i:number) => {
    let n = 0
    for (let j=0;j<4;j++) n = n*256 + bytes.charCodeAt(i+(wav ? 3-j : j))
    return n
  }
  if (wav ? word(0)!=='RIFF' || size(4)!==bytes.length-8 || word(8)!=='WAVE' : word(4)!=='ftyp') return false
  let header=false, payload=false
  for (let i=wav?12:0,count=0;i<bytes.length;count++) {
    if (i+8>bytes.length || count>=1024) return false
    const n = size(i+(wav?4:0))
    const length = wav ? 8+n+n%2 : n
    if (length<8 || i+length>bytes.length) return false
    const type = word(i+(wav?0:4))
    header ||= wav ? type==='fmt ' && n>=16 : type==='moov' && n>8
    payload ||= wav ? type==='data' && n>0 : type==='mdat' && n>8
    i += length
  }
  return header && payload
}
