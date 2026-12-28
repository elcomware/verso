// EW-041. Complement the replacement benchmark with continuous input in Write and Design.
import assert from 'node:assert/strict'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { measure, p95, rounded, url, waitFrames } from '../helpers/bench-profile.mjs'

await measure(async page => {
  const project = createProject()
  const sheet = blankPage()
  sheet.en.title = 'A'
  sheet.layers = [{ id:'title', kind:'text', field:'title', x:.1, y:.1, w:.8, size:44 }]
  project.pages = [sheet]
  const api = url + '/api/projects'
  assert.deepEqual(await (await page.request.get(api)).json(), [], 'Use a disposable host')
  assert.ok((await page.request.put(api + '/' + project.id, { data:project })).ok())
  await page.goto(url + '/#canvas')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const title = page.locator('[data-layer="title"]')
  const stage = name => page.locator('.sv-modes button[data-stage=' + name + ']').click()
  const write = page.locator('.sv-field[data-field=title] .sv-copy').first()
  const design = page.locator('.direct-copy')
  const press = key => page.keyboard.press(key)
  const cdp = await page.context().newCDPSession(page)
  let value = 'A'

  for (const [label, field, addition] of [
    ['Design', design, ' guide for every reader.'],
    ['Write', write, ' À chaque étape, écrivez.'],
  ]) {
    if (label === 'Design') await title.press('Enter')
    else await stage('write')
    await field.focus()
    assert.equal(await field.textContent(), value)
    await press('Control+End')
    await waitFrames(page)
    await field.evaluate(el => {
      window.samples = []
      window.initialSpan = el.querySelector('span')
      el.addEventListener('beforeinput', () => {
        const begin = performance.now()
        window.drawn = new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
          window.samples.push(performance.now() - begin)
          resolve()
        })))
      })
    })
    for (const char of addition) {
      await page.keyboard.insertText(char)
      await page.evaluate(() => window.drawn)
      value += char
      assert.equal(await field.textContent(), value)
    }
    const stats = await field.evaluate(el => ({
      samples:window.samples, retained:!!window.initialSpan && window.initialSpan === el.querySelector('span'),
      focused:document.activeElement === el && getSelection().isCollapsed,
    }))
    assert.equal(stats.samples.length, addition.length)
    assert.ok(stats.focused)
    assert.ok(stats.retained, label + ' should keep its single styled span during native typing')
    console.log(label, stats.samples.length, 'inputs, p95 to two frames', rounded(p95(stats.samples)), 'ms, original span retained', stats.retained)
    // Insert a composed accent in the middle, select and remove it.
    await press('Control+Home')
    await press('ArrowRight')
    await cdp.send('Input.imeSetComposition', { text:'e', selectionStart:1, selectionEnd:1 })
    await cdp.send('Input.insertText', { text:'é' })
    assert.equal(await field.textContent(), value.slice(0,1) + 'é' + value.slice(1))
    await press('Shift+ArrowLeft')
    assert.equal(await page.evaluate(() => getSelection().toString()), 'é')
    await press('Backspace')
    assert.equal(await field.textContent(), value)
    if (label === 'Design') {
      const pixels = await page.locator('.pe-board canvas').first().evaluate(el => [el.width, el.height])
      assert.ok(pixels[0] > 0 && pixels[0] < 1080 && pixels[1] < 1350)
      await press('Control+Enter')
      await page.locator('.pe-board canvas[width="1080"][height="1350"]').first().waitFor()
    }
  }

  await press('Control+End')
  await press('Enter')
  await page.keyboard.insertText('Deuxième ligne')
  value += '\nDeuxième ligne'
  assert.equal(await write.textContent(), value)
  await stage('design')
  await title.press('Enter')
  assert.equal(await design.textContent(), value)
  await press('Control+a')
  await page.keyboard.type('Testing keyboard input')
  assert.equal(await design.textContent(), 'Testing keyboard input')
  await press('Escape')
  await stage('write')
  assert.equal(await write.textContent(), value)
  console.log('Continuous typing, IME, selection, line break, stage handoff and cancellation passed.')
})
