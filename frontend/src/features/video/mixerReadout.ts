// These readouts describe the existing 0–1 gain and -1–1 balance. Gain dB
// is a relative multiplier, not measured dBFS, a boost or a mastering effect.
export function gainReadout(gain:number,fr:boolean) {
  const format=new Intl.NumberFormat(fr?'fr-FR':'en-GB',{maximumFractionDigits:1})
  const db=gain>0?format.format(Math.round(200*Math.log10(gain))/10).replace('-', '−'):'−∞'
  return Math.round(gain*100)+'% ('+db+' dB)'
}
export function panReadout(value:number,fr:boolean) {
  const amount=Math.abs(Math.round(value*100))
  if(!amount)return {short:'C',spoken:fr?'Centre':'Center'}
  const name=value<0?(fr?'Gauche':'Left'):(fr?'Droite':'Right')
  const short=value<0?(fr?'G':'L'):(fr?'D':'R')
  return {short:short+' '+amount,spoken:name+' '+amount+'%'}
}
