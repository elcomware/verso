import assert from 'node:assert/strict'
import test from 'node:test'
import { logoRoles, logoArtwork, logoOnSurface, validLogoRoles, putLogoArtwork, roleSurface, surfaceOf, roleBackdrop, promoteAccent } from '../../src/features/brand/logoRoles.ts'
const png=v=>'data:image/png;base64,'+v
const kit={brand:{logo:png('AAAA')},variations:[png('BBBB'),png('CCCC')],monochrome:png('DDDD')}
test('Legacy primary dark mapping remains explicit; authored light mapping changes exact source selection without substitution',()=>{
 assert.deepEqual(logoRoles,['primary','reversed','monogram','monochrome'])
 assert.deepEqual(logoOnSurface(kit,'dark'),{role:'primary',src:png('AAAA')})
 assert.deepEqual(logoOnSurface(kit,'light'),{role:'reversed',src:png('BBBB')})
 assert.deepEqual(logoOnSurface({...kit,primarySurface:'light'},'light'),{role:'primary',src:png('AAAA')})
 assert.deepEqual(logoOnSurface({...kit,primarySurface:'light'},'dark'),{role:'reversed',src:png('BBBB')})
 assert.deepEqual(logoOnSurface({...kit,variations:['',png('CCCC')]},'light'),{role:'reversed',src:''})
 assert.equal(logoOnSurface(kit,'dark','monochrome').src,png('DDDD'))
 assert.equal(logoOnSurface(kit,'light','monogram').src,png('CCCC'))
 assert.equal(roleSurface({...kit,primarySurface:'light'},'reversed'),'dark')
})
test('Separate roles validate and edit without mutating other variants or accepting network data',()=>{
 assert.ok(validLogoRoles(kit))
 const changed=putLogoArtwork(kit,'monochrome',png('EEEE'))
 assert.deepEqual(changed,{monochrome:png('EEEE')})
 assert.equal(logoArtwork(kit,'monochrome'),png('DDDD'))
 assert.deepEqual(putLogoArtwork(kit,'reversed',''),{variations:['',png('CCCC')]})
 assert.deepEqual(putLogoArtwork(kit,'primary',png('EEEE')),{brand:{logo:png('EEEE')}})
 assert.ok(!validLogoRoles({...kit,primarySurface:'auto'}))
 assert.ok(!validLogoRoles({...kit,monochrome:'https://example.com/logo.png'}))
 assert.ok(!validLogoRoles({...kit,variations:[png('BBBB')]}))
})
test('Promote existing supporting colour to accent without discarding former authored colour',()=>{
 const colors=[{name:'Ink',hex:'#111111',role:'ink'},{name:'Accent',hex:'#AA0000',role:'accent'},{name:'Sand',hex:'#EECC99'},{name:'Paper',hex:'#EEEEEE',role:'paper'}]
 assert.deepEqual(promoteAccent(colors,2),[colors[0],{name:'Accent',hex:'#AA0000'},{...colors[2],role:'accent'},colors[3]])
 assert.equal(promoteAccent(colors,0),undefined)
 assert.equal(promoteAccent(colors,1),undefined)
})

test('Actual luminance determines surface even if palette roles are reversed',()=>{
 assert.equal(surfaceOf('#FFFFFF'),'light');assert.equal(surfaceOf('#000000'),'dark')
 assert.equal(roleBackdrop({ink:'#FFFFFF',paper:'#000000'},'light'),'#FFFFFF')
 assert.equal(roleBackdrop({ink:'#000000',paper:'#111111'},'light'),'#FAF9F6')
 assert.equal(surfaceOf('#123'),undefined)
})
