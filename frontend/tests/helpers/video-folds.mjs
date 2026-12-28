// A shortcut may already have revealed its target. Only toggle the specific
// sections required for this step, through their visible summaries.
export async function openVideoGroups(page, ...titles) {
  for (const title of titles) {
    const summary = page.locator('.pm-options details > summary[aria-label="' + title + '"]')
    await summary.waitFor()
    if (!await summary.evaluate(el => el.parentElement.open)) await summary.click()
  }
}
