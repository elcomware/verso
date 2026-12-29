// Choose an empty lane explicitly. The same inspector can also replace a
// selected recording, which must never be the route for adding a new track.
const mixer = page => page.locator('.pm-mixer')
const button = (root, name) => root.getByRole('button', { name, exact: true })

export async function addAudio(page, kind) {
  const panel = mixer(page)
  await button(panel, 'Add audio').click()
  await button(panel, kind).click()
  await panel.locator('details[open] > summary[aria-label="Audio source"]').waitFor()
}

export async function editAudio(page, label) {
  const tracks = mixer(page).getByRole('group', { name: 'Track to edit', exact: true })
  await button(tracks, 'Edit ' + label).click()
}
