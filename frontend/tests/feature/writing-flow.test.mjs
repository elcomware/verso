import assert from 'node:assert/strict'
import test from 'node:test'
import { makeBlock } from '../../src/features/articles/articleText.ts'
import { joinText, pasteText, splitText } from '../../src/features/articles/writingFlow.ts'

const paragraph = (text, runs = []) => ({...makeBlock('paragraph'), text, runs, rich:true})
const caret = from => ({from, to:from})

test('Split and rejoin preserve rich ranges measured in UTF-16', () => {
  const source=paragraph('A🌱B', [{from:0,to:3,bold:true},{from:3,to:4,italic:true}])
  const split=splitText([source],0,caret(3))
  assert.deepEqual(split.insert.map(b=>b.text), ['A🌱','B'])
  assert.deepEqual(split.insert[1].runs,[{from:0,to:1,italic:true}])
  const join=joinText(split.insert,0)
  assert.equal(join.offset,3)
  assert.deepEqual(join.insert,[source])
})

test('Paste retains marks on both sides, groups lists and respects available space atomically', () => {
  const original=paragraph('A🌱B', [{from:0,to:4,underline:true}])
  const text='opening\n\n### Directions\n1. Left\n2. Right\n- North\n- South\nlast'
  const range={from:1,to:3}
  assert.equal(pasteText(original,0,range,text,4),undefined)
  assert.equal(original.text,'A🌱B')
  const edit=pasteText(original,0,range,text,5)
  assert.deepEqual(edit.insert.map(b=>b.kind),['paragraph','h3','ordered','list','paragraph'])
  assert.deepEqual(edit.insert.map(b=>b.text),['Aopening','Directions','Left\nRight','North\nSouth','lastB'])
  assert.deepEqual(edit.insert[0].runs,[{from:0,to:1,underline:true}])
  assert.deepEqual(edit.insert.at(-1).runs,[{from:4,to:5,underline:true}])
  assert.equal(edit.offset,4)
  assert.equal(pasteText(original,0,range,'A'.repeat(16000),1),undefined)
})

test('Chapter starts and bookmarks survive page breaks and deletion at boundaries', () => {
  const heading={...makeBlock('h2'),text:'Opening',print:{part:'front',bookmark:'start'}}
  const chapter=splitText([heading],0,caret(0),true)
  assert.equal(chapter.insert[0].kind,'pagebreak')
  assert.deepEqual(chapter.insert[1],heading)
  assert.equal(joinText([paragraph('Other'), heading],0),undefined)
  assert.equal(joinText([{...heading,text:''},paragraph('Next')],0),undefined)
  assert.equal(joinText([paragraph('A'),makeBlock('image')],0),undefined)
  const next=splitText([heading,paragraph('')],0,caret(7))
  assert.equal(next.insert.length,1)
  assert.equal(next.index,1)
})
