import test from 'node:test'
import assert from 'node:assert/strict'
import { microphoneChoices,microphoneConstraints,validRecordingStart } from '../../src/features/video/recordingSetup.ts'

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
