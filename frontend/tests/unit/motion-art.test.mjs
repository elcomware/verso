import test from 'node:test'
import assert from 'node:assert/strict'
import { importStrokes, strokeFileLimit } from '../../src/features/animation/importStrokes.ts'
import { appendMaskPath } from '../../src/features/animation/maskStroke.ts'
import { validMotionPath } from '../../src/features/animation/motionPath.ts'
import { validObjectMotion } from '../../src/features/animation/objectMotion.ts'

test('motion import normalises viewBox, nested transforms, relative paths and implicit segments in document order',()=>{
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 100 200">
      <!-- Geometry only -->
      <title>Arrows</title>
      <g transform="translate(10 20) scale(2)">
        <path d="m1,2 4 5 h5 v3z" />
        <path d='M 10 20H20V40' transform='rotate(90,20,20)'></path>
      </g>
      <path transform="matrix(1 0 0 1 10 20)" d="M 0 0q 10 10 20 20t30,30" />
    </svg>`
  const paths=importStrokes(svg)
  assert.deepEqual(paths,['M20 20 L100 70 L200 70 L200 100 Z','M400 100 L400 200 L0 200','M0 0 Q100 50 200 100 T500 250'])
  assert.ok(validObjectMotion({paths},'element'))
})

test('motion import keeps curves and reverses reflected arc sweep without flattening the source image',()=>{
  const svg=`<svg width="100px" height="100px">
    <path d="M0 20c10 15 20 15 30 0s20-15 30 0"/>
    <path transform="translate(100) scale(-1 1)" d="M5 10a10 5 0 0 1 10 10"/>
    <path transform="skewX(45)" d="M0 0 L1e1 20" />
  </svg>`
  assert.deepEqual(importStrokes(svg),[
    'M0 200 C100 350 200 350 300 200 S500 50 600 200',
    'M950 100 A100 50 0 0 0 850 200',
    'M0 0 L300 200',
  ])
})

test('unsupported markup or bad geometry cannot return a partial import',()=>{
  const ok='<path d="M0 0L10 10"/>'
  for(const item of ['<image href="photo.jpg"/>','<script/>','<path onload="void" d="M0 0L10 10"/>',
    '<path d="M0 0L50 50"/>','<path d="M0 0LZ"/>','<defs/>','<use/>','<g transform="unknown(5)"/>',
    '<path d="M2 2"/>','<g>','<path d="M0 0 L9000A"/>',ok.repeat(256)]) {
    assert.throws(()=>importStrokes('<svg viewBox="0 0 10 10">'+ok+item+'</svg>'))
  }
  assert.throws(()=>importStrokes('<svg>'+ok+'</svg>'))
  assert.throws(()=>importStrokes(' '.repeat(strokeFileLimit+1)))
})

test('freehand mask strokes retain corners, append clean subpaths, and refuse invalid or overfull paths',()=>{
  const line=Array.from({length:1001},(_,i)=>({x:i,y:i}))
  const first=appendMaskPath('',line)
  assert.equal(first,'M0 0 L1000 1000')
  const next=appendMaskPath(first,[{x:100,y:100},{x:100,y:500},{x:500,y:500}])
  assert.equal(next,first+' M100 100 L100 500 L500 500')
  assert.ok(validMotionPath(next))
  assert.ok(validObjectMotion({revealMaskPath:next},'image'))
  assert.equal(appendMaskPath(first,[{x:0,y:0}]),undefined)
  assert.equal(appendMaskPath('M1 1'+' L2 2'.repeat(511),line),undefined)
  assert.equal(appendMaskPath(first,[{x:0,y:0},{x:1111,y:54}]),undefined)
})
