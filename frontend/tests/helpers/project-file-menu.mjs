// Open the genuine grouped My Projects file actions, retaining the chosen
// button's own native chooser/dialog and its original access checks.
export async function openProjectFileMenu(page) {
  const trigger=page.locator('.ws-project').getByRole('button',{name:/^(Import \/ Open|Importer \/ Ouvrir)$/})
  await trigger.click()
  const menu=page.getByRole('dialog',{name:/^(Import or open files|Importer ou ouvrir un fichier)$/})
  await menu.waitFor()
  return menu
}
export async function openProjectFileAction(page,action) {
  const menu=await openProjectFileMenu(page)
  await menu.getByRole('button',{name:action,exact:typeof action==='string'}).click()
}
