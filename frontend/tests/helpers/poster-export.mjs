// The simplified poster sheet keeps the full export chooser under More.
export async function chooseCarouselZip(page) {
  await page.getByTitle('Export', {exact:true}).first().tap()
  const sheet = page.locator('dialog.poster-output')
  const formats = page.locator('.types')
  await sheet.or(formats).first().waitFor()
  if (await sheet.isVisible()) {
    await sheet.locator('details > summary').tap()
    await sheet.getByRole('button', {name: /^(All export options|Toutes les options)$/}).tap()
  }
  await formats.locator('button[data-access="export.zip"]').tap()
}
