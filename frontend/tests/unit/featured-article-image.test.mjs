import test from 'node:test'
import assert from 'node:assert/strict'
import {featuredLocalArticleImage} from '../../src/features/articles/featuredArticleImage.ts'
const block=(src,featured=false)=>({kind:'image',src,featured})
const local='data:image/png;base64,AA=='
test('derived article preview prefers explicitly featured local photo and never links to external media',()=>{
 const first=block(local),featured=block('data:image/jpeg;base64,AA==',true),remote=block('https://example.test/photo.jpg',true)
 assert.equal(featuredLocalArticleImage({blocks:[first,remote,featured]}),featured)
 assert.equal(featuredLocalArticleImage({blocks:[remote,first]}),first)
 assert.equal(featuredLocalArticleImage({blocks:[remote,{kind:'paragraph',src:local}]}),undefined)
})
