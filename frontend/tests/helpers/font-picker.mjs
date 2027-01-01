// Exercise the same real app-rendered selector, including the recent menu.
export const fontValue=control=>control.getAttribute('data-font-face')
export async function chooseFont(control,face){
  await control.click()
  const library=control.page().getByRole('dialog',{name:/^(Font library|Bibliothèque de polices)$/})
  await library.waitFor()
  const target=library.locator('[data-font-option='+JSON.stringify(face)+']')
  if(!await target.count()){
    const browse=library.getByRole('button',{name:/^(Browse font library|Parcourir la bibliothèque)$/})
    if(await browse.count())await browse.click()
  }
  await target.click()
  await library.waitFor({state:'hidden'})
}
export async function fontChoices(control){
  await control.click()
  const library=control.page().getByRole('dialog',{name:/^(Font library|Bibliothèque de polices)$/})
  await library.waitFor()
  const browse=library.getByRole('button',{name:/^(Browse font library|Parcourir la bibliothèque)$/})
  if(await browse.count())await browse.click()
  const names=await library.locator('[data-font-option]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))
  await library.getByRole('button',{name:/^(Close fonts|Fermer les polices)$/}).click()
  await library.waitFor({state:'hidden'})
  return names
}
