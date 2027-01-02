// Bounded materialisation, one coherent result per curated slot. A fresh UUID
// is never visual variation. Retain the requested family when improving a
// candidate; unavailable/duplicate variants do not become fabricated cards.
export function distinctIdeaBatch<T>(build:(slot:number,attempt:number)=>T,identity:(idea:T)=>string,
  quality:(idea:T)=>number,family?:(idea:T)=>string) {
  const seen=new Set<string>(),results:{idea:T;score:number}[]=[]
  for(let slot=0;slot<4;slot++) {
    let best:{idea:T;score:number;key:string}|undefined,originalFamily:string|undefined
    for(let attempt=0;attempt<3;attempt++) {
      try {
        const idea=build(slot,attempt),key=identity(idea),score=quality(idea),group=family?.(idea)
        if(originalFamily===undefined)originalFamily=group
        if(group!==originalFamily||!key||seen.has(key)||!Number.isFinite(score))continue
        if(!best||score>best.score)best={idea,score,key}
        if(score===1)break
      } catch {/* A missing asset cannot become a fake card. */}
    }
    if(best){seen.add(best.key);results.push({idea:best.idea,score:best.score})}
  }
  return results
}
