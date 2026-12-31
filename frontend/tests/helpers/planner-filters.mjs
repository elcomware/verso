// On phones, release filters are transactional. Display zone always stays in view.
export function plannerFilters(page){
  const board=page.locator('.agenda')
  return async (name,value)=>{
    await board.waitFor()
    const mobile=board.locator('.ag-phone-controls .ag-filter-toggle')
    const popup=await mobile.isVisible() && !/zone|fuseau/i.test(name)
    if(popup)await mobile.click()
    await board.getByLabel(name,{exact:true}).selectOption(value)
    if(popup)await board.getByRole('button',{name:/^(Apply filters|Appliquer)$/}).click()
  }
}
