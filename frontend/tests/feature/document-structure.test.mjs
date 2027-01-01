import assert from 'node:assert/strict'
import test from 'node:test'
import { makeBlock,validGroups } from '../../src/features/articles/articleText.ts'
import { articleFile,readArticleFile,newArticle } from '../../src/features/articles/articlePlan.ts'
import { bookStructure,validPrint } from '../../src/features/articles/bookDesign.ts'
import { designedPages } from '../../src/features/articles/bookPages.ts'
import { arrange,editGroup,groupLayers,moveLayer,pageInfo,sheetsOf } from '../../src/features/articles/documentPages.ts'
import { splitText,joinText } from '../../src/features/articles/writingFlow.ts'

const create=(kind,text='',print)=>({...makeBlock(kind),text,...(print&&{print})})
const pages=blocks=>{
  const structure=bookStructure(blocks,false)
  return pageInfo(sheetsOf(blocks,structure),structure)
}
const sample=()=>[create('h2','Welcome',{part:'front'}),create('paragraph','Preface'),
  create('h2','Letters',{part:'body',division:'Type',pageTitle:'Characters'}),
  create('h3','Accents'),create('paragraph','Why it matters.'),create('pagebreak'),
  create('paragraph','Continued.',{division:'Type'}),create('h2','Notes',{part:'back'})]

test('Explicit and implicit book boundaries preserve inherited sections and independent titles',()=>{
  const original=sample(),model=pages(original)
  assert.deepEqual(model.map(p=>p.title),['Welcome','Characters','Continued.','Notes'])
  assert.deepEqual(model.map(p=>p.part),['front','body','body','back'])
  assert.equal(model[2].heading.block.text,'Letters')
  assert.equal(model[2].subheading.block.text,'Accents')
  assert.equal(model[3].subheading,undefined)
  const {blocks,index}=arrange(model,1,{kind:'add',heading:'h3',title:'Glyphs'},true)
  assert.equal(pages(blocks)[2].division,'Type')
  assert.equal(pages(blocks)[3].subheading.block.text,'Glyphs')
  assert.equal(blocks[index].text,'Glyphs')
  assert.equal(original.length,8)
  const removed=arrange(pages(blocks),2,{kind:'remove'},true)
  assert.deepEqual(removed.blocks.map(b=>b.id),original.map(b=>b.id))
  assert.equal(arrange(pages([create('paragraph')]),0,{kind:'remove'},true),undefined)
})

test('Changing matter or demoting a chapter retains other pages and text',()=>{
  const relocated=arrange(pages(sample()),2,{kind:'position',part:'front',to:0,division:'',title:'Opening'},true)
  const model=pages(relocated.blocks)
  assert.deepEqual(model.map(p=>p.part),['front','front','body','back'])
  assert.equal(relocated.blocks[relocated.index].text,'Continued.')
  assert.equal(model[0].title,'Opening')
  const reduced=arrange(model,2,{kind:'demote',id:model[2].heading.block.id},true)
  assert.equal(reduced.blocks[reduced.index].text,'Letters')
  assert.equal(reduced.blocks[reduced.index].kind,'paragraph')
  const without=arrange(model,2,{kind:'remove'},true)
  assert.deepEqual(pages(without.blocks).map(p=>p.part),['front','front','back'])
})

test('Nested groups move as a unit and cannot escape the enclosing page or group',()=>{
  const original=sample()
  const outer=groupLayers(original,pages(original)[1].body,2,4,'The alphabet')
  const inner=groupLayers(outer.blocks,pages(outer.blocks)[1].body,3,4,'Examples')
  const sheet=pages(inner.blocks)[1].body
  assert.equal(editGroup(inner.blocks,sheet,4,1,'down'),undefined)
  const result=editGroup(inner.blocks,sheet,4,1,'up')
  assert.deepEqual(result.blocks.slice(2,5).map(b=>b.text),['Accents','Why it matters.','Letters'])
  assert.equal(result.blocks[result.index].text,'Why it matters.')
  assert.equal(result.blocks[2].print.pageTitle,'Characters')
  assert.equal(result.blocks[4].print,undefined)
  assert.equal(editGroup(result.blocks,pages(result.blocks)[1].body,2,1,'up'),undefined)
  const renamed=editGroup(result.blocks,pages(result.blocks)[1].body,2,1,'rename','Écrits')
  assert.equal(renamed.blocks[3].groups[1].name,'Écrits')
  const clear=editGroup(result.blocks,pages(result.blocks)[1].body,2,1,'remove')
  assert.deepEqual(clear.blocks[2].groups.map(v=>v.name),['The alphabet'])
  assert.equal(groupLayers(inner.blocks,sheet,2,6,'Cross pages'),undefined)
  assert.equal(groupLayers(inner.blocks,sheet,2,3,'   '),undefined)
  assert.equal(original[2].groups,undefined)
  assert.equal(joinText(inner.blocks,2),undefined)
  const split=splitText(inner.blocks,3,{from:1,to:1})
  assert.deepEqual(split.insert[1].groups,inner.blocks[3].groups)
})

test('Cross-page layer moves preserve named parts, page titles and matter',()=>{
  const blocks=sample()
  const first=moveLayer(pages(blocks),2,6,true)
  const moved=pages(first.blocks)
  assert.deepEqual(moved.map(p=>p.part),['front','body','body','back'])
  assert.equal(first.blocks[first.index].text,'Letters')
  assert.equal(first.blocks[first.index].print?.pageTitle,undefined)
  assert.equal(moved[2].division,'Type')
  assert.equal(moved[1].title,'Characters')
  assert.equal(moved[1].division,'Type')
  const other=moveLayer(moved,first.index,0,true)
  assert.equal(other.index,0)
  assert.equal(pages(other.blocks)[0].part,'front')
  assert.deepEqual(pages(other.blocks).map(p=>p.part),['front','body','body','back'])
})

test('Portable books and articles round-trip editing groups without exposing names in print',()=>{
  const a=newArticle('UTC','en','book')
  a.title='Workshop'
  const original=sample()
  a.blocks=groupLayers(original,pages(original)[1].body,2,4,'Editorial only').blocks
  a.blocks[2].print.division='Ink <black> & blue'
  const copy=readArticleFile(articleFile(a))
  assert.deepEqual(copy.blocks[2].groups,a.blocks[2].groups)
  assert.equal(copy.blocks[2].print.pageTitle,'Characters')
  const html=designedPages(copy,false)
  assert.doesNotMatch(html,/Editorial only/)
  assert.match(html,/Ink &lt;black&gt; &amp; blue/)
  assert.doesNotMatch(html,/<black>/)
  const article=newArticle('UTC','fr','article')
  article.title='Lettres'
  article.blocks=[create('paragraph','ABC')]
  article.blocks[0].groups=copy.blocks[2].groups
  assert.deepEqual(readArticleFile(articleFile(article)).blocks[0].groups,copy.blocks[2].groups)
  assert.equal(validPrint({division:'A'.repeat(101)}),false)
  assert.equal(validPrint({pageTitle:'Title\n'}),false)
  const group={id:'abc',name:'Contents'}
  assert.equal(validGroups([group,group]),false)
  assert.equal(validGroups([{...group,name:' '}]),false)
  assert.equal(validGroups([{...group,id:'a'.repeat(65)}]),false)
  assert.equal(validGroups(Array.from({length:5},(_,i)=>({...group,id:'id'+i}))),false)
  copy.blocks[2].groups=[group,group]
  assert.throws(()=>articleFile(copy))
})

test('A named part can be renamed or removed for all of its adjacent pages',()=>{
  const original=pages(sample())
  const update={kind:'position',to:1,part:'body',division:'Lettering',title:'Characters',wholePart:true}
  const renamed=pages(arrange(original,1,update,true).blocks)
  assert.deepEqual(renamed.map(p=>p.division),['','Lettering','Lettering',''])
  const removed=pages(arrange(renamed,1,{...update,division:''},true).blocks)
  assert.deepEqual(removed.map(p=>p.division),['','','',''])
  assert.deepEqual(removed.map(p=>p.title),original.map(p=>p.title))
})

test('Moving a sheet in a 200-page book keeps all text, front and back pages and order',()=>{
  const original=[]
  for(let n=1;n<=200;n++){
    if(n>1)original.push(create('pagebreak'))
    const part=n===1?'front':n===200?'back':'body'
    original.push(create('h2','Chapter '+n,{part}),create('h3','Section '+n),create('paragraph','Content '+n))
  }
  const model=pages(original)
  const move={kind:'position',to:199,part:'body',division:'',title:''}
  const moved=arrange(model,75,move,true)
  const after=pages(moved.blocks)
  assert.equal(moved.blocks[moved.index].text,'Chapter 76')
  assert.equal(after.length,200)
  assert.equal(after[0].title,'Chapter 1')
  assert.equal(after[198].title,'Chapter 76')
  assert.equal(after[199].title,'Chapter 200')
  assert.equal(after[198].subheading.block.text,'Section 76')
  assert.equal(new Set(moved.blocks.map(v=>v.id)).size,799)
  const restored=arrange(after,198,{...move,to:75},true)
  assert.deepEqual(restored.blocks.map(v=>v.text),original.map(v=>v.text))
  const first=arrange(model,198,{...move,to:0},true)
  assert.equal(pages(first.blocks)[1].title,'Chapter 199')
})

test('Delete a trailing blank or an interior empty page, then clear the last page safely',()=>{
  const original=[create('paragraph','Keep this'),create('pagebreak'),create('pagebreak')]
  const first=arrange(pages(original),2,{kind:'remove'},true)
  assert.equal(pages(first.blocks).length,2)
  const second=arrange(pages(first.blocks),1,{kind:'remove'},true)
  assert.equal(second.blocks.length,1)
  assert.equal(second.blocks[0].text,'Keep this')
  const clear=arrange(pages(second.blocks),0,{kind:'clear'},true)
  assert.equal(clear.blocks.length,1)
  assert.equal(clear.blocks[0].text,'')
  assert.equal(clear.blocks[0].kind,'paragraph')
  assert.equal(original[0].text,'Keep this')
  const middle=arrange(pages([...original,create('paragraph','End')]),1,{kind:'remove'},false)
  assert.deepEqual(middle.blocks.map(v=>v.text),['Keep this','','End'])
})

test('Adding a leading paragraph retains matter and page labels and keeps a chapter bookmark attached to its heading',()=>{
  const original=sample()
  const chapter=original[2]
  chapter.print.bookmark='Opening'
  const added=splitText(original,2,{from:0,to:0})
  const [lead,heading]=added.insert
  assert.equal(lead.print.pageTitle,'Characters')
  assert.equal(lead.print.division,'Type')
  assert.equal(lead.print.part,'body')
  assert.equal(lead.print.bookmark,undefined)
  assert.equal(heading.print.bookmark,'Opening')
  assert.equal(heading.print.pageTitle,undefined)
  const blocks=original.toSpliced(2,1,...added.insert)
  assert.equal(pages(blocks).length,4)
  assert.equal(pages(blocks)[1].title,'Characters')
})

test('Grouping across part of a folder keeps all of the existing group nested together',()=>{
  const original=sample()
  const inner=groupLayers(original,pages(original)[1].body,2,3,'Letters')
  const outer=groupLayers(inner.blocks,pages(inner.blocks)[1].body,3,4,'Typography')
  const blocks=outer.blocks
  assert.deepEqual(blocks.slice(2,5).map(b=>b.groups.map(g=>g.name)),[
    ['Typography','Letters'],['Typography','Letters'],['Typography']])
  const shifted=moveLayer(pages(blocks),4,3,true)
  assert.deepEqual(shifted.blocks[shifted.index].groups.map(g=>g.name),['Typography','Letters'])
  const clear=editGroup(blocks,pages(blocks)[1].body,3,0,'remove')
  assert.equal(clear.blocks[4].groups,undefined)
  assert.equal(clear.blocks[2].groups[0].name,'Letters')
})

test('Joining an existing named part moves the assigned page next to its siblings',()=>{
  const original=sample()
  original.splice(7,0,create('pagebreak'),create('h2','Other'),create('pagebreak'),create('h2','Moved'))
  const moved=arrange(pages(original),4,{kind:'position',to:4,part:'body',division:'Type',title:'Detail'},true)
  const model=pages(moved.blocks)
  assert.deepEqual(model.map(v=>v.division),['','Type','Type','Type','',''])
  assert.equal(model[3].title,'Detail')
  assert.equal(model[4].title,'Other')
})

test('Editorial folios in the outline and output use Roman front matter and a single Arabic body and back sequence',()=>{
  const front=Array.from({length:14},(_,n)=>[create('h2','Prelim '+n,{part:'front',division:'Invalid division'}),create('pagebreak')]).flat()
  const blocks=[...front,...sample().slice(2)]
  const model=pages(blocks)
  assert.deepEqual(model.map(p=>p.folio),['i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii','xiii','xiv','1','2','3'])
  for(const m of model.filter(p=>p.part!=='body')){
    assert.equal(m.heading,undefined)
    assert.equal(m.subheading,undefined)
    assert.equal(m.division,'')
  }
  assert.equal(arrange(model,0,{kind:'add',heading:'h2',title:'Chapter'},true),undefined)
  const html=designedPages({...newArticle('UTC','en','book'),blocks},false)
  assert.doesNotMatch(html,/Invalid division/)
  assert.match(html,/href="#chapter-1">Characters/)
  assert.match(html,/<span>iv<\/span><a href="#front-7">Prelim 3/)
  assert.match(html,/<span>3<\/span><a href="#back-/)
  assert.equal((html.match(/id="chapter-/g)||[]).length,1)
  const previous=pages(blocks)[14]
  const next=arrange(model,14,{kind:'position',part:'back',division:'Invalid',title:'Glossary',to:20},true)
  assert.equal(pages(next.blocks).at(-1).key,previous.key)
  assert.equal(pages(next.blocks).at(-1).title,'Glossary')
  assert.equal(pages(next.blocks).at(-1).division,'')
})
test('Repositioning an entire part preserves its order and the selected page',()=>{
  const before=sample()
  before.splice(-1,0,create('pagebreak'),create('h2','Ink',{division:'Colour'}))
  const change=arrange(pages(before),2,{kind:'position',part:'body',to:2,wholePart:true,division:'Type',title:'Continued.'},true)
  const after=pages(change.blocks)
  assert.deepEqual(after.map(p=>p.title),['Welcome','Ink','Characters','Continued.','Notes'])
  assert.equal(change.blocks[change.index].id,before[6].id)
})

test('a print range retains original folios and omits preceding material',()=>{
  const blocks=sample()
  const result=designedPages({blocks},false,{first:3,last:3})
  assert.match(result,/Continued/)
  assert.match(result,/class="folio"[^>]*>.*2/)
  assert.doesNotMatch(result,/Welcome|Preface|Letters|Notes|class="sheet"/)
})

test('named groups in front and back matter persist and can carry continuation pages without changing numbering',()=>{
  const original=[
    create('h2','Preface',{part:'front'}),create('paragraph','First page'),create('pagebreak'),
    create('paragraph','Preface continued'),create('h2','Chapter 1',{part:'body'}),
    create('h2','Appendix A',{part:'back'}),create('paragraph','First appendix page'),create('pagebreak'),
    create('paragraph','Appendix continued')
  ]
  const before=pages(original)
  const first=arrange(before,0,{kind:'position',part:'front',division:'',matterGroup:'Preface',title:'Preface',to:0},true)
  let model=pages(first.blocks)
  assert.equal(model[0].division,'Preface')
  const second=arrange(model,1,{kind:'position',part:'front',division:'',matterGroup:'Preface',title:'Continuation',to:1},true)
  model=pages(second.blocks)
  const back=arrange(model,3,{kind:'position',part:'back',division:'',matterGroup:'Appendix A',title:'Appendix A',to:3},true)
  model=pages(back.blocks)
  const continued=arrange(model,4,{kind:'position',part:'back',division:'',matterGroup:'Appendix A',title:'Appendix continued',to:4},true)
  model=pages(continued.blocks)
  assert.deepEqual(model.map(p=>p.division),['Preface','Preface','','Appendix A','Appendix A'])
  assert.deepEqual(model.map(p=>p.folio),before.map(p=>p.folio))
  const rename=arrange(model,4,{kind:'position',part:'back',division:'',matterGroup:'Supporting evidence',title:'Appendix continued',to:3,wholePart:true},true)
  assert.deepEqual(pages(rename.blocks).map(p=>p.division),['Preface','Preface','','Supporting evidence','Supporting evidence'])
  assert.deepEqual(pages(rename.blocks).map(p=>p.folio),before.map(p=>p.folio))
  assert.deepEqual(original.filter(b=>b.kind!=='pagebreak').map(b=>b.text),rename.blocks.filter(b=>b.kind!=='pagebreak').map(b=>b.text))
  const doc={...newArticle('UTC','en','book'),title:'Grouped book',blocks:rename.blocks}
  const restored=readArticleFile(articleFile(doc))
  assert.deepEqual(pages(restored.blocks).map(p=>p.division),['Preface','Preface','','Supporting evidence','Supporting evidence'])
  assert.doesNotMatch(designedPages(restored,false),/Supporting evidence/,'Navigation-only group name is not injected into printed content')
})
