import test from 'node:test'
import assert from 'node:assert/strict'
import {directSpeech,pauseText} from '../../src/features/ai/speechDirection.ts'

test('speech direction preserves words and inserts actual renderer markers at the caret or selection',()=>{
  assert.deepEqual(directSpeech('A clear idea.',13,13,'pause',1),{text:'A clear idea. [pause 1s] ',caret:25})
  const selected=directSpeech('Speak slowly and continue.',6,12,'slow')
  assert.equal(selected.text,'Speak [speed 80%] slowly [speed normal] and continue.')
  assert.equal(directSpeech('Hello world',6,6,'normal').text,'Hello [speed normal] world')
  assert.equal(directSpeech('Take your time. Now begin.',0,14,'slow').text,'[speed 80%] Take your time. [speed normal] Now begin.')
  assert.equal(directSpeech('Can you hear me.',0,16,'question').text,'Can you hear me?')
  assert.equal(directSpeech('Welcome.',0,8,'exclaim').text,'Welcome!')
})
test('explicit waits are bounded and no text is silently truncated',()=>{
  assert.equal(pauseText(0.5),'[pause 0.5s]')
  assert.equal(pauseText(120),'[pause 120s]')
  for(const v of [0,-1,Infinity,NaN,121])assert.equal(pauseText(v),undefined)
  assert.equal(directSpeech('x'.repeat(1500),1500,1500,'pause',2),undefined)
  assert.equal(directSpeech('A',0,1,'pause',121),undefined)
})

test('expression selection adds a direction without erasing the original words',async()=>{
  const {directExpression}=await import('../../src/features/ai/speechDirection.ts')
  assert.deepEqual(directExpression('A quiet story.',2,'whispering'),{text:'A [whispering] quiet story.',caret:15})
  assert.equal(directExpression('Not the scary kind.',0,'sarcastic').text,'[sarcastic] Not the scary kind.')
  assert.equal(directExpression('A clear idea.',13,'chuckle').text,'A clear idea. [chuckle] ')
  assert.equal(directExpression('x'.repeat(1500),1500,'laugh'),undefined)
})

test('full direction vocabulary supports multiword cues and rejects malformed tokens',async()=>{
 const {directExpression}=await import('../../src/features/ai/speechDirection.ts')
 assert.equal(directExpression('Listen carefully.',0,'under breath').text,'[under breath] Listen carefully.')
 assert.equal(directExpression('Listen carefully.',0,'matter-of-factly').text,'[matter-of-factly] Listen carefully.')
 for(const bad of ['[pause]','x] inject [','', 'word\nword','<whisper>'])assert.equal(directExpression('A',0,bad),undefined)
})
