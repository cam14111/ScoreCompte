import { expect, test } from '@playwright/test'

// Toutes les réponses externes sont simulées, sans compte ni secret Google.
async function mockGoogle(page) {
  const google = { requests: [], files: [], email: 'alice@example.com' }
  await page.route('**/*', route => {
    const request = route.request()
    const { hostname, pathname, searchParams } = new URL(request.url())
    if (hostname === '127.0.0.1') return route.continue()
    if (hostname === 'accounts.google.com') {
      google.requests.push(searchParams)
      const state = searchParams.get('state')
      const result = google.reply?.(state) ?? {
        state, access_token: `token-${google.requests.length}`, expires_in: '3600',
      }
      const location = searchParams.get('redirect_uri') + '#' + new URLSearchParams(result)
      return route.fulfill({ status: 302, headers: { location } })
    }
    if (hostname === 'www.googleapis.com' && pathname === '/drive/v3/about') {
      return route.fulfill({ json: { user: { emailAddress: google.email } } })
    }
    if (hostname === 'www.googleapis.com' && pathname === '/drive/v3/files') {
      google.files.push(request.headers().authorization)
      if (google.rejectToken) return route.fulfill({ status: 401, json: {} })
      const folder = searchParams.get('q').includes('mimeType')
      const file = folder ? { id: 'folder' } : { id: 'id', name: 'partie.json.gz', createdTime: '2025-01-01' }
      return route.fulfill({ json: { files: [file] } })
    }
    if (hostname === 'oauth2.googleapis.com' && pathname === '/revoke') {
      google.revoked = request.postData()
      return route.fulfill({ json: {} })
    }
    return route.abort()
  })
  await page.goto('backup')
  await expect(page.getByText('Se connecter à Google')).toBeVisible()
  expect(google.requests).toHaveLength(0)
  return google
}

async function rememberAccount(page, expiresIn = -1000) {
  await page.evaluate(expiresIn => {
    localStorage.google_drive_has_granted_consent = 'true'
    localStorage.google_drive_user_email = 'alice@example.com'
    localStorage.google_drive_access_token = 'cached'
    localStorage.google_drive_expires_at = Date.now() + expiresIn
    localStorage.backup_config = JSON.stringify({ enabled: false })
  }, expiresIn)
}

test('première connexion, rechargement puis déconnexion explicite', async ({ page }) => {
  const google = await mockGoogle(page)
  await page.getByText('Se connecter à Google').click()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  expect(google.requests[0].has('prompt')).toBe(false)
  expect(await page.evaluate(() => JSON.parse(localStorage.backup_config).enabled)).toBe(true)
  await page.reload()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  expect(google.requests).toHaveLength(1)

  await page.getByText('Se déconnecter').click()
  await expect(page.getByText('Déconnexion réussie')).toBeVisible()
  expect(google.revoked).toBe('token=token-1')
  await page.reload()
  await expect(page.getByText('Se connecter à Google')).toBeVisible()
  expect(google.requests).toHaveLength(1)
})

test('après expiration, restauration dans le même onglet avec retour à la page demandée', async ({ page, context }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page)
  await page.goto('backup?retour=1#section')
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  await expect(page).toHaveURL(/\/ScoreCompte\/backup\?retour=1#section$/)
  expect(context.pages()).toHaveLength(1)
  expect(google.requests).toHaveLength(1)
  expect(google.requests[0].get('prompt')).toBe('none')
  expect(google.requests[0].get('login_hint')).toBe(google.email)
  expect(google.files.every(token => token === 'Bearer token-1')).toBe(true)
  expect(await page.evaluate(() => sessionStorage.getItem('google_drive_pending_oauth'))).toBeNull()
  expect(await page.evaluate(() => JSON.parse(localStorage.backup_config).enabled)).toBe(false)
})

test('confirmation exigée par Google, sans boucle ni consentement forcé', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page)
  google.reply = state => ({ state, error: 'interaction_required' })
  await page.reload()
  await expect(page.getByText(/Google demande une confirmation/)).toBeVisible()
  expect(google.requests).toHaveLength(1)
  expect(google.files).toHaveLength(0)
  google.reply = null
  await page.getByText('Reprendre la connexion').click()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  expect(google.requests[1].has('prompt')).toBe(false)
})

test('refus des retours OAuth non sollicités', async ({ page }) => {
  const google = await mockGoogle(page)
  await page.goto('./#state=inconnu&access_token=faux&expires_in=3600')
  await expect(page).toHaveURL(/\/ScoreCompte\/$/)
  expect(await page.evaluate(() => localStorage.getItem('google_drive_access_token'))).toBeNull()
  expect(google.files).toHaveLength(0)
})

test('aucune sauvegarde sur un autre compte', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page)
  google.email = 'bob@example.com'
  await page.reload()
  await expect(page.getByText(/Impossible de vérifier le compte/)).toBeVisible()
  await expect(page.getByText('alice@example.com')).toBeVisible()
  expect(google.files).toHaveLength(0)
})

test('après un démarrage hors ligne, reprise sans navigation au retour du réseau', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page)
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }))
  await page.reload()
  await expect(page.getByText('Reprendre la connexion')).toBeDisabled()
  expect(google.requests).toHaveLength(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { value: true })
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  expect(google.requests).toHaveLength(1)
  await expect(page).toHaveURL(/\/ScoreCompte\/backup$/)
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('un échec du renouvellement préventif conserve le jeton encore valide', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page, 240000)
  google.reply = state => ({ state, error: 'login_required' })
  await page.reload()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  await expect.poll(() => google.requests.length).toBe(1)
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(page.getByText('Connecté', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.google_drive_access_token)).toBe('cached')
})

test('Drive refuse un jeton avant son expiration, le compte reste mémorisé', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page, 3600000)
  google.rejectToken = true
  await page.reload()
  await expect(page.getByText('Reprendre la connexion')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('google_drive_access_token'))).toBeNull()
  await expect(page.getByText(google.email)).toBeVisible()
  google.rejectToken = false
  await page.reload()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  expect(google.requests).toHaveLength(1)
})

test('une déconnexion dans un autre onglet interrompt la reprise en cours', async ({ page, context }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page)
  let release
  const pause = new Promise(resolve => { release = resolve })
  await page.route('**/drive/v3/about?*', async route => {
    await pause
    await route.fulfill({ json: { user: { emailAddress: google.email } } })
  })
  const checking = page.waitForRequest('**/drive/v3/about?*')
  await page.reload()
  await checking
  const second = await context.newPage()
  await second.goto('favicon.ico')
  await second.evaluate(() => localStorage.clear())
  await expect(page.getByText('Se déconnecter')).toHaveCount(0)
  release()
  await expect(page.getByText('Se connecter à Google')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('google_drive_access_token'))).toBeNull()
  expect(google.files).toHaveLength(0)
})

test('ancien jeton encore valide, récupération de l’adresse sans redirection', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page, 3600000)
  await page.evaluate(() => localStorage.removeItem('google_drive_user_email'))
  await page.reload()
  await expect(page.getByText(google.email)).toBeVisible()
  expect(google.requests).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.google_drive_user_email)).toBe(google.email)
})

test('ancien compte non identifiable, une seule confirmation après expiration', async ({ page }) => {
  const google = await mockGoogle(page)
  await rememberAccount(page)
  await page.evaluate(() => localStorage.removeItem('google_drive_user_email'))
  await page.reload()
  await expect(page.getByText(/Confirmez une fois/)).toBeVisible()
  expect(google.requests).toHaveLength(0)
  await page.getByText('Reprendre la connexion').click()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  await page.evaluate(() => { localStorage.google_drive_expires_at = Date.now() - 1 })
  await page.reload()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  expect(google.requests).toHaveLength(2)
  expect(google.requests[1].get('login_hint')).toBe(google.email)
  expect(google.requests[1].get('prompt')).toBe('none')
})

test('Drive demande confirmation avant un remplacement, une fusion ou une suppression', async ({ page }) => {
  await mockGoogle(page)
  await page.getByText('Se connecter à Google').click()
  await expect(page.getByText('partie.json.gz')).toBeVisible()
  const dialog = page.getByRole('alertdialog')
  const restore = page.getByRole('button', { name: 'Restaurer', exact: true })
  const cancel = dialog.getByRole('button', { name: 'Annuler' })
  await restore.click()
  await expect(dialog).toHaveAccessibleName('Remplacer tes données ?')
  await expect(dialog).toContainText('copie de sécurité')
  await cancel.click()
  await page.getByRole('button', { name: /Fusion/ }).click()
  await restore.click()
  await expect(dialog).toHaveAccessibleName('Fusionner les données ?')
  await cancel.click()
  await page.getByRole('button', { name: 'Supprimer partie.json.gz' }).click()
  await expect(dialog).toContainText('partie.json.gz')
  await cancel.click()
  await expect(restore).toBeVisible()
})
