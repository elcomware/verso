// The simplified poster sheet keeps the full export chooser under More.
export async function chooseCarouselZip(page, lang = 'en') {
  await page.getByTitle(lang === 'fr' ? 'Exporter' : 'Export', {exact:true}).first().tap()
  const formats = await openExportFormats(page, 'tap')
  await formats.locator('button[data-access="export.zip"]').tap()
}

export async function openExportFormats(page, action = 'click') {
  const sheet = page.locator('dialog.poster-output')
  const formats = page.locator('.types')
  await sheet.or(formats).first().waitFor()
  if (await sheet.isVisible()) {
    await sheet.locator('details > summary')[action]()
    await sheet.getByRole('button', {name: /^(All export options|Toutes les options)$/})[action]()
  }
  await formats.waitFor()
  return formats
}
