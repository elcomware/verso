import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {bookStructure,validPrint,defaultLayout} from '../../src/features/articles/bookDesign.ts'
import {sheetsOf} from '../../src/features/articles/documentPages.ts'
import {designedPages,bookStyles} from '../../src/features/articles/bookPages.ts'
import {newArticle,articleFile,readArticleFile} from '../../src/features/articles/articlePlan.ts'
const src='data:image/jpeg;base64,'+(await readFile(new URL('../../../assets/builtin/images/studio/arch.jpg',import.meta.url))).toString('base64')
const photo={id:'photo',kind:'image',text:'',src,alt:'Courtyard',caption:'A garden',print:{photoPage:true}}
const heading={id:'chapter',kind:'h2',text:'Making shade'},paragraph={id:'para',kind:'paragraph',text:'Start with light.'}
test('a real full-page photo occupies its own editorial sheet without extra blank pages',()=>{
 const before={id:'intro',kind:'paragraph',text:'Introduction'},br={id:'break',kind:'pagebreak',text:''}
 const book=newArticle('UTC','en','book');book.blocks=[before,photo,br,heading,paragraph]
 const lines=bookStructure(book.blocks,false,book.layout)
 assert.ok(validPrint(photo.print))
 assert.deepEqual(lines.map(l=>l.sheet),[1,2,2,3,3])
 assert.deepEqual(sheetsOf(book.blocks,lines).map(sheet=>sheet.map(s=>s.block.id)),[['intro'],['photo','break'],['chapter','para']])
 const markup=designedPages(book,false)
 assert.match(markup,/class="book-photo-page"/)
 assert.ok(markup.includes(src))
 assert.match(bookStyles(book.layout||defaultLayout),/@page photo/)
 const copy=readArticleFile(articleFile(book))
 assert.equal(copy.blocks.find(b=>b.kind==='image').print.photoPage,true)
 assert.equal(copy.blocks.find(b=>b.kind==='image').src,src)
 book.blocks=[{...heading,print:{photoPage:true}}]
 assert.throws(()=>articleFile(book))
})
