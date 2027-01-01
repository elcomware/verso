import test from 'node:test'
import assert from 'node:assert/strict'
import {previewDeviceKeys,webPreviewWidths} from '../../src/features/publishing/previewDevices.ts'

test('Four distinct real presentation profiles, with a single phone',()=>{
  assert.deepEqual(previewDeviceKeys,['desktop','laptop','tablet','mobile'])
  assert.deepEqual(previewDeviceKeys.map(key=>webPreviewWidths[key]),[1200,1024,768,390])
})
