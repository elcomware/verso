import { useEffect, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import type { Installed } from '../../ports/creative'
import { usedImages } from '../projects/dependencies'
import type { Project, Summary } from '../projects/model'
import { request } from '../projects/project'

type Result = { projects:string[]; images:number; incomplete:boolean }

// Only report links backed by original digests that are still on the canvas.
// A copied palette, for example, has no persistent link to its source pack.
export function PackUsage({pack,workspace}: {pack:Installed;workspace:string}) {
  const {fr,can} = usePolicy()
  const [result, set] = useState<Result>()
  const allowed = can('projects.read')
  const t = (en:string,french:string) => fr ? french : en
  useEffect(() => {
    set(undefined)
    const controller = new AbortController()
    const {signal} = controller
    const scan = async () => {
      const digests = new Set(pack.assets
        .filter(({meta})=>['image','background'].includes(meta.type))
        .map(({meta})=>meta.sha256))
      const projects:string[] = []
      const used = new Set<string>()
      let incomplete = false
      if (digests.size) {
        const rows = await request<Summary[]>('', {signal})
        for (const {id,name} of rows) {
          if (signal.aborted) return
          try {
            const doc = await request<Project>('/'+encodeURIComponent(id), {signal})
            if (signal.aborted) return
            if (!doc.imageSources?.some(image=>digests.has(image.digest))) continue
            const matches = (await usedImages(doc)).filter(image=>digests.has(image.digest))
            if (matches.length) projects.push(name)
            for (const image of matches) used.add(image.digest)
          } catch {
            incomplete = true
          }
        }
      }
      if (!signal.aborted) set({projects,images:used.size,incomplete})
    }
    if (allowed) void scan().catch(()=>{
      if (!signal.aborted) set({projects:[],images:0,incomplete:true})
    })
    return () => controller.abort()
  },[pack,workspace,allowed])
  if (!allowed) return null
  return <div className="pack-usage" role="status">
    {!result ? t('Checking linked images…','Vérification des images liées…') :
      result.incomplete ? t('Some projects could not be checked.','Certains projets n’ont pas pu être vérifiés.') :
      <span>{t('Linked images','Images liées')} · {result.images}　
        {t('Projects','Projets')} · {result.projects.length}</span>}
    {!!result?.projects.length && <details>
      <summary>{t('View projects','Voir les projets')}</summary>
      <ul>{result.projects.map((p,i)=><li key={i}>{p}</li>)}</ul>
    </details>}
  </div>
}
