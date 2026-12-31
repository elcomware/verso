import { useRef, useState } from 'react'
import { UserRound, Info } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { photo } from '../rendering/render'
import { LanguageChoice, type Language } from './InterfacePreferences'

type Props = {
  kind:'profile'|'workspace'
  name:string
  avatar:string
  fr:boolean
  language?:Language
  close:()=>void
  save:(name:string,image:string,locale?:string)=>void
}

export function IdentityDialog({kind,name,avatar,fr,language,close,save}:Props) {
  const t=(en:string,french:string)=>fr?french:en
  const profile=kind==='profile'
  const [draft,change]=useState(name)
  const [picture,show]=useState(avatar)
  const [locale,choose]=useState(language?.value)
  const [loading,read]=useState(false)
  const [error,fail]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const invalid=(draft!==''&&!draft.trim())||/[\p{Cc}]/u.test(draft)
  const title=profile?t('Edit profile','Modifier le profil'):t('Rename workspace','Renommer l’espace')
  return <Dialog title={title} width={500} close={close} closeLabel={t('Close','Fermer')}>
    <form className="ws-modal ws-edit-identity" onSubmit={e=>{
      e.preventDefault()
      if(!loading&&!invalid&&!error)save(draft.trim(),picture,locale)
    }}>
      {profile&&<div className="sx ws-identity">
        <b>{picture?<img className="ws-avatar" alt={t('Profile preview','Aperçu du profil')} src={picture}/>:<UserRound/>}</b>
        <span>{draft.trim()||t('Local profile','Profil local')}</span>
        <input type="file" hidden accept="image/png,image/jpeg,image/webp" ref={file}
          aria-label={t('Profile photo','Photo de profil')}
          onChange={async e=>{
            const f=e.target.files?.[0]
            e.target.value=''
            if(!f)return
            read(true)
            fail(false)
            try {
              if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>16*1024**2)throw Error()
              const src=await photo(f,false,240)
              if(file.current)show(src)
            }catch {fail(true)} finally {read(false)}
          }}/>
        <button type="button" className="sb" disabled={loading} onClick={()=>file.current?.click()}>
          {picture?t('Replace photo','Remplacer la photo'):t('Choose photo','Choisir une photo')}
        </button>
        {(picture||error)&&<button type="button" className="sb" disabled={loading}
          onClick={()=>{show('');fail(false)}}>{t('Remove','Retirer')}</button>}
      </div>}
      {error&&<small role="alert">{t('Choose a JPEG, PNG or WebP image up to 16 MiB.','Choisissez une image JPEG, PNG ou WebP de 16 Mio maximum.')}</small>}
      <label>{profile?t('Display name','Nom affiché'):t('Workspace name','Nom de l’espace')}
        <input autoFocus value={draft} maxLength={profile?28:26}
          placeholder={profile?t('Your profile','Votre profil'):t('My workspace','Mon espace')}
          aria-invalid={invalid} onChange={e=>change(e.target.value)}/>
      </label>
      {profile&&language&&locale&&<LanguageChoice fr={fr} value={locale} change={choose}/>}
      {!profile&&<small><Info size={16}/>{t('Your projects and profile stay in place. Clear this field to use the default name.',
        'Vos projets et votre profil restent inchangés. Effacez le champ pour rétablir le nom par défaut.')}</small>}
      <footer>
        <button type="button" className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        <button className="sb dark" disabled={loading||invalid||error}>
          {t('Save changes','Enregistrer')}
        </button>
      </footer>
    </form>
  </Dialog>
}
