import test from 'node:test'
import assert from 'node:assert/strict'
import { listEdit, continueList, emphasise, reviseCaption, matchingStyles, prefixEdit } from '../../src/features/publishing/captionEdit.ts'
const range=(text,start=0,end=text.length)=>({text,start,end})

test('Caption lists toggle and switch kind without editing adjacent paragraphs or manual styles',()=>{
  const text='Title\nOne\nTwo\n\nThree\nTail'
  const strong=emphasise(range(text,6,9),'bold')
  const numbered=listEdit({...strong,start:6,end:text.indexOf('Tail')},true)
  assert.equal(numbered.text,'Title\n1. One\n2. Two\n\n3. Three\nTail')
  assert.equal(numbered.styles.find(s=>s.mark==='bold').text,'One')
  const bullets=listEdit(numbered,false)
  assert.equal(bullets.text,'Title\n• One\n• Two\n\n• Three\nTail')
  assert.equal(listEdit(bullets,false).text,text)
  assert.equal(listEdit(range(''),true).text,'1. ')
  assert.equal(listEdit(range('Foo\nBar',0,4),false).text,'• Foo\nBar')
  assert.equal(listEdit(range('Foo\nBar',5,5),true).start,8)
})
test('Enter continues a caption list and a second Enter ends it',()=>{
  const a=continueList(range('9. Item',7,7))
  assert.equal(a.text,'9. Item\n10. ')
  assert.equal(continueList(a).text,'9. Item\n')
  assert.equal(continueList(range('• A',3,3)).text,'• A\n• ')
  assert.equal(continueList(range('Next',4,4)),undefined)
  assert.equal(continueList(range('• A')),undefined)
})
test('Manual formatting never rewrites literal punctuation, accents or emoji',()=>{
  const text='Lomé ☀️ **unchanged** #blue'
  const bold=emphasise(range(text,0,4),'bold')
  const ital=emphasise({...bold,start:5,end:7},'italic')
  assert.equal(ital.text,text)
  assert.deepEqual(ital.styles.map(p=>p.text).join(''),text)
  assert.equal(emphasise(bold,'bold').styles,undefined)
  assert.equal(matchingStyles(text+'!',ital.styles),undefined)
  const more=reviseCaption(ital,text+'!')
  assert.equal(more.styles.find(s=>s.mark==='italic').text,'☀️')
  assert.equal(more.styles.map(s=>s.text).join(''),more.text)
  assert.equal(prefixEdit(range('Lomé'),'#').text,'#Lomé')
})

test('An emoji replacement never splits a surrogate pair across style runs',()=>{
  const prev=emphasise(range('x🛟',0,1),'bold')
  const next=reviseCaption(prev,'x🪟')
  assert.ok(next.styles.every(p=>p.text.isWellFormed()))
})
