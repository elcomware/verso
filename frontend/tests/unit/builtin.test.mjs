import test from 'node:test'
import assert from 'node:assert/strict'
import { bundled } from '../../tooling/builtin.mjs'
test('only mapped static assets ship at legacy URLs', () => {
  const files = bundled()
  assert.equal(files.size,49)
  const licensedCurated=[
    ['CinzelDecorative_400Regular','cinzeldecorative'],['GreatVibes_400Regular','greatvibes'],
    ['Parisienne_400Regular','parisienne'],['Prata_400Regular','prata'],
    ['Marcellus_400Regular','marcellus'],['DMSerifDisplay_400Regular','dmserifdisplay'],
    ['BebasNeue_400Regular','bebasneue'],['Unbounded_Variable','unbounded'],
    ['BricolageGrotesque_Variable','bricolagegrotesque']]
  for(const [file,slug] of licensedCurated){
    assert.ok(files.has('fonts/'+file+'.ttf'))
    assert.match(files.get('fonts/'+slug+'-OFL.txt').toString(),/SIL OPEN FONT LICENSE/i)
  }
  assert.ok(files.has('studio/hero.jpg'))
  assert.ok(files.has('fonts/Inter_400Regular.ttf'))
  assert.ok(![...files.keys()].some(k=>/mp3|glb|local/.test(k)))
})

import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stagePublic } from '../../tooling/builtin.mjs'

test('copy staging and a development link materialise identical public files', t => {
  const root = mkdtempSync(join(tmpdir(), 'verso-stage-'))
  const cwd = process.cwd()
  try {
    mkdirSync(join(root, 'node_modules'))
    cpSync(fileURLToPath(new URL('../../public/', import.meta.url)), join(root, 'public'), {
      recursive: true, filter: name => !name.endsWith('/assets'),
    })
    process.chdir(root)
    const resources = bundled()
    const snapshot = dir => readdirSync(dir, {recursive:true,withFileTypes:true})
      .filter(entry=>!entry.isDirectory()).map(entry=>{
        assert.ok(entry.isFile())
        return [entry.name,readFileSync(join(entry.parentPath,entry.name))]
      }).sort(([a],[b])=>a.localeCompare(b))
    const fallback = snapshot(stagePublic(resources))
    assert.equal(fallback.length,53)
    try {
      symlinkSync(fileURLToPath(new URL('../../../assets/builtin/',import.meta.url)), 'public/assets','dir')
    } catch (error) {
      if (error.code==='EPERM') return t.skip('Host does not permit directory symlinks')
      throw error
    }
    assert.deepEqual(snapshot(stagePublic(resources)),fallback)
  } finally {
    process.chdir(cwd)
    rmSync(root,{recursive:true,force:true})
  }
})
