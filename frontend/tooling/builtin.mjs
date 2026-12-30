import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, readFileSync, lstatSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = fileURLToPath(new URL('../../assets/', import.meta.url))
export function bundled() {
  const { schema, resources } = JSON.parse(readFileSync(resolve(root,'builtin/manifest.json')))
  if (schema !== 1) throw Error('Unknown built-in schema')
  const ids = new Set(), files = new Map(), registered = new Set()
  for (const {id,file,sha256,url} of resources) {
    const path = resolve(root,file)
    if (!/^(builtin|licenses)\/(?:[\w-]+\/)*[\w-]+\.(jpg|webp|mp3|mp4|json|srt|ttf|txt)$/.test(file) ||
      registered.has(file) || ids.has(id) || !lstatSync(path).isFile() || realpathSync(path) !== path)
      throw Error('Invalid built-in: '+id)
    ids.add(id)
    registered.add(file)
    const bytes = readFileSync(path)
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Changed built-in: '+id)
    if (!url) continue // Lazy modules retain their original feature and plan gates.
    if (!/^(studio\/[\w-]+\.jpg|fonts\/[\w-]+\.(ttf|txt))$/.test(url) || files.has(url))
      throw Error('Invalid public asset: '+id)
    files.set(url,bytes)
  }
  // Vite glob imports must not pick up a stray file, even in development.
  function inspect(folder) {
    for (const entry of readdirSync(resolve(root,folder),{withFileTypes:true})) {
      const name=folder+'/'+entry.name
      if (entry.isDirectory()) inspect(name)
      else if (name!=='builtin/manifest.json' && !registered.has(name))
        throw Error('Unregistered built-in: '+name)
    }
  }
  inspect('builtin')
  return files
}
// A unique staging directory keeps concurrent builds isolated. Never traverse
// public/assets (which may be a development symlink) or the private intake.
export function stagePublic(files) {
  const dir = mkdtempSync(resolve('node_modules/.verso-public-'))
  process.once('exit', () => rmSync(dir,{recursive:true,force:true}))
  for (const name of ['icon.png','provider-notices.txt','verso.svg','verso-inverse.svg'])
    writeFileSync(resolve(dir,name),readFileSync(resolve('public',name)))
  for (const [name,bytes] of files) {
    const dest=resolve(dir,name)
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,bytes)
  }
  return dir
}
