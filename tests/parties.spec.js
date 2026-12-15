import { test, expect } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', reducedMotion: 'reduce' })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const link = (p, name) => p.getByRole('link', { name, exact: true })
const score = (p) => p.locator('.classicDock input')
const choose = async (p, name) => p.getByLabel('Choisir un modèle').selectOption({ label: name })
async function guests(p, names) {
  await p.getByLabel('Prénoms des invités').fill(names)
  await button(p, 'Invité').click()
  await expect(p.getByLabel('Prénoms des invités')).toHaveValue('')
}
async function start(p, players = 'Léa, Lou', path = 'games/new') {
  await p.goto(path)
  await choose(p, 'Skyjo')
  await guests(p, players)
  await button(p, 'Démarrer la partie').click()
  await expect(score(p)).toBeVisible()
}
async function enter(p, value) {
  await score(p).fill(String(value))
  await score(p).press('Enter')
  await expect(score(p)).toHaveValue('')
}
async function menu(p) {
  await button(p, 'Options de partie').click()
  await expect(p.getByRole('dialog')).toBeVisible()
}
async function finish(p) {
  await menu(p)
  await button(p, 'Terminer la partie').click()
}
async function read(p) {
  return p.evaluate(async () => {
    const { readBoards } = await import('/ScoreCompte/src/data/board.ts')
    return (await readBoards()).map((b) => ({
      n: b.complete.length,
      partial: b.partial.length,
      winners: b.winners.map((w) => w.player.name),
      status: b.game.status,
      session: b.game.eveningId,
    }))
  })
}

test('la création garde le jeu, les invités et leurs places en revenant', async ({ page: p }) => {
  await p.goto('games/new')
  await expect(p.locator('select option')).toHaveCount(52)
  await choose(p, 'Skyjo')
  await guests(p, 'Léa, Lou, Nina, Sam')
  await p.reload()
  await expect(button(p, 'Démarrer la partie')).toBeEnabled()
  await expect(p.getByText('Skyjo', { exact: true })).toBeVisible()
  await button(p, 'Démarrer la partie').click()
  await expect(score(p)).toHaveAttribute('aria-label', 'Score de Léa')
  await expect(p.locator('.scores thead')).toContainText('Lou')
  await finish(p)
  await expect(p.getByText(/Aucune manche complète/)).toBeVisible()
  await expect(button(p, 'Confirmer le résultat')).toHaveCount(0)
  await link(p, 'Reprendre plus tard').click()
  await expect(p.getByText(/0 manche jouée/)).toBeVisible()
  expect((await read(p))[0].status).toBe('IN_PROGRESS')
})

test('zéros, corrections, égalité, statistiques et revanche', async ({ page: p }) => {
  await start(p)
  await enter(p, 0)
  await expect(p.locator('.leading')).toHaveCount(0)
  await enter(p, -2)
  await expect(p.locator('tfoot .leading')).toHaveText('-2')
  await button(p, 'Score de Lou, manche 1, -2').click()
  await enter(p, 0)
  await expect(p.locator('tfoot .leading')).toHaveCount(2)
  await button(p, 'Annuler la dernière saisie').click()
  await expect(score(p)).toHaveValue('-2')
  await enter(p, 0)
  await finish(p)
  await expect(p.getByText(/Égalité entre/)).toBeVisible()
  await button(p, 'Confirmer le résultat').click()
  await expect(p.getByText(/Égalité entre/)).toBeVisible()
  const download = p.waitForEvent('download')
  await button(p, 'Partager').click()
  expect((await download).suggestedFilename()).toBe('ScoreCompte.png')
  await button(p, 'Revanche').click()
  await expect(score(p)).toHaveAttribute('aria-label', 'Score de Léa')
  const data = await read(p)
  expect(data[0].n).toBe(0)
  expect(data[1].winners).toEqual(['Léa', 'Lou'])
  await p.goto('players')
  await p.getByText('Lou', { exact: true }).click()
  await expect(p.getByText('1 victoire en 1 partie')).toBeVisible()
  await expect(p.getByText(/100 % de victoires/)).toBeVisible()
})

test('une manche partielle doit être confirmée et est retirée du résultat', async ({ page: p }) => {
  await start(p)
  await enter(p, 9)
  await enter(p, 5)
  await enter(p, -40)
  await expect(p.locator('tfoot .leading')).toHaveText('5')
  await p.reload()
  await expect(score(p)).toHaveAttribute('aria-label', 'Score de Lou')
  await finish(p)
  await expect(p.getByText(/Scores manquants pour Lou/)).toBeVisible()
  await button(p, 'Ignorer les manches incomplètes').click()
  await button(p, 'Confirmer le résultat').click()
  await expect(p.getByText(/Lou gagne avec 5 pts/)).toBeVisible()
  expect((await read(p))[0]).toMatchObject({ partial: 0, n: 1, winners: ['Lou'] })
})

test('changement de style en cours de jeu, clavier, limite et reprise', async ({ page: p }) => {
  await start(p)
  await enter(p, 99)
  await enter(p, 7)
  await menu(p)
  await button(p, 'Carnet').click()
  await button(p, 'Fermer').click()
  await button(p, '1').click()
  await button(p, 'Suivant').click()
  await expect(p.locator('.paperRow[aria-current=true]')).toContainText('Lou')
  await menu(p)
  await button(p, 'Arcade').click()
  await button(p, 'Fermer').click()
  await button(p, '2').click()
  await button(p, 'Inverser le signe').click()
  await button(p, 'Valider la manche').click()
  await expect(p.getByText(/Seuil de 100/)).toBeVisible()
  await button(p, 'Continuer à jouer').click()
  await p.reload()
  await expect(p.locator('.arcade')).toBeVisible()
  await expect(p.locator('.arcStrip .leading')).toHaveText('5')
  await button(p, 'Historique des manches').click()
  await button(p, 'Score de Lou, manche 1, 7').click()
  await button(p, '3').click()
  await button(p, 'Valider').click()
  await button(p, 'Continuer à jouer').click()
  await expect(p.locator('.arcStrip .leading')).toHaveText('1')
})

test('modèle dupliqué, favoris, QR et réglages persistants', async ({ page: p, browser }) => {
  await p.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  await p.goto('models')
  const sky = p.locator('.panel').filter({ hasText: 'Skyjo' })
  await sky.getByText('Variante').click()
  await p.getByLabel('Nom du modèle').fill('Défi maison')
  for (const name of ['Numéros de manche', 'Totaux intermédiaires'])
    await p.getByRole('switch', { name }).click()
  await p.locator('button[type=submit]').click()
  await button(p, 'Favori Défi maison').click()
  await button(p, 'Favoris').click()
  await button(p, 'Partager Défi maison').click()
  await button(p, 'Copier le lien').click()
  await expect(button(p, 'Copié !')).toBeVisible()
  const url = await p.evaluate(() => navigator.clipboard.readText())
  expect(url).toContain('#modele=')
  const recipient = await browser.newPage()
  await recipient.goto(url)
  await expect(recipient.getByLabel('Nom du modèle')).toHaveValue('Défi maison')
  await recipient.getByRole('button', { name: 'Ajouter à mes modèles' }).click()
  await expect(recipient.getByText('Défi maison', { exact: true })).toBeVisible()
  await recipient.close()
  await button(p, 'Fermer').click()
  await link(p, 'Jouer').click()
  await p.getByText('Réglages de cette partie').click()
  await expect(p.getByRole('switch', { checked: false })).toHaveCount(2)
  await guests(p, 'Cam, Sam')
  await button(p, 'Démarrer la partie').click()
  await expect(p.locator('.scores')).toBeVisible()
  await expect(p.locator('tfoot')).toHaveCount(0)
  await expect(p.locator('tbody th')).toHaveCount(0)
  await enter(p, 2)
  await enter(p, 1)
  await finish(p)
  await button(p, 'Confirmer le résultat').click()
  await button(p, 'Revanche').click()
  await expect(score(p)).toBeVisible()
  await expect(p.locator('tfoot')).toHaveCount(0)
})

test('soirée avec deux jeux et les mêmes joueurs', async ({ page: p }) => {
  await start(p, 'Nina, Sam', 'games/new?evening=new')
  await enter(p, 4)
  await enter(p, 2)
  await finish(p)
  await button(p, 'Confirmer le résultat').click()
  await link(p, 'Jeu suivant').click()
  await choose(p, 'Flip 7')
  await expect(button(p, 'Encore 1 joueur')).toBeDisabled()
  await guests(p, 'Léa')
  await button(p, 'Démarrer la partie').click()
  await enter(p, 3)
  await enter(p, 9)
  await enter(p, 0)
  await finish(p)
  await button(p, 'Confirmer le résultat').click()
  await expect(p.getByText('2 victoires')).toBeVisible()
  const data = await read(p)
  expect(data[0].session).toBeTruthy()
  expect(data[0].session).toBe(data[1].session)
  await p.goto('players')
  await p.getByText('Sam', { exact: true }).click()
  await p.getByLabel('Confrontations').selectOption({ label: 'Face à Nina' })
  await expect(p.getByText(/2 devant/)).toBeVisible()
})

test('mise à jour du catalogue sans réinitialiser une variante existante', async ({ page: p }) => {
  await p.goto('models')
  await expect(p.locator('.catalog>.panel')).toHaveCount(50)
  await p.evaluate(async () => {
    const { db } = await import('/ScoreCompte/src/data/db.ts')
    await db.gameModels.update('catalog-skyjo', { scoreLimit: 123, isHidden: true })
    await db.gameModels.delete('catalog-uno')
    localStorage.setItem('predefined_models_initialized', 'true')
  })
  await p.reload()
  await expect(p.locator('.catalog>.panel')).toHaveCount(49)
  await button(p, 'Masqués').click()
  await expect(p.getByText(/Fin à 123/)).toBeVisible()
})

test('annuler une suppression garde la saisie et supprimer retrouve la bonne case', async ({
  page: p,
}) => {
  await start(p)
  await enter(p, 20)
  await enter(p, 7)
  await enter(p, 6)
  await score(p).fill('8')
  const selectFirst = async () => {
    await menu(p)
    await button(p, 'Historique').click()
    await p.getByLabel('Manche à supprimer').selectOption({ label: 'Manche 1' })
    await button(p, 'Supprimer la manche').click()
  }
  await selectFirst()
  await button(p, 'Retour au jeu').click()
  await expect(score(p)).toHaveValue('8')
  await expect(p.locator('.classicDock')).toContainText('Manche 2')
  await selectFirst()
  await button(p, 'Confirmer la suppression').click()
  await expect(score(p)).toHaveAttribute('aria-label', 'Score de Lou')
  await expect(score(p)).toHaveValue('')
  await expect(button(p, 'Score de Léa, manche 1, 6')).toBeVisible()
  await enter(p, 7)
  expect((await read(p))[0]).toMatchObject({ partial: 0, n: 1, winners: ['Léa'] })
})

test('les limites de partie sont facultatives et strictement positives', async ({ page: p }) => {
  await p.goto('games/new')
  await choose(p, 'Skyjo')
  await guests(p, 'Cam, Sam')
  await p.getByText('Réglages de cette partie').click()
  await p.getByLabel('Seuil en points').fill('-1')
  await expect(button(p, 'Démarrer la partie')).toBeDisabled()
  await p.getByLabel('Seuil en points').fill('')
  await expect(button(p, 'Démarrer la partie')).toBeEnabled()
})

test('fusion de la v2, restauration et annulation de toutes les écritures en cas d’erreur', async ({
  page: p,
}) => {
  await start(p)
  await enter(p, 0)
  const result = await p.evaluate(async () => {
    const { db } = await import('/ScoreCompte/src/data/db.ts')
    const { exportToJSON, importFromJSON } = await import('/ScoreCompte/src/lib/exportImport.ts')
    const saved = await exportToJSON()
    const sky = saved.gameModels.find((m) => m.predefinedId === 'skyjo')
    const legacy = {
      ...saved,
      gameModels: [{ ...sky, id: 'ancien' }],
      games: [{ ...saved.games[0], id: 'v2', modelId: 'ancien' }],
      gamePlayers: [],
      turns: [],
      turnScores: [],
    }
    const merged = await importFromJSON(legacy)
    const count = await db.gameModels.count()
    const mapped = (await db.games.get('v2'))?.modelId
    // Une erreur IndexedDB après l'effacement doit annuler toute la transaction.
    const fail = () => {
      throw new Error('test de transaction')
    }
    db.turnScores.hook('creating', fail)
    const failed = await importFromJSON(saved, 'replace')
    db.turnScores.hook('creating').unsubscribe(fail)
    const preserved = await db.games.count()
    const restored = await importFromJSON(saved, 'replace')
    return {
      merged: merged.success,
      count,
      mapped,
      failed: failed.success,
      preserved,
      restored: restored.success,
      after: await db.games.count(),
    }
  })
  expect(result).toEqual({
    merged: true,
    count: 50,
    mapped: 'catalog-skyjo',
    failed: false,
    preserved: 2,
    restored: true,
    after: 1,
  })
  expect((await read(p))[0]).toMatchObject({ n: 0, partial: 1 })
})

test('Drive doit confirmer la copie de sécurité avant le remplacement', async ({ page: p }) => {
  await start(p)
  const result = await p.evaluate(async () => {
    const { db } = await import('/ScoreCompte/src/data/db.ts')
    const { backupManager } = await import('/ScoreCompte/src/services/backup/BackupManager.ts')
    const { googleAuthService } = await import('/ScoreCompte/src/services/backup/GoogleAuthService.ts')
    const { googleDriveService } = await import('/ScoreCompte/src/services/backup/GoogleDriveService.ts')
    const { prepareBackup } = await import('/ScoreCompte/src/services/backup/utils.ts')
    const { blob } = await prepareBackup({
      players: [],
      gameModels: [],
      games: [],
      gamePlayers: [],
      turns: [],
      turnScores: [],
    })
    googleAuthService.ensureValidToken = async () => 'test'
    googleDriveService.downloadBackup = async () => blob
    backupManager.createBackup = async () => ({ success: true })
    const blocked = await backupManager.restoreBackup('test')
    const remaining = await db.games.count()
    backupManager.createBackup = async () => ({ success: true, fileId: 'copie' })
    const restored = await backupManager.restoreBackup('test')
    return {
      blocked: blocked.success,
      remaining,
      restored: restored.success,
      after: await db.games.count(),
      models: await db.gameModels.count(),
    }
  })
  expect(result).toEqual({ blocked: false, remaining: 1, restored: true, after: 0, models: 50 })
})

test('le clavier revient à la commande du menu et à la case choisie dans l’historique', async ({
  page: p,
}) => {
  await p.goto('./')
  const palette = button(p, 'Choisir le style')
  await palette.press('Enter')
  await expect(button(p, 'Fermer le menu')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(palette).toBeFocused()
  await button(p, 'Ouvrir le menu').press('Enter')
  await button(p, 'Fermer le menu').click()
  await expect(button(p, 'Ouvrir le menu')).toBeFocused()
  await expect(button(p, 'Fermer le menu')).toHaveCount(0)
  await start(p)
  await enter(p, 0)
  await menu(p)
  await p.keyboard.press('Escape')
  await expect(button(p, 'Options de partie')).toBeFocused()
  await menu(p)
  await button(p, 'Historique').click()
  await p.getByRole('dialog').getByRole('button', { name: 'Score de Léa, manche 1, 0' }).press('Enter')
  await expect(score(p)).toBeFocused()
  await expect(score(p)).toHaveValue('0')
})
