import {expandSchedule,initialRule,wallInZone} from '../planner/socialSchedule.ts'

// A local backup schedule is independent of publication and account settings.
// Legacy interval records still work until their owner chooses a clock time.
export type BackupCalendar={time:string;zone:string;weekday:number}
export type Schedule={enabled:boolean;hours:number;days:number;next:number;missed?:number;calendar?:BackupCalendar;content?:'projects'|'workspace'}
export function validBackupCalendar(value:unknown):value is BackupCalendar{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const c=value as Partial<BackupCalendar>
  if(Object.keys(c).length!==3||typeof c.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)||
    typeof c.zone!=='string'||!c.zone||c.zone.length>120||!Number.isInteger(c.weekday)||c.weekday!<0||c.weekday!>6)return false
  try{new Intl.DateTimeFormat('en',{timeZone:c.zone});return true}catch{return false}
}
export function defaultBackupCalendar(zone:string,now=Date.now()):BackupCalendar{
  const weekday=new Date(wallInZone(new Date(now),zone).slice(0,10)+'T00:00:00Z').getUTCDay()
  return {time:'02:00',zone,weekday}
}
export function nextBackupAt(schedule:Schedule,now=Date.now()):number{
  if(!schedule.enabled)return 0
  if(![1,24,168].includes(schedule.hours)||!Number.isSafeInteger(now))throw Error('Invalid backup schedule')
  const c=schedule.calendar
  if(schedule.hours===1||!c)return now+schedule.hours*3600000
  if(!validBackupCalendar(c))throw Error('Invalid calendar schedule')
  const first=Date.parse(wallInZone(new Date(now),c.zone).slice(0,10)+'T00:00:00Z')
  // Resolve the nominated wall-clock time on each calendar day; do not add
  // elapsed hours across a DST boundary. Once per repeated clock, first
  // occurrence only. A missing clock time is skipped, not silently shifted.
  for(let n=0;n<=21;n++){
    const day=new Date(first+86400000*n)
    if(schedule.hours===168&&day.getUTCDay()!==c.weekday)continue
    const wall=day.toISOString().slice(0,10)+'T'+c.time
    const next=expandSchedule(wall,c.zone,{...initialRule,fold:'earlier'},now)
    if(next.rows.length)return +next.rows[0].at
    if(next.error!=='time'&&next.error!=='gap')throw Error('Invalid backup clock')
  }
  throw Error('No upcoming backup clock')
}
export function sameBackupSchedule(a:Schedule,b:Schedule){
  return (a.content??'projects')===(b.content??'projects')&&a.enabled===b.enabled&&a.hours===b.hours&&a.days===b.days&&a.next===b.next&&
    a.calendar?.time===b.calendar?.time&&a.calendar?.zone===b.calendar?.zone&&a.calendar?.weekday===b.calendar?.weekday
}
