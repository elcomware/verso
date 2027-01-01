import { type Job, phase, key, dateOf } from './agendaModel.ts'

// This is a summary of local delivery records, not network engagement or
// proof that a manually confirmed post is publicly visible.
export function totals(rows:readonly Job[]) {
  const count=(kind:ReturnType<typeof phase>)=>rows.filter(r=>phase(r)===kind).length
  const status=(value:Job['status'])=>rows.filter(r=>!r.replacedBy&&r.status===value).length
  return {
    posted:count('completed'),attention:count('attention'),upcoming:count('scheduled'),
    manual:status('confirmed'),verified:rows.filter(r=>!r.replacedBy&&r.status==='published'&&r.receipt&&r.verifiedAt).length,
    held:status('held'),failed:status('failed'),awaiting:status('awaiting'),
    ready:count('ready'),cancelled:count('cancelled'),
  }
}
export function scheduledCounts(rows:readonly Job[], zone:string) {
  const counts=new Map<string,number>()
  for(const row of rows) {
    if(phase(row)!=='completed')continue
    const day=key(dateOf(row,zone))
    counts.set(day,(counts.get(day)||0)+1)
  }
  return counts
}
