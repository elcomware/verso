import { Monitor, Laptop, Tablet, Smartphone } from 'lucide-react'
import { previewDeviceKeys, type PreviewDevice } from './previewDevices'

const icons={desktop:Monitor,laptop:Laptop,tablet:Tablet,mobile:Smartphone}

// Exactly four presentation profiles, independent of document size, posting
// rights, preview fit or fullscreen. Web article and social card previews
// share device identities/icons, while each uses its own real content widths.
export function PostPreviewDevices({fr,device,change,web=false}:{fr:boolean;device:PreviewDevice;change:(next:PreviewDevice)=>void;web?:boolean}){
  const t=(en:string,french:string)=>fr?french:en
  const names={
    desktop:web?t('Desktop','Ordinateur'):t('Desktop preview','Aperçu ordinateur'),
    laptop:web?t('Laptop','Portable'):t('Laptop preview','Aperçu portable'),
    tablet:web?t('Tablet','Tablette'):t('Tablet preview','Aperçu tablette'),
    mobile:web?t('Mobile','Mobile'):t('Mobile preview','Aperçu téléphone'),
  }
  return <div className="svp-devices" role="group" aria-label={web?t('Preview width','Largeur de l’aperçu'):t('Preview device','Appareil d’aperçu')}>
    {previewDeviceKeys.map(key=>{
      const Icon=icons[key],label=names[key]
      return <button key={key} data-device={key}
        data-access={web?undefined:key==='mobile'?'action.editor.phone_preview':'action.editor.desktop_preview'}
        type="button" aria-pressed={device===key} title={label} aria-label={label} onClick={()=>change(key)}>
        <Icon aria-hidden/>{web&&<span>{label}</span>}
      </button>
    })}
  </div>
}
