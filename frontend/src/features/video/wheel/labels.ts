import type {Wheel} from './model.ts'

// Resolve only named measurements in the render copy. The source text
// remains editable and portable, with no expression evaluation.
export function wheelLabel(text:string,w:Wheel|undefined,lang:'en'|'fr'){
  if(!w||!text.includes('{{'))return text
  const r=w.radius,c=2*Math.PI*r
  const values={r,d:2*r,C:c,s:c*w.turns,n:w.turns,A:Math.PI*r*r,delta:Math.PI*(2*r+1)}
  return text.replace(/\{\{(r|d|C|s|n|A|delta)\}\}/g,(_,name:keyof typeof values)=>{
    const digits=name==='n'?3:1
    const result=String(Number(values[name].toFixed(digits)))
    return lang==='fr'?result.replace('.',','):result
  })
}
