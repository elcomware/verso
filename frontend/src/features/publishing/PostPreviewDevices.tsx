import { Monitor, Laptop, Tablet, Smartphone } from 'lucide-react'
import type { PostPreviewDevice } from './SocialPost'

// Exactly four presentation profiles, independent of document size, posting
// rights, preview fit or fullscreen. Reuse the same control in both editors.
export function PostPreviewDevices({fr,device,change}:{fr:boolean;device:PostPreviewDevice;change:(next:PostPreviewDevice)=>void}){
  const t=(en:string,french:string)=>fr?french:en
  return <div className="svp-devices" role="group" aria-label={t('Preview device','Appareil d’aperçu')}>
    {([
      ['desktop',Monitor,t('Desktop preview','Aperçu ordinateur')],
      ['laptop',Laptop,t('Laptop preview','Aperçu portable')],
      ['tablet',Tablet,t('Tablet preview','Aperçu tablette')],
      ['mobile',Smartphone,t('Mobile preview','Aperçu téléphone')],
    ] as const).map(([key,Icon,label])=><button key={key} data-device={key}
      data-access={key==='mobile'?'action.editor.phone_preview':'action.editor.desktop_preview'}
      type="button" aria-pressed={device===key} title={label} aria-label={label} onClick={()=>change(key)}><Icon aria-hidden/></button>)}
  </div>
}
