// A shortcut may already have revealed the setting.
export async function designFolds(page,...labels){
  const panel=page.locator('.pe-inspect')
  for(const label of labels){
    const button=panel.locator('button.pe-summary:visible').filter({has:page.getByText(label,{exact:true})})
    await button.waitFor()
    if(await button.getAttribute('aria-expanded')==='false')await button.click()
  }
}
