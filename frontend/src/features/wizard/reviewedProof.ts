import type { DraftSetCandidate, DraftSetIssue, DraftSetOutput } from './draftSet.ts'
import { proofContrast } from '../composition/quality'
import { fontAvailable } from '../typography/localFonts'

// A local raster proof for the newly composed native poster/carousel/infographic.
// Never mark a failed contrast check ready. Preserve the same reviewed
// source, remaining independent outputs and candidate identity.
export async function verifyReviewedVisuals(candidate:DraftSetCandidate,cancelled:()=>boolean):Promise<DraftSetCandidate|undefined>{
  const issues:DraftSetIssue[]=[...candidate.issues],outputs:DraftSetOutput[]=[]
  const surface=document.createElement('canvas')
  try{
    for(const output of candidate.outputs){
      if(cancelled())return
      if('project' in output&&(output.kind==='post'||output.kind==='carousel'||output.kind==='infographic')){
        let good=false
        try{good=output.project.pages.every(p=>p.layers?.every(l=>!l.face||fontAvailable(l.face)))&&
          await proofContrast(output.project,surface,cancelled,[candidate.source.language])}
        catch{/* The same source can be reviewed/retried. Do not publish an unproved visual. */}
        if(cancelled())return
        if(!good){
          issues.push({kind:output.kind,reason:'layout',message:candidate.source.language==='fr'?
            'Le contraste du rendu n’est pas suffisant. Vérifiez le kit ou le texte et réessayez.':
            'Rendered contrast could not be verified. Check the kit or the text and try again.'})
          continue
        }
      }
      outputs.push(output)
    }
    return {...candidate,outputs,issues,batchReady:candidate.batchReady&&issues.length===0}
  }finally{surface.width=0;surface.height=0}
}
