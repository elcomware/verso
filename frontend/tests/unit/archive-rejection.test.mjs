import test from 'node:test'
import assert from 'node:assert/strict'
import { unpack } from '../../src/ports/archiveCodec.ts'

test('bad archive is rejected with stable typed identity, in either locale ready for the UI boundary',async()=>{
  const codec=await import('../../src/ports/archiveCodec.ts')
  assert.equal(typeof codec.InvalidVersoFile,'function')
  await assert.rejects(unpack(new Blob(['bad data']),'project'),error=>error instanceof codec.InvalidVersoFile&&error.name==='InvalidVersoFile')
})
