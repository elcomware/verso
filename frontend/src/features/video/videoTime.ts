// Round before splitting minutes so 59.999 seconds reads 01:00.00.
export function videoTime(seconds: number) {
  const ticks = Math.round(seconds * 100)
  const minutes = Math.floor(ticks / 6000)
  return String(minutes).padStart(2, '0') + ':' + ((ticks % 6000) / 100).toFixed(2).padStart(5, '0')
}
