// Editor operations emit only the exact markers accepted by the existing
// native narration parser. Punctuation directs the model's own prosody;
// no unsupported synthetic pitch or emotion capability is implied.
export type Direction='pause'|'slow'|'normal'|'question'|'exclaim'|'statement'

export function pauseText(seconds:number){
  if(!Number.isFinite(seconds)||seconds<=0||seconds>120)return
  return '[pause '+Number(seconds.toFixed(3))+'s]'
}
export function directSpeech(text:string,start:number,end:number,action:Direction,seconds=1){
  const a=Math.max(0,Math.min(text.length,Math.trunc(start)))
  const b=Math.max(a,Math.min(text.length,Math.trunc(end)))
  let before=text.slice(0,a),after=text.slice(b),chosen=text.slice(a,b)
  let value:string
  if(action==='question'||action==='exclaim'||action==='statement'){
    const punctuation=action==='question'?'?':action==='exclaim'?'!':'.'
    if(!chosen.trim())return
    value=chosen.replace(/[.!?]+(?=\s*$)/,'').trimEnd()+punctuation
    const result=before+value+after
    return result.length<=1500?{text:result,caret:before.length+value.length}:undefined
  }
  if(action==='pause'||action==='normal'){
    const marker=action==='pause'?pauseText(seconds):'[speed normal]'
    if(!marker)return
    before=text.slice(0,b);chosen=''
    value=marker
  } else {
    if(chosen.trim()){const punctuation=after.match(/^[.,!?;:]+/)?.[0]??'';chosen+=punctuation;after=after.slice(punctuation.length)}
    chosen=chosen.trim()
    value=chosen?'[speed 80%] '+chosen+' [speed normal]':'[speed 80%]'
  }
  before=before.replace(/[ \t]+$/,'')
  after=after.replace(/^[ \t]+/,'')
  const leading=before&&!/\s$/.test(before)?' ':''
  const trailing=!after||!/^\s/.test(after)?' ':''
  const marked=before+leading+value+trailing
  const result=marked+after
  return result.length<=1500?{text:result,caret:marked.length}:undefined
}

export type ExpressionCue='sarcastic'|'chuckle'|'laugh'|'whispering'|'narration'
export function directExpression(text:string,start:number,cue:ExpressionCue) {
  const a=Math.max(0,Math.min(text.length,Math.trunc(start)))
  const before=text.slice(0,a).replace(/[ \t]+$/,'')
  const after=text.slice(a).replace(/^[ \t]+/,'')
  const leading=before&&!/\s$/.test(before)?' ':''
  const trailing=!after||!/^\s/.test(after)?' ':''
  const placed=before+leading+'['+cue+']'+trailing
  const result=placed+after
  return result.length<=1500?{text:result,caret:placed.length}:undefined
}
