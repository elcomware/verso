// Personal templates live in My projects. A copy opens at its saved size.
const tap = (scope, name) => scope.getByRole('button', { name, exact: true }).first().tap()

export async function openPersonalTemplate(page, base, name, inspect) {
  await page.goto(base + '/#projects')
  await tap(page, 'Options for ' + name)
  const save = page.getByRole('button', { name: /^(Save as template|Remove from saved)$/ })
  await save.waitFor()
  if (await save.innerText() === 'Save as template') await save.tap()
  else await page.keyboard.press('Escape')
  if (await page.locator('.mobile-projects').isVisible()) await tap(page, 'Project actions')
  await page.locator('.ss-projects').getByText('My templates', { exact: true }).first().tap()
  await page.locator('.ws-open[title="Preview template"]').filter({ hasText: name }).first().tap()
  const dialog = page.getByRole('dialog').filter({ hasText: name }).last()
  if (inspect) await inspect(dialog)
  await tap(dialog, 'Open a copy')
  await page.locator('.pe-board').waitFor()
}
export async function chooseSize(page, size) {
  const panel = page.locator('.platform-settings')
  await page.locator('.platform-trigger').tap()
  await panel.locator('[data-size="' + size + '"]').tap()
  await panel.locator('footer button').tap()
  await panel.waitFor({ state: 'detached' })
}
