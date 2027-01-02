import test from 'node:test'
import assert from 'node:assert/strict'
import {nextBackupAt,validBackupCalendar,sameBackupSchedule} from '../../src/features/workspace/backupCalendar.ts'
const millis=s=>Date.parse(s)
const base={enabled:true,hours:24,days:30,next:0,calendar:{time:'02:30',zone:'Europe/Paris',weekday:0}}
test('daily backup follows local clock across DST; skip gaps and never run the repeated clock twice',()=>{
 assert.equal(nextBackupAt(base,millis('2027-03-27T00:00:00Z')),millis('2027-03-27T01:30:00Z'))
 assert.equal(nextBackupAt(base,millis('2027-03-27T02:00:00Z')),millis('2027-03-29T00:30:00Z'))
 assert.equal(nextBackupAt(base,millis('2027-10-30T22:00:00Z')),millis('2027-10-31T00:30:00Z'))
 assert.equal(nextBackupAt(base,millis('2027-10-31T00:31:00Z')),millis('2027-11-01T01:30:00Z'))
})
test('weekly date, timezone and overdue single catch-up retain the chosen calendar day',()=>{
 const s={...base,hours:168,calendar:{time:'17:45',zone:'America/New_York',weekday:1}}
 assert.equal(nextBackupAt(s,millis('2027-01-02T14:00:00Z')),millis('2027-01-04T22:45:00Z'))
 assert.equal(nextBackupAt(s,millis('2027-03-16T12:00:00Z')),millis('2027-03-22T21:45:00Z'))
 assert.equal(nextBackupAt({...s,enabled:false},0),0)
 assert.equal(nextBackupAt({...s,hours:1},3600000),7200000)
 assert.equal(nextBackupAt({enabled:true,hours:24,days:30,next:0},0),86400000)
})
test('strict calendar validation and stale-run comparison',()=>{
 for(const v of [null,[],{time:'24:00',zone:'UTC',weekday:1},{time:'2:00',zone:'UTC',weekday:1},{time:'02:00',zone:'bad',weekday:1},{time:'02:00',zone:'UTC',weekday:7},{...base.calendar,extra:true}])assert.equal(validBackupCalendar(v),false)
 assert.equal(validBackupCalendar(base.calendar),true)
 assert.ok(sameBackupSchedule(base,structuredClone(base)))
 for(const s of [{...base,days:7},{...base,next:1},{...base,hours:168},{...base,calendar:{...base.calendar,zone:'UTC'}}])assert.equal(sameBackupSchedule(base,s),false)
})
