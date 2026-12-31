import assert from 'node:assert/strict'
import {chromium} from 'playwright'

// A fresh profile leaves the tour in English, then resumes on a narrow French display.
export async function checkTourResume(root, out) {
  const browser = await chromium.launch({executablePath: process.env.STUDIO_BROWSER || undefined})
  const p = await browser.newPage({
    locale:'en-GB', viewport:{width:1366,height:768}, colorScheme:'dark', hasTouch:true, serviceWorkers:'block',
  })
  const errors = []
  p.on('pageerror', error => errors.push(error.message))
  p.setDefaultTimeout(12000)
  await p.route('**/*', route => new URL(route.request().url()).origin === root ? route.continue() : route.abort())
  const button = name => p.getByRole('button',{name,exact:true})
  try {
    await p.goto(root+'/#home')
    await button('Introductory tour').tap()
    await button('Choose a starter').tap()
    await p.locator('.sh-home .home-tile:focus').waitFor()
    assert.equal(await p.locator('.home-record').count(), 0)
    await button('Resume tour').tap()
    await button('Next').tap()
    await p.getByText('Make the words yours').waitFor()
    await button('Close tour').tap()
    await button('Account menu').click()
    await p.locator('#ws-account-options select').selectOption('fr')
    await p.keyboard.press('Escape')
    await p.reload()
    await button('Reprendre la visite').waitFor()
    await p.setViewportSize({width:320,height:680})
    await button('Reprendre la visite').tap()
    await p.getByText('Personnaliser le texte').waitFor()
    const tour = p.getByRole('dialog',{name:'Visite guidée'})
    assert.ok(await tour.evaluate(el=>el.scrollWidth <= el.clientWidth + 1))
    await tour.getByText(/Texte sélectionné/).waitFor()
    await p.screenshot({path:out+'/resume-phone-fr.png',animations:'disabled'})
    await button('Suivant').tap()
    await tour.getByText('Enregistrer un brouillon').waitFor()
    await button('Suivant').tap()
    await button('Terminer').tap()
    await p.locator('.intro-offer').waitFor({state:'hidden'})
    await p.setViewportSize({width:1366,height:768})
    await button('Aide et assistance').click()
    await p.locator('.guide-quick input').fill('visite')
    await button('Visite guidée').click()
    await tour.getByText('Choisir un point de départ').waitFor()
    await button('Fermer la visite').click()
    await p.waitForURL(root+'/#home')
    await p.reload()
    await p.locator('.sh-home .home-tile').first().waitFor()
    assert.equal(await p.locator('.intro-offer').count(),0)
    assert.equal(await p.locator('.home-record').count(),0)
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
}
