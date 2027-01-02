const categories=['database','library','cache','recovery','packs','exports'] as const
type Category=typeof categories[number]
export type WorkspaceFileUsage=Record<Category,number>&{total:number;files:number;skippedLinks:number;complete:boolean}

export function parseWorkspaceFiles(value:unknown):WorkspaceFileUsage|undefined {
  if(!value||typeof value!=='object')return
  const fields=value as Record<string,unknown>
  const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
  if(![...categories,'total','files','skippedLinks'].every(key=>valid(fields[key]))||typeof fields.complete!=='boolean')return
  const total=categories.reduce((sum,key)=>sum+(fields[key] as number),0)
  if(!Number.isSafeInteger(total)||total!==fields.total)return
  return Object.fromEntries([...categories,'total','files','skippedLinks','complete'].map(key=>[key,fields[key]])) as WorkspaceFileUsage
}
