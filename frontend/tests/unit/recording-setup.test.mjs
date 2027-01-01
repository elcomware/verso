import test from 'node:test'
import assert from 'node:assert/strict'
import { microphoneChoices,microphoneConstraints,validRecordingStart,recordingMonitorInputs } from '../../src/features/video/recordingSetup.ts'

test('microphone list keeps only distinct exposed input IDs without inventing device access',()=>{
  assert.deepEqual(microphoneChoices([
    {kind:'audioinput',deviceId:'',label:''},
    {kind:'audioinput',deviceId:'default',label:'Default'},
    {kind:'audiooutput',deviceId:'out',label:'Speaker'},
    {kind:'videoinput',deviceId:'cam',label:'Camera'},
    {kind:'audioinput',deviceId:'a',label:'USB microphone'},
    {kind:'audioinput',deviceId:'b',label:''},
    {kind:'audioinput',deviceId:'a',label:'Duplicate'}
  ]),[{id:'a',label:'USB microphone'},{id:'b',label:''}])
  assert.deepEqual(microphoneConstraints(''),{audio:true})
  assert.deepEqual(microphoneConstraints('b'),{audio:{deviceId:{exact:'b'}}})
})
test('recording placement uses a valid real film timestamp',()=>{
  assert.equal(validRecordingStart(0,5),true)
  assert.equal(validRecordingStart(1.5,5),true)
  for(const invalid of [-1,5,6,Infinity,NaN])assert.equal(validRecordingStart(invalid,5),false)
})

test('recording monitor derives only real authorized audible film inputs at the capture timestamp',()=>{
  const buffer={duration:5}
  const track={buffer,gain:.5,muted:false,start:0,trimStart:0,trimEnd:0,fadeIn:.2,fadeOut:.4,approved:true}
  const clip={buffer,at:2,end:4,source:0,speed:1,gain:.8,fadeIn:0,fadeOut:0}
  const options={tracks:{voice:track,soundtrack:track,'voice-2':track,effects:{...track,muted:true}},
    clips:[clip],duration:5,offset:1,excluded:'voice',allowed:key=>key!=='voice-2',clipsAllowed:true,previewMuted:false}
  const result=recordingMonitorInputs(options)
  assert.deepEqual(result.map(row=>row.slot),['soundtrack',undefined])
  assert.equal(result[0].cut.fadeOut,.4)
  assert.equal(result[0].cut.gain,.5)
  assert.equal(result[1].cut,clip)
  assert.deepEqual(recordingMonitorInputs({...options,solo:'voice'}),[])
  assert.deepEqual(recordingMonitorInputs({...options,solo:'soundtrack'}).map(row=>row.slot),['soundtrack'])
  assert.deepEqual(recordingMonitorInputs({...options,previewMuted:true}),[])
  assert.deepEqual(recordingMonitorInputs({...options,clipsAllowed:false}).map(row=>row.slot),['soundtrack'])
  assert.deepEqual(recordingMonitorInputs({...options,offset:4.5}).map(row=>row.slot),['soundtrack'])
  assert.deepEqual(recordingMonitorInputs({...options,offset:5}),[])
})
