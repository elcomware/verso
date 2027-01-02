import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight, UserPlus } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { closeOtherReviews } from '../review/reviewPreviews'
import { profileKeys } from '../../adapters/profileKeys'
import { deviceProfileName, isProfileSpace, profileSpace } from './deviceProfiles'
import {request} from '../projects/project'
import type {Summary} from '../projects/model'
import type { Organisation } from './workspaceAccess'

const endpoint = '/api/account/local-spaces'
async function directory(path = '', body?: object) {
  const res = await studioFetch(
    endpoint + path,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  if (!res.ok) throw Error()
  return res.json() as Promise<{ organisations: Organisation[]; created?: string }>
}
export async function enterGuest(fr:boolean) {
  await directory('/guest',{locale:fr?'fr':'en',zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'})
  closeOtherReviews()
  history.replaceState(null,'','#home')
  location.reload()
}
export type GuestCopyProject={id:string;name:string;revision:number}
export type GuestCopyTarget={id:string;name:string}
export async function guestCopyOptions(){
 const [value,rows]=await Promise.all([directory(),request<Summary[]>('',{cache:'no-store'})])
 const personalName=deviceProfileName(profileKeys.device)
 const targets:GuestCopyTarget[]=[...(personalName?[{id:'personal',name:personalName}]:[]),
   ...value.organisations.filter(o=>isProfileSpace(profileSpace(o.id))).map(o=>({id:o.id,name:deviceProfileName(profileSpace(o.id))||o.name}))]
 const projects:GuestCopyProject[]=rows.filter(r=>!r.contentType||r.contentType==='poster').map(r=>({id:r.id,name:r.name,revision:r.revision}))
 return {targets,projects}
}
export async function copyGuestPoster(project:GuestCopyProject,target:GuestCopyTarget) {
 await directory('/copy-poster',{project:project.id,revision:String(project.revision),target:target.id})
}
export async function switchProfile(id: string) {
  await directory('/switch', { id })
  closeOtherReviews()
  history.replaceState(null, '', '#home')
  location.reload()
}
// Additional local profiles use the existing isolated device workspaces.
// Never rename the primary device profile or transfer another profile's projects.
export async function createProfile(name: string, fr: boolean) {
  const { created } = await directory('/create', {
    name,
    locale: fr ? 'fr' : 'en',
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  })
  if (!created || !/^[a-f0-9]{32}$/.test(created)) throw Error()
  const namespace = profileSpace(created)
  localStorage.setItem(namespace + '.profile', JSON.stringify(name))
  localStorage.setItem(namespace + '.profile-space', '1')
  await switchProfile(created)
}

export function LocalProfiles({
  fr,
  current,
  resume,
  create,
  back,
}: {
  fr: boolean
  current: string
  resume: () => void
  create: () => void
  back: () => void
}) {
  const [spaces, list] = useState<Organisation[]>()
  const [error, warn] = useState(false)
  const [busy, wait] = useState(false)
  useEffect(() => {
    let live = true
    directory()
      .then((r) => {
        if (live) list(r.organisations ?? [])
      })
      .catch(() => {
        if (live) warn(true)
      })
    return () => {
      live = false
    }
  }, [])
  const choose = async (id: string) => {
    if (id === current) return resume()
    wait(true)
    try {
      await switchProfile(id)
    } catch {
      warn(true)
      wait(false)
    }
  }
  const profiles = [
    {
      id: 'personal',
      name: deviceProfileName(profileKeys.device) || (fr ? 'Mon espace' : 'My workspace'),
    },
    ...(spaces ?? [])
      .filter((o) => isProfileSpace(profileSpace(o.id)))
      .map((o) => ({ id: o.id, name: deviceProfileName(profileSpace(o.id)) || o.name })),
  ]
  return (
    <div className="wel-profiles">
      <p>
        {fr
          ? 'Les profils locaux et leurs projets sont conservés sur cet appareil.'
          : 'Local profiles and their projects are stored on this device.'}
      </p>
      {profiles.map(({ name, id }) => (
        <button
          type="button"
          key={id}
          className="sb wel-person"
          disabled={busy}
          onClick={() => void choose(id)}
        >
          <span>{Array.from(name)[0]?.toUpperCase()}</span>
          <span>
            {name}
            <small>{fr ? 'Enregistré sur cet appareil' : 'Saved on this device'}</small>
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
      {error && (
        <p role="alert">
          {fr
            ? 'Impossible d’ouvrir les profils. Revenez en arrière et réessayez.'
            : 'Could not open profiles. Go back and try again.'}
        </p>
      )}
      <button type="button" className="sb wel-another" onClick={create} disabled={busy}>
        <UserPlus size={17} />
        {fr ? 'Créer un autre profil' : 'Create another profile'}
      </button>
      <button type="button" className="sb wel-quiet" onClick={back} disabled={busy}>
        <ArrowLeft size={16} />
        {fr ? 'Retour' : 'Back'}
      </button>
    </div>
  )
}
