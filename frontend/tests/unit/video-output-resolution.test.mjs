import {test} from 'node:test'
import assert from 'node:assert/strict'
import {outputResolution} from '../../src/features/video/outputResolution.ts'

test('Resolution names refer to exact standard picture dimensions only',()=>{
  assert.equal(outputResolution(1920,1080),'1080p · Full HD')
  assert.equal(outputResolution(1280,720),'720p · HD')
  assert.equal(outputResolution(3840,2160),'2160p · 4K UHD')
  for(const [w,h] of [[1080,1920],[1080,1080],[1600,1080],[960,540]])assert.equal(outputResolution(w,h),`${w} × ${h} px`)
})
