import test from 'node:test'
import assert from 'node:assert/strict'
import { createRecentFonts } from '../../src/features/typography/recentFonts.ts'

const storage = () => {
  const data = new Map()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key,value) => data.set(key,value),
  }
}

test('Confirmed fonts are deduplicated, bounded and restored per workspace', () => {
  const disk=storage()
  const fonts=createRecentFonts(() => disk)
  fonts.open('a')
  assert.deepEqual(fonts.list(),[])
  for(const face of ['Inter','DM','Montserrat','Manrope','Caveat','SpaceGrotesk','Narrow','Inter'])fonts.remember(face)
  assert.deepEqual(fonts.list(),['Inter','Narrow','SpaceGrotesk','Caveat','Manrope','Montserrat'])
  fonts.open('b')
  assert.deepEqual(fonts.list(),[])
  fonts.remember('Fraunces')
  fonts.open('a')
  assert.deepEqual(fonts.list(),['Inter','Narrow','SpaceGrotesk','Caveat','Manrope','Montserrat'])
  const reopened=createRecentFonts(() => disk)
  reopened.open('b')
  assert.deepEqual(reopened.list(),['Fraunces'])
})
test('Corrupt history and missing storage never disrupt valid font selection', () => {
  const disk=storage()
  disk.setItem('a.recent-fonts', JSON.stringify(['Inter','Inter','not-a-face',null,'DM']))
  const fonts=createRecentFonts(() => disk)
  fonts.open('a')
  assert.deepEqual(fonts.list(),['Inter','DM'])
  fonts.remember('not-a-face')
  assert.deepEqual(fonts.list(),['Inter','DM'])
  const offline=createRecentFonts(() => { throw Error('Unavailable') })
  offline.open('a')
  offline.remember('Caveat')
  assert.deepEqual(offline.list(),['Caveat'])
  offline.open('b')
  assert.deepEqual(offline.list(),[])
})

test('Quick picker only shows recents until browsing or searching, and never strands an empty library',async()=>{
  const {fontLibraryMode}=await import('../../src/features/typography/recentFonts.ts')
  assert.equal(fontLibraryMode(3,'',false),'recent')
  assert.equal(fontLibraryMode(0,'',false),'library')
  assert.equal(fontLibraryMode(3,'  ',false),'recent')
  assert.equal(fontLibraryMode(3,'Lomé',false),'library')
  assert.equal(fontLibraryMode(3,'',true),'library')
})
