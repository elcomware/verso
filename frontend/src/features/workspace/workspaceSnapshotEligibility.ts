import type {Asset} from '../media/mediaStore.ts'
import type {Creation} from '../media/recordingLibrary.ts'

// The archive is a private independent copy, not a grant to redistribute.
// Provider-search material and external voice outputs require review even if
// their local description or editable origin text has subsequently changed.
export function localSnapshotCreation(c:Pick<Creation,'providerRights'|'engine'>){
  return !c.providerRights&&!!c.engine?.licence?.trim()&&
    (['local.texture','local.noise','local.motion'].includes(c.engine.id)||
      ['Piper','Kokoro'].includes(c.engine.provider)&&c.engine.kind==='voice')
}
export function eligibleSnapshotImage(a:Pick<Asset,'provider'|'packRef'|'source'|'rights'|'origin'|'generatedFrom'>,localIds:Set<string>){
  return !a.provider&&!a.packRef&&(a.source==='My uploads'&&!!a.rights?.trim()||
    a.source==='Generated'&&(a.generatedFrom?localIds.has(a.generatedFrom):a.origin==='Verso'))
}
