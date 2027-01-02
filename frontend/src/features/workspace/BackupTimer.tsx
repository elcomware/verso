import { useEffect } from 'react'
import { localNamespace } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { changed, readSchedule, scheduleKey, setSchedule } from './backupStore'
import {nextBackupAt,sameBackupSchedule} from './backupCalendar'

// Runs with an open Verso window only. Always back up the last saved revision,
// never invoke Save or interrupt editing from a background timer.
export function BackupTimer({workspace}:{workspace:string}){
  const rights=usePolicy()
  const read=rights.can('projects.read')&&rights.can('assets.read')&&rights.can('revisions.read')
  useEffect(()=>{
    if(!read)return
    let busy=false,live=true
    async function run(){
      const schedule=readSchedule(workspace)
      if(!schedule.enabled||schedule.next>Date.now())return
      function guard(){
        const current=readSchedule(workspace)
        if(!live||localNamespace()!==workspace||!sameBackupSchedule(current,schedule))
          throw Error('Cancelled')
      }
      let missed=1
      try{
        if(schedule.content==='workspace'){
          const {currentWorkspaceSnapshot}=await import('./currentWorkspaceSnapshot')
          const {saveWorkspaceArchive}=await import('./workspaceArchiveStore')
          const {file,index}=await currentWorkspaceSnapshot(workspace,rights,guard)
          guard()
          await saveWorkspaceArchive(workspace,file,index,schedule.days,guard)
          missed=0
        }else{
          const {backUp}=await import('./workspaceBackup')
          const result=await backUp(workspace,rights,guard,schedule)
          missed=result.failed.length
        }
      }catch{/* Surface failures in Settings and retry at the next interval. */}
      guard()
      setSchedule(workspace,{...schedule,missed,next:nextBackupAt(schedule)})
    }
    async function check(){
      if(busy||!live||workspace!==localNamespace())return
      busy=true
      try{
        const s=readSchedule(workspace)
        if(!s.enabled||s.next>Date.now())return
        if(navigator.locks)await navigator.locks.request(scheduleKey(workspace),{ifAvailable:true},lock=>lock?run():undefined)
        else await run()
      }catch{/* Workspace switched, schedule disabled or storage unavailable. */}
      finally{busy=false}
    }
    const timer=window.setInterval(check,60000)
    document.addEventListener('visibilitychange',check)
    window.addEventListener(changed,check)
    window.addEventListener('storage',check)
    void check()
    return ()=>{
      live=false
      clearInterval(timer)
      document.removeEventListener('visibilitychange',check)
      window.removeEventListener(changed,check)
      window.removeEventListener('storage',check)
    }
  },[workspace,read,rights.plan,rights.signedIn,JSON.stringify(rights.matrix),JSON.stringify(rights.licences)])
  return null
}
