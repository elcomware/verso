import test from 'node:test'
import assert from 'node:assert/strict'
import { photoRatioPatch, photoRatios } from '../../src/features/canvas/photoRatios.ts'
import { validLayers } from '../../src/features/layers/layers.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b)
const base = { id: 'image', kind: 'image', photo:'data:image/jpeg;base64,QQ==', mask:'ellipse',
  cropX:.9, cropY:.1, zoom:1.3, trim:{left:.05, right:0, top:0, bottom:.3}, flipX:true, angle:33 }

test('all presets resize the visible frame in pixels, keeping photo state and page bounds', () => {
  for (const [w,h] of [[1080,1080],[1080,1920],[1920,1080],[1080,1350]]) {
    for (const [a,b] of [...photoRatios,[323,271]]) {
      for (const item of [
        {x:0,y:0,w,h}, {x:w*.95,y:h*.5,w:w*.05,h:h*.5}, {x:0,y:0,w:.01*w,h:.001*h},
      ]) {
        const next = photoRatioPatch(item, {w,h}, a/b)
        assert.deepEqual(Object.keys(next).sort(), ['h','w','x','y'])
        assert.ok(next.x + next.w <= 1 && next.y + next.h <= 1)
        assert.ok(validLayers({layers:[{...base, ...next}]}))
        near(next.w*w/(next.h*h), a/b)
      }
    }
  }
})

test('alternating portrait and landscape preserves centre and longest side where there is room', () => {
  const scene = {w:1080, h:1350}
  let item = {x:300, y:360, w:480, h:360}
  for (const [a,b] of [...photoRatios, [4,3]]) {
    const next = photoRatioPatch(item, scene, a/b)
    item = {x:next.x*scene.w, y:next.y*scene.h, w:next.w*scene.w, h:next.h*scene.h}
    near(item.x + item.w/2, 540)
    near(item.y + item.h/2, 540)
    near(Math.max(item.w, item.h),480)
  }
  near(item.w,480)
  near(item.h,360)
})

test('unavailable and unrepresentable source proportions cannot write an invalid frame', () => {
  for (const ratio of [0, -1, Infinity, NaN, 10000, .000001])
    assert.equal(photoRatioPatch({x:0,y:0,w:20,h:20}, {w:1080,h:1350}, ratio), undefined)
})
