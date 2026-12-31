// Test-only account process management. Production URLs and user data are never inherited.
import { googleHost, registerInstallation } from './google-fixture.mjs'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))
export const home = await mkdtemp(join(tmpdir(), 'studio-accounts-'))
export const children = []
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('STUDIO_')))
export function build(name, ...args) {
  if (process.env.STUDIO_WORKSPACE_BINS)
    return join(process.env.STUDIO_WORKSPACE_BINS, name === 'studio' ? 'verso-server' : name)
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', [...(name === 'accounts' ? ['test', '-c'] : ['build']), '-o', bin, ...args], { cwd: root, env: clean })
  return bin
}

export async function launch(bin, name, origin, ownerID = '', reuse = '', devices = 0) {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = reuse || String(socket.address().port)
  await new Promise((resolve) => socket.close(resolve))
  const host = '127.0.0.1:' + port
  const url = 'http://' + host
  registerInstallation(url, origin)
  const env = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : {
        ...googleHost,
        STUDIO_ACCOUNTS_PLAN_OWNER_ID: ownerID,
        STUDIO_ACCOUNTS_OFFER_DRAFTS: ownerID ? join(root, 'docs/freemius-drafts.json') : '',
        STUDIO_ACCOUNTS_PRIVATE_ARCHIVE: process.env.STUDIO_TEST_PRIVATE_ARCHIVE || '',
      }
  const listener = origin
    ? ['-port', port]
    : ['-listen', host, ...(devices ? ['-devices', String(devices)] : []), ...(name === 'central' ? ['-project-sync'] : [])]
  const server = spawn(bin, ['-data', join(home, name), ...listener], {
    env: { ...clean, ...env },
    stdio: 'inherit',
  })
  children.push(server)
  for (let n = 0; n < 100 && server.exitCode === null; n++) {
    const response = await fetch(url + '/').catch(() => null)
    if (response) return url
    await pause(50)
  }
  throw Error('Could not start the ' + name + ' process.')
}

export async function stopServers(servers){
  await Promise.all(
    servers.map(async (server) => {
      if (server.exitCode !== null || server.signalCode !== null) return
      const stopped = once(server, 'exit')
      server.kill('SIGINT')
      await stopped
    }),
  )
}
