// Disposable loopback workspaces only. No account, sync, or provider calls.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/vocabulary'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1280,height:850}, locale:'en-GB'})
const errors = []
page.setDefaultTimeout(6000)
page.on('pageerror', err => errors.push(err.message))
await page.route('**/*', route => {
  const request = route.request()
  const url = request.url()
  if (/^https?:/.test(url) && (!url.startsWith(origin + '/') ||
    /vallora|private-reference|frenchword|approved-example/i.test(url + (request.postData() || '')))) {
    errors.push(new URL(url).pathname)
    return route.abort()
  }
  return route.continue()
})
const writing = page.locator('.vs-writing')
const panel = page.locator('.vs-spelling-panel')
const button = (name, scope=page) => scope.getByRole('button', {name, exact:true})
const click = (name, scope=page) => button(name, scope).click()
const field = name => writing.getByLabel(name, {exact:true})
const shot = name => page.screenshot({path: out + '/' + name + '.png', animations:'disabled', caret:'hide'})
const language = lang => writing.getByRole('combobox', {name:'Manage entries in'}).selectOption(lang)
const word = field('Dictionary word')
const topic = page.getByLabel('Topic or idea', {exact:true})
const open = async () => {
  await page.goto(origin + '/#settings')
  await click('Writing')
  await writing.waitFor()
}
const wizard = async () => {
  await page.goto(origin + '/#create')
  await click('Content wizard')
  await topic.waitFor()
}
async function add(value) {
  await word.fill(value)
  await click('Add word')
}
const checkbox = writing.getByRole('checkbox')
const line = 'Approved-example for reuse.'
const source = 'Private-reference'
try {
  await open()
  await add('two terms')
  await writing.getByRole('alert').waitFor()
  await add('Vallor')
  await click('Edit vallor')
  await word.fill('Vallora')
  await click('Save word')
  await add('VALLORA')
  await writing.getByText('Word already saved.').waitFor()
  await word.fill('')
  await field('Reusable point').fill(line)
  await field('Source').fill(source)
  await click('Approve point')
  await writing.getByText(source).waitFor()
  await shot('english-settings')
  await language('fr')
  assert.equal(await writing.getByRole('listitem').count(),0)
  await add('FrenChWord')
  await add('L’École')
  await add("l'e\u0301cole")
  await writing.getByText('Word already saved.').waitFor()
  await word.fill('')
  await page.setViewportSize({width:360,height:760})
  assert.ok(await writing.evaluate(n => n.scrollWidth <= n.clientWidth + 2))
  await shot('phone-settings')
  await click('Clear dictionary')
  await click('Cancel')
  assert.equal(await writing.getByRole('listitem').count(),2)
  await click('Clear dictionary')
  await click('Confirm clear')
  assert.equal(await writing.getByRole('listitem').count(),0)
  await language('en')
  await button('Forget vallora').waitFor()
  await page.setViewportSize({width:1280,height:850})
  await page.reload()
  await open()
  await button('Forget vallora').waitFor()
  await checkbox.uncheck()
  await wizard()
  await topic.fill('Vallora')
  await page.keyboard.press('F7')
  assert.equal(await page.locator('.vs-spelling').count(),0)
  assert.equal(await page.getByLabel('Key point 1').inputValue(),'')
  await page.locator('.cw-tools summary').click()
  await page.locator(".cw-tools .cw-text").filter({hasText:line}).click()
  assert.equal(await page.getByLabel('Key point 1').inputValue(),line)
  await click('Close wizard')
  await open()
  await click('Forget ' + line)
  await checkbox.check()
  await wizard()
  await topic.focus()
  await page.keyboard.press('F7')
  await panel.getByText('No spelling issues found in this paragraph.').waitFor()
  await page.keyboard.press('Escape')
  await topic.fill('Vallorra')
  await page.keyboard.press('F7')
  await click('Vallora', panel)
  assert.equal(await topic.inputValue(), 'Vallora')
  // A correction and the author's next selection can share a frame. A delayed
  // restore would collapse Select All and append the next paste to the old text.
  for (const name of ['Topic or idea','Audience']) {
    const input = page.locator('.cw-inner').getByLabel(name,{exact:true})
    await input.fill('Vallorra')
    await input.press('F7')
    const selection = await button('Vallora',panel).evaluate(async el => {
      el.click()
      const field = document.activeElement
      field.select()
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      return [field.value,field.selectionStart,field.selectionEnd]
    })
    assert.deepEqual(selection,['Vallora',0,7],name)
  }
  assert.equal(await page.locator('.cw-tools summary').count(),0)
  assert.equal(await page.getByLabel('Key point 1').inputValue(),line)
  await click('Close wizard')
  await page.goto(origin + '/#home')
  await page.locator('.ws-current-client').click()
  await click('Create organisation')
  await page.getByLabel('Organisation name').fill('Second workspace')
  await click('Create and open')
  const workspace = page.locator('.ws-current-client')
  await workspace.getByText('Second workspace',{exact:true}).waitFor()
  await open()
  assert.equal(await writing.getByRole('listitem').count(),0)
  await checkbox.uncheck()
  await wizard()
  assert.equal(await topic.inputValue(),'')
  assert.equal(await page.getByLabel('Key point 1').inputValue(),'')
  await click('Close wizard')
  await page.goto(origin + '/#home')
  await workspace.click()
  await page.locator('.org-select').filter({hasText:'Personal workspace'}).click()
  await workspace.getByText('Second workspace',{exact:true}).waitFor({state:'hidden'})
  await open()
  assert.ok(await checkbox.isChecked())
  await click('Forget vallora')
  await wizard()
  await topic.focus()
  await page.keyboard.press('F7')
  await panel.locator('mark').getByText('Vallora').waitFor()
  await page.keyboard.press('Escape')
  await click('Close wizard')
  await open()
  await page.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function(key,value) {
      if (key.endsWith('.spelling.en')) throw new DOMException('Quota','QuotaExceededError')
      return set.call(this,key,value)
    }
  })
  await add('Vallora')
  await writing.getByRole('alert').waitFor()
  assert.equal(await writing.getByRole('listitem').count(),0)
  assert.deepEqual(errors,[])
  console.log('Workspace words, point approval, revocation, F7 toggle, client isolation and write failure verified.')
} catch (error) {
  await shot('failure')
  console.error(errors)
  throw error
} finally {
  await browser.close()
}
