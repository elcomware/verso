// Operate real contextual source navigation; image-only picker keeps its
// established flat tabs. Never bypass the current capability-gated buttons.
export async function openMediaSource(page, name) {
  const media=page.locator('.ml:visible').last()
  const primary=media.locator('.ml-tabs')
  if(await media.evaluate(el=>el.classList.contains('ml-picker'))){
    await primary.getByRole('button',{name,exact:true}).click()
    return
  }
  if(['Find media','Generate'].includes(name)){
    await primary.getByRole('button',{name,exact:true}).click()
    return
  }
  const destination=['Discover assets','Photos','Graphics','Video','Audio','3D','Fonts','Backgrounds'].includes(name)?'Discover':'My library'
  const group=primary.getByRole('button',{name:destination,exact:true})
  if(await group.getAttribute('aria-current')!=='page')await group.click()
  const source=name==='Discover assets'?'All assets':name
  await media.locator('.ml-subnav').getByRole('button',{name:source,exact:true}).click()
}
