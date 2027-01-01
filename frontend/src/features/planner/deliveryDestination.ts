import { socialNames, type Job } from './agendaModel.ts'

// Read only the exact destination snapshot saved with this release. A manual
// profile is a routing label, not a connected account or a provider credential.
type Snapshot = Pick<Job,'channel'|'account'|'auto'|'target'|'article'|'example'>
export function deliveryDestination(row:Snapshot,fr:boolean) {
  const t=(en:string,french:string)=>fr?french:en
  const network=row.article?t('Article','Article'):socialNames[row.channel]||row.channel
  const account=row.account?.trim()
  let identity:string,provenance:string
  if(row.example){
    identity=account||''
    provenance=t('Illustrative example','Exemple illustratif')
  }else if(row.article){
    identity=account||t('No saved site','Aucun site enregistré')
    provenance=t('Editorial destination','Destination éditoriale')
  }else if(row.auto){
    identity=account||t('No saved account','Aucun compte enregistré')
    provenance=account?t('Saved provider account','Compte réseau enregistré'):t('Automatic delivery','Envoi automatique')
  }else{
    const target=row.target?.channel===row.channel?row.target:undefined
    const name=target?.name.trim()||'',handle=target?.handle.trim()||''
    // Prefer the exact handle if the display name repeats it.
    const same=name.replace(/^@/,'').toLowerCase()===handle.replace(/^@/,'').toLowerCase()
    identity=(name&&handle&&!same?name+' · '+handle:handle||name)||account||t('No saved profile','Aucun profil enregistré')
    provenance=target?t('Local profile label · Manual handoff','Profil local · Publication manuelle'):t('Manual handoff','Publication manuelle')
  }
  return {network,identity,summary:[network,identity].filter(Boolean).join(' · '),provenance}
}
