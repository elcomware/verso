import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {maisonOraArtwork} from '../../src/features/brand/maisonOraArtwork.ts'
import {logoOnSurface,validLogoRoles} from '../../src/features/brand/logoRoles.ts'
const expected={
 primary:['1891cd401f3c49e1dafd11aca391a0d024fb23168a532c0ca3427b45d2b3bda3',399,227],
 reversed:['57aac837ad6378ac482042b9e56e024478ceb49bef033f8f426a6e28c26d2c3d',399,227],
 monogram:['a4473f943a34418765dd760f4fe3c69dea5099ab411bf7bc00c4151156fb12db',186,232],
 monochrome:['64b5be153fe67fa5247b97f11a24639a4015379fe763d00c72edcfda4036f10f',399,227],
}
test('Maison Ora demo contains four distinct, bounded, exact stored native PNGs',()=>{
 assert.equal(new Set(Object.values(maisonOraArtwork)).size,4)
 for(const [role,src] of Object.entries(maisonOraArtwork)){
  assert.ok(src.startsWith('data:image/png;base64,')&&src.length<600000)
  const png=Buffer.from(src.split(',')[1],'base64')
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  const [hash,w,h]=expected[role]
  assert.equal(createHash('sha256').update(png).digest('hex'),hash)
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[w,h])
  assert.ok(w<=640&&h<=640)
 }
 const kit={brand:{logo:maisonOraArtwork.primary},variations:[maisonOraArtwork.reversed,maisonOraArtwork.monogram],monochrome:maisonOraArtwork.monochrome,primarySurface:'dark'}
 assert.ok(validLogoRoles(kit))
 assert.equal(logoOnSurface(kit,'dark').src,maisonOraArtwork.primary)
 assert.equal(logoOnSurface(kit,'light').src,maisonOraArtwork.reversed)
 assert.equal(logoOnSurface(kit,'light','monochrome').src,maisonOraArtwork.monochrome)
})
