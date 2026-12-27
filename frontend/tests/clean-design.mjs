// These suites compare the editor canvas pixel-for-pixel with the unbranded
// output of a paid preview. Exercise the actual settings control, keeping
// mandatory Free attribution and downgrade tests in watermarks.e2e.mjs.
export async function cleanDesign(page, url) {
  await page.goto(url + '/#settings')
  const button = name => page.getByRole('button', { name, exact: true })
  await page.locator('.ws-settings').getByRole('button',{name:'Preferences', exact:true}).click()
  await button('Edit watermarks').click()
  const checkbox = page.getByLabel('Show Social Studio')
  if (await checkbox.count()) await checkbox.uncheck()
  await button('Save watermarks').click()
}
