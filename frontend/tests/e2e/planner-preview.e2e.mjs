// A preview is local. No network sign-ins, scheduled jobs or social actions.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { measure, url, waitFrames } from '../helpers/bench-profile.mjs'

const out = process.env.STUDIO_RESULTS || 'test-results/planner-preview'
await mkdir(out, { recursive: true })

await measure(async page => {
  page.setDefaultTimeout(7000)
  const planner = page.locator('.ew-planner')
  const post = planner.locator('.sv-social')
  const copy = post.locator('.sv-social-copy')
  const shared = planner.locator('.ep-options > .ep-label textarea')
  const select = planner.getByLabel('Preview destination')
  const photo = post.locator('.ep-poster img')
  const click = (name, root = planner) => root.getByRole('button', { name, exact: true }).click()
  const shot = name => page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' })
  const submitted = []
  page.on('request', request => {
    if (request.url().startsWith(url + '/api/deliveries') && request.method() !== 'GET') submitted.push(request.url())
  })
  await page.goto(url + '/?start=post#canvas')
  await click('Project options', page)
  await click('Schedule post', page)
  await photo.waitFor()
  const original = await photo.getAttribute('src')
  assert.match(original, /^data:image\/jpeg/)
  await select.selectOption('instagram')
  assert.equal(await post.getAttribute('data-network'), 'instagram')
  assert.equal(await planner.locator('.ep-primary').isDisabled(), true)
  assert.equal(await planner.locator('.ep-channels [aria-pressed=true]').count(), 0)
  await shared.fill('Courtyard gathering #Lomé')
  await copy.getByText('#Lomé').waitFor()
  await click('LinkedIn')
  assert.equal(await select.count(),0,'No redundant picker when preview has a single destination')
  await planner.getByText('Preview: LinkedIn',{exact:true}).waitFor()
  assert.equal(await post.getAttribute('data-network'), 'linkedin')
  await shared.selectText()
  await click('Bold')
  assert.equal(await copy.locator('strong').count(),0)
  assert.equal(await copy.innerText(),'Courtyard gathering #Lomé')
  assert.equal(await planner.locator('.cap-manual strong').last().innerText(), 'Courtyard gathering #Lomé')
  await click('Facebook')
  await planner.getByLabel('Custom post for Facebook').check()
  const custom = planner.getByRole('textbox', { name: 'Caption for Facebook', exact: true })
  await custom.fill('Our open house')
  const source = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 500
    const context = canvas.getContext('2d')
    context.fillStyle = '#19685e'
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL()
  })
  await planner.getByLabel('Image for Facebook').setInputFiles({
    name: 'garden.png', mimeType: 'image/png', buffer: Buffer.from(source.split(',')[1], 'base64'),
  })
  await planner.getByText('Use original image').waitFor()
  await planner.getByLabel('Alt text for Facebook').fill('Green garden')
  assert.equal(await photo.getAttribute('src'), source)
  assert.equal(await photo.getAttribute('alt'), 'Green garden')
  assert.equal(await copy.innerText(), 'Our open house')
  assert.equal(await copy.locator('strong').count(), 0)
  await select.selectOption('linkedin')
  assert.equal(await photo.getAttribute('src'), original)
  assert.equal(await copy.locator('strong').count(),0)
  assert.equal(await copy.innerText(),'Courtyard gathering #Lomé')
  assert.equal(await planner.locator('.cap-manual strong').last().innerText(), 'Courtyard gathering #Lomé')
  await select.selectOption('facebook')
  await click('Edit caption')
  assert.ok(await custom.evaluate(node => node === document.activeElement))
  await planner.getByLabel('Require named approval before delivery').check()
  await planner.getByLabel('Audience').selectOption('limited')
  await post.getByText(/Limited/).waitFor()
  await click('Connected accounts')
  const accounts = page.locator('dialog.social-accounts')
  await click('Add profile', accounts)
  await accounts.getByLabel('Display name').fill('Open House')
  await accounts.getByLabel('Public handle or ID').fill('@garden_demo')
  await click('Save profile', accounts)
  await accounts.locator('.sc-profile').waitFor()
  await click('Close accounts', accounts)
  await planner.locator('.sp-targets button').filter({ hasText: '@garden_demo' }).click()
  assert.equal(await post.getAttribute('data-network'), 'linkedin')
  assert.equal(await post.locator('.svp-user').innerText(), 'Open House')
  assert.equal(await photo.getAttribute('src'), original)
  const sizes = [[1440,900],[1024,768],[768,1024],[690,520],[390,844],[320,640],[568,320]]
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height})
    await page.emulateMedia({colorScheme: width === 390 || width === 1024 ? 'dark' : 'light'})
    await waitFrames(page)
    if (width <= 690) await click('Preview')
    for (const selector of ['.ep-head','.ep-body','.ep-preview','.ep-options','.ep-footer','.svp-post','.ep-poster']) {
      assert.ok(await planner.locator(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1),
        selector + ' overflows at ' + width)
    }
    await shot('preview-' + width)
  }
  assert.deepEqual(submitted, [])
  console.log('Planner previews followed destination, profile, caption style, image, audience and alt. No jobs submitted.')
})
