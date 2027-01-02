import {useEffect,useRef,useState} from 'react'
import {Mail, Pencil, UserRound, UserRoundPlus} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {Dialog} from '../../ui/UI'
import type {Organisation} from '../accounts/workspaceAccess'
import type {Status} from '../plans/Billing'
import {DeviceRow} from '../workspace/DeviceRow'
import {memberRoles,organisationDirectory,invitationLabel,type Member} from './organisationDirectory'
import '../workspace/deviceStorage.css'
import './workspaceMembers.css'

type Action = {kind:'rename'}|{kind:'invite'}|{kind:'remove';person:Member}|{kind:'renew';person:Member}|{kind:'role';person:Member;role:string}
type Props={org:Organisation;status:Status;refresh:()=>Promise<boolean>}
const key=(text:string)=>text.trim().normalize('NFKC').toLowerCase()
const validAddress=(value:string)=>/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(value)&&value.length<=320

// The switcher and Settings share the same service and role vocabulary.
// A local client has no member directory. Only its display name is editable.
export default function WorkspaceMembers({org,status,refresh}:Props){
  const {fr,can}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const local=!!status.localWorkspaces&&status.localOrganisation?.id===org.id
  const owner=org.role==='owner'&&!org.pending&&(local||
    (!!status.signedIn&&status.organisationId===org.id&&can('members.manage')))
  const call=organisationDirectory(local,fr)
  const roles=memberRoles(fr)
  const assignable=Object.keys(roles).filter(s=>s!=='owner')
  const [rows,show]=useState<Member[]>([])
  const [busy,wait]=useState(false)
  const [action,ask]=useState<Action>()
  const [value,edit]=useState('')
  const [role,setRole]=useState('editor')
  const [notice,inform]=useState('')
  const [warning,warn]=useState('')
  const [scan,reload]=useState(0)
  const lock=useRef(false)
  const email=key(value)
  const duplicate=rows.some(m=>key(m.email)===email)||key(status.email||'')===email
  const badName=!value.trim()||value.trim().length>80||/[\p{Cc}]/u.test(value)
  const invalid=action?.kind==='invite'?duplicate||!validAddress(email)||!assignable.includes(role):
    action?.kind==='rename'?badName||value.trim()===org.name:false
  useEffect(()=>{
    if(!owner||local){show([]);return}
    let live=true
    wait(true)
    warn('')
    void organisationDirectory(false,fr)('/members/'+org.id)
      .then(data=>{if(live)show(data.members||[])})
      .catch(error=>{
        if(live){
          show([])
          warn(error.message)
        }
      }).finally(()=>{if(live)wait(false)})
    return ()=>{live=false}
  },[org.id,owner,local,fr,scan])
  function prompt(next:Action){
    if(!owner||busy)return
    edit(next.kind==='rename'?org.name:'')
    setRole('editor')
    warn('')
    inform('')
    ask(next)
  }
  function cancel(){
    if(lock.current)return
    warn('')
    ask(undefined)
  }
  async function commit(){
    if(!owner||busy||lock.current||!action||invalid)return
    wait(true)
    lock.current=true
    warn('')
    try{
      const id=org.id
      if(action.kind==='rename'){
        const directory=await call()
        const current=directory.organisations.find(o=>o.id===id&&!o.pending&&o.role==='owner')
        if(!current||current.name!==org.name)throw Error(t('This workspace changed. Refresh and try again.','Cet espace a changé. Actualisez puis réessayez.'))
        if(directory.organisations.some(o=>o.id!==id&&o.role==='owner'&&key(o.name)===key(value)))
          throw Error(t('You already have a workspace with this name.','Un espace porte déjà ce nom.'))
        const result=await call('/update',{id,name:value.trim(),locale:current.locale,zone:current.zone})
        if(!result.organisations.some(o=>o.id===id&&o.name===value.trim()))
          throw Error(t('Rename was not confirmed.','Modification du nom non confirmée.'))
        ask(undefined)
        const ok=await refresh()
        inform(ok?t('Workspace renamed.','Espace renommé.'):t('Name saved. Refresh to see changes.','Nom enregistré. Actualisez l’affichage.'))
      }else{
        if(local)return
        const target=action.kind==='invite'?email:action.person.email
        const fields:Record<string,string>={id,email:target}
        if(action.kind!=='remove'&&action.kind!=='renew'){
          const chosen=action.kind==='role'?action.role:role
          if(!assignable.includes(chosen))return
          fields.role=chosen
        }
        await call('/'+action.kind,fields)
        ask(undefined)
        reload(n=>n+1)
        inform(action.kind==='invite'?t('Invitation ready in their Verso workspace list.','Invitation disponible dans la liste des espaces Verso.'):
          action.kind==='renew'?t('Invitation renewed for 7 days.','Invitation renouvelée pour 7 jours.'):t('Membership updated.','Accès mis à jour.'))
      }
    }catch(error){
      warn(error instanceof Error?error.message:t('Could not update this workspace.','Modification impossible.'))
    }finally{
      lock.current=false
      wait(false)
    }
  }
  const submit=action?.kind==='rename'?t('Rename','Renommer'):
    action?.kind==='invite'?t('Send invitation','Envoyer l’invitation'):
    action?.kind==='role'?t('Change role','Modifier le rôle'):
    action?.kind==='renew'?t('Renew invitation','Renouveler l’invitation'):
    action?.kind==='remove'&&action.person.pending?t('Cancel invitation','Annuler l’invitation'):t('Remove member','Retirer le membre')
  function row(person:Member){
    const {email,pending,role}=person
    const fixed=role==='owner'
    return <DeviceRow key={email} className={'wm-person-row'+(pending?' wm-pending-row':'')} icon={pending?Mail:UserRound} title={email}
      note={pending?t('Invitation pending','Invitation en attente')+' · '+invitationLabel(person,fr):roles[role]}>
      {!fixed&&<>
        <select aria-label={t('Role for ','Rôle de ')+email} disabled={busy} value={role}
          onChange={e=>prompt({kind:'role',person,role:e.target.value})}>
          {assignable.map(option=><option key={option} value={option}>{roles[option]}</option>)}
        </select>
        {pending&&<button className="sb" disabled={busy} onClick={()=>prompt({kind:'renew',person})}>{t('Renew invitation','Renouveler l’invitation')}</button>}
        <button className="sb" disabled={busy} onClick={()=>prompt({kind:'remove',person})}>
          {pending?t('Cancel invitation','Annuler l’invitation'):t('Remove','Retirer')}
        </button>
      </>}
    </DeviceRow>
  }
  return <section className="ds-settings ws-members">
    <div className="ds-box">
      <DeviceRow title={org.name} note={local?t('Local workspace','Espace local'):roles[org.role]}>
        {owner&&<button className="sb" disabled={busy} onClick={()=>prompt({kind:'rename'})}>
          <Pencil size={15}/>{t('Rename workspace','Renommer l’espace')}
        </button>}
        {owner&&!local&&<button className="sb dark" disabled={busy||!rows.length} onClick={()=>prompt({kind:'invite'})}>
          <UserRoundPlus size={16}/>{t('Invite member','Inviter un membre')}
        </button>}
      </DeviceRow>
    </div>
    {!owner?<p>{t('Only the workspace owner can view the member list and manage access.','Seul le propriétaire peut consulter les membres et gérer les accès.')}</p>:
      local?<p>{t('Local workspaces do not have shared membership.','Les espaces locaux n’ont pas de membres partagés.')}</p>:<>
      <div className="wm-members-title">
        <h3>{t('Workspace members','Membres de l’espace')}</h3>
        <button className="sb" disabled={busy} onClick={()=>{inform('');reload(n=>n+1)}}>{t('Refresh','Actualiser')}</button>
      </div>
      <div className="ds-box">{rows.filter(m=>!m.pending).map(row)}</div>
      {rows.some(m=>m.pending)&&<>
        <h3>{t('Pending invitations','Invitations en attente')}</h3>
        <div className="ds-box">{rows.filter(m=>m.pending).map(row)}</div>
      </>}
    </>}
    {notice&&<p role="status">{notice}</p>}
    {!action&&warning&&<p role="alert">{warning}</p>}
    {owner&&action&&<Dialog title={action.kind==='rename'?t('Rename workspace','Renommer l’espace'):
      action.kind==='invite'?t('Invite to ','Inviter dans ')+org.name:submit}
      close={cancel} onEscape={cancel} width={492} closeLabel={t('Close','Fermer')}>
      <form className="ds-dialog wm-members-form" onSubmit={e=>{e.preventDefault();void commit()}}>
        {action.kind==='rename'?<>
          <label>{t('Workspace name','Nom de l’espace')}
            <input autoFocus value={value} required maxLength={80} onChange={e=>edit(e.target.value)}/>
          </label>
          <p>{t('The workspace keeps its members, projects and settings.','Cet espace conserve ses membres, projets et paramètres.')}</p>
        </>:action.kind==='invite'?<>
          <label>{t('Email address','Adresse e-mail')}
            <input autoFocus type="email" value={value} required maxLength={320} onChange={e=>edit(e.target.value)}/>
          </label>
          {duplicate&&email&&<small>{t('Already a member or invited.','Déjà membre ou invité.')}</small>}
          <fieldset disabled={busy}>
            <legend>{t('Workspace role','Rôle dans l’espace')}</legend>
            {assignable.map(option=><label key={option}>
              <input type="radio" name="role" checked={option===role} onChange={()=>setRole(option)}/>
              <span>{roles[option]}<small>{option==='editor'?t('Create and edit projects.','Créer et modifier les projets.'):
                option==='reviewer'?t('Review shared pages and comment on scheduled posts.','Relire les pages partagées et commenter les publications programmées.'):
                t('Publish brand kits and edit projects.','Publier les kits de marque et modifier les projets.')}</small></span>
            </label>)}
          </fieldset>
          <small>{t('The invitation expires in 7 days and appears in the recipient’s Verso workspace list. An existing account is required; no email is sent.',
            'L’invitation expire après 7 jours et apparaît dans les espaces du destinataire. Un compte Verso est requis ; aucun courriel n’est envoyé.')}</small>
        </>:<DeviceRow icon={UserRound} title={action.person.email} note={action.kind==='role'?
          roles[action.person.role]+' → '+roles[action.role]:action.kind==='renew'?t('New 7-day deadline. Access still requires acceptance; no email is sent.','Nouvelle échéance de 7 jours. L’accès nécessite une acceptation ; aucun courriel n’est envoyé.'):org.name}/>}
        {warning&&<small role="alert">{warning}</small>}
        <footer>
          <button className="sb" type="button" disabled={busy} onClick={cancel}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" disabled={busy||invalid}>{submit}</button>
        </footer>
      </form>
    </Dialog>}
  </section>
}
