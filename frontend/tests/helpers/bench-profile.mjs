// EW-041. Use packaging/checks/acceptance.sh to supply a disposable local host.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { availableParallelism, arch, platform, release } from 'node:os'
import { chromium } from 'playwright'

export const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/performance'
const layout = process.env.STUDIO_BENCH_LAYOUT || 'laptop'
assert.ok(['phone', 'laptop'].includes(layout))
export const phone = layout === 'phone'
const viewport = phone ? { width: 360, height: 806 } : { width: 1440, height: 950 }
const deviceScaleFactor = phone ? 2 : 1
// Optional slow processor simulation, such as 4 for a quarter of the speed.
const cpuSlowdown = Number(process.env.STUDIO_BENCH_CPU || 1)
assert.ok(cpuSlowdown >= 1 && cpuSlowdown <= 20)
const args = ['--disable-gpu', '--disable-accelerated-video-encode']

export const rounded = (n) => Math.round(n * 10) / 10
export const p95 = (values) => values.slice().sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]
export const waitFrames = (page) => page.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

export async function measure(run) {
  const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined, args })
  try {
    const page = await browser.newPage({
      viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor, acceptDownloads: true,
      serviceWorkers: 'block',
    })
    if (cpuSlowdown > 1) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuSlowdown })
    }
    const errors = []
    page.setDefaultTimeout(25000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) => r.request().url().startsWith(url + '/') ? r.continue() : r.abort())
    const result = await run(page, browser)
    assert.deepEqual(errors, [])
    return result
  } finally {
    await browser.close()
  }
}

// Only this headless Chromium instance. The RSS sum counts shared pages more than once.
export async function rss(browser) {
  if (platform() !== 'linux') return null
  const cdp = await browser.newBrowserCDPSession()
  try {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
    let total = 0, renderers = 0
    let pss = 0, privateKB = 0, complete = true
    for (const { type, id } of processInfo) {
      try {
        const status = await readFile('/proc/' + id + '/status', 'utf8')
        const kb = Number(status.match(/^VmRSS:\s+(\d+) kB/m)?.[1] || 0)
        total += kb
        if (type === 'renderer') renderers += kb
      } catch (err) {
        if (err.code !== 'ENOENT') throw err
        continue
      }
      // Some kernels disallow smaps_rollup. Never report partial totals as
      // zeros, and leave the original VmRSS budget measurement unchanged.
      try {
        const rollup = await readFile('/proc/' + id + '/smaps_rollup', 'utf8')
        const share = Number(rollup.match(/^Pss:\s+(\d+) kB/m)?.[1])
        const clean = Number(rollup.match(/^Private_Clean:\s+(\d+) kB/m)?.[1])
        const dirty = Number(rollup.match(/^Private_Dirty:\s+(\d+) kB/m)?.[1])
        if (!Number.isFinite(share + clean + dirty)) complete = false
        pss += share
        privateKB += clean + dirty
      } catch (err) {
        if (!['ENOENT', 'ESRCH', 'EACCES', 'EPERM'].includes(err.code)) throw err
        complete = false
      }
    }
    assert.ok(renderers, 'No Chromium renderer RSS measurements')
    return {
      browserMB: rounded(total * 1024 / 1e6), renderersMB: rounded(renderers * 1024 / 1e6),
      pssMB: complete ? rounded(pss * 1024 / 1e6) : null,
      privateMB: complete ? rounded(privateKB * 1024 / 1e6) : null,
    }
  } finally {
    await cdp.detach()
  }
}

export async function write(name, result) {
  const report = {
    layout, cpuSlowdown, viewport, deviceScaleFactor, browser: result.browser, args,
    platform: platform(), osRelease: release(), arch: arch(), parallelism: availableParallelism(),
    ...result,
  }
  await mkdir(out, { recursive: true })
  await writeFile(out + '/' + name + '-' + layout + '.json', JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report))
}
