import test from 'node:test'
import assert from 'node:assert/strict'
import {alphaContours} from '../../src/features/animation/glyphContour.ts'
import {strokeTo} from '../../src/features/animation/strokeMeasure.ts'

function sample(rows,scale=1,left=0,top=0){
  const pixels=new Uint8ClampedArray(rows.length*rows[0].length*4)
  Array.from(rows.join('')).forEach((c,i)=>pixels[i*4+3]=c==='#'?255:0)
  return alphaContours(pixels,rows[0].length,rows.length,scale,left,top)
}

test('letter contours preserve counters, accents and separated marks',()=>{
  const letter=sample([
    '.........',
    '....##...',
    '.........',
    '..#####..',
    '..#...#..',
    '..#...#..',
    '..#####..',
    '.........',
  ])
  assert.equal(letter.length,3)
  assert.ok(letter[0].length>letter[1].length&&letter[1].length>letter[2].length)
  for(const path of letter){
    assert.deepEqual(path.points[0],path.points.at(-1))
    assert.deepEqual(strokeTo(undefined,path,Infinity,false),path.points.at(-1))
    assert.ok(path.length>0)
  }
  assert.deepEqual(sample(['...','...','...']),[])
})

test('touching diagonal pixels stay disconnected and coordinates map to the local run baseline',()=>{
  const rows=['.....','.#...','..#..','.....']
  assert.equal(sample(rows).length,2)
  const a=sample(rows,2,4,7)
  assert.equal(a.length,2)
  assert.deepEqual(a[0].points[0],{x:1/2-4,y:1.5/2-7})
  assert.equal(sample(['.....','..#..','.#...','.....']).length,2)
  assert.ok(Math.abs(a[0].length*2-sample(rows)[0].length)<1e-6)
})

test('holes and outline segments have no loose endpoints for nested and narrow strokes',()=>{
  for(let n=0;n<512;n++){
    const rows=['.....']
    for(let y=0;y<3;y++){
      let row='.'
      for(let x=0;x<3;x++)row+=(n&(1<<(3*y+x)))?'#':'.'
      rows.push(row+'.')
    }
    rows.push('.....')
    for(const path of sample(rows)){
      assert.deepEqual(path.points[0],path.points.at(-1))
      assert.ok(path.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))
    }
  }
})
