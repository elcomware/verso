// The keyboard shortcut and the Save button now report the same per-project
// status. Never mistake a previous toast for a new save acknowledgement.
export async function saveLocal(page, shortcut = true) {
  const french = await page.locator('.pe-head').getByRole('button', { name: 'Enregistrer le projet', exact: true }).count()
  const saved = page.getByText(french ? 'Enregistré sur cet appareil' : 'Saved locally', { exact: true })
  await saved.waitFor({ state: 'hidden' })
  if (shortcut) await page.keyboard.press('Control+s')
  else await page.getByRole('button', { name: /^(Save project|Enregistrer le projet)$/ }).click()
  await saved.waitFor()
}
