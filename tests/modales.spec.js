import { test, expect } from '@playwright/test'

test.use({
  viewport: { width: 390, height: 844 },
  locale: 'fr-FR',
  reducedMotion: 'reduce',
  hasTouch: true,
})

const button = (root, name) => root.getByRole('button', { name, exact: true })
const message = (p) => p.getByRole('alertdialog')

async function createGame(p) {
  await p.goto('games/new')
  await p.getByLabel('Choisir un modèle').selectOption({ label: '6 qui prend!' })
  await p.getByLabel('Prénoms des invités').fill('Nina, Sam')
  await button(p, 'Invité').click()
  await button(p, 'Démarrer la partie').click()
  const field = p.locator('.classicDock input')
  await field.fill('12')
  await field.press('Enter')
  await expect(field).toHaveAttribute('aria-label', 'Score de Sam')
}

test('la suppression reste annulable dans les six apparences et exige une confirmation explicite', async ({
  page: p,
}) => {
  await createGame(p)
  await p.goto('games')
  await button(p, 'Options 6 qui prend!').click()
  const trigger = button(p, 'Supprimer la partie')
  const dialog = message(p)
  await p.setViewportSize({ width: 320, height: 568 })
  for (const style of ['classique', 'arcade', 'carnet']) {
    for (const theme of ['dark', 'light']) {
      await p.evaluate(
        async ({ style, theme }) => {
          const { changeStyle } = await import('/ScoreCompte/src/state/style.ts')
          const { settingsStore } = await import('/ScoreCompte/src/state/settingsStore.ts')
          changeStyle(style)
          settingsStore.setTheme(theme)
        },
        { style, theme },
      )
      await trigger.click()
      await expect(dialog).toHaveAccessibleName('Supprimer la partie ?')
      await expect(dialog).toHaveAccessibleDescription(/6 qui prend!.*scores/)
      await expect(button(dialog, 'Annuler')).toBeFocused()
      await expect(button(dialog, 'Supprimer')).toBeInViewport({ ratio: 1 })
      expect(
        await dialog.evaluate(
          (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
        ),
      ).toBe(true)
      if (theme === 'dark') await p.keyboard.press('Escape')
      else await button(dialog, 'Annuler').tap()
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
    }
  }
  await trigger.click()
  await p.mouse.click(8, 8)
  await expect(dialog).toHaveCount(0)
  await p.reload()
  await button(p, 'Options 6 qui prend!').click()
  await trigger.tap()
  await button(dialog, 'Supprimer').tap()
  await expect(p.locator('.gameCard')).toHaveCount(0)
  await p.reload()
  await expect(p.getByRole('heading', { name: 'Parties' })).toBeVisible()
  await expect(p.locator('.gameCard')).toHaveCount(0)
})

test('annuler un abandon conserve le score et les touches ne traversent pas la modale', async ({
  page: p,
}) => {
  await createGame(p)
  const dialog = message(p)
  await button(p, 'Valider la manche').tap()
  await expect(dialog).toHaveAccessibleName('Score manquant')
  await p.keyboard.press('8')
  await p.keyboard.press('Escape')
  await expect(p.locator('.classicDock input')).toHaveValue('')
  await button(p, 'Options de partie').tap()
  await button(p, 'Terminer la partie').tap()
  await button(dialog, 'Abandonner sans compter').tap()
  await expect(dialog).toHaveAccessibleName('Abandonner la partie ?')
  await button(dialog, 'Annuler').tap()
  await button(dialog, 'Retour au jeu').tap()
  await expect(button(p, 'Score de Nina, manche 1, 12')).toBeVisible()
  await button(p, 'Options de partie').tap()
  await button(p, 'Terminer la partie').tap()
  await button(dialog, 'Abandonner sans compter').tap()
  await button(dialog, 'Abandonner').tap()
  await expect(p.getByRole('heading', { name: 'Parties' })).toBeVisible()
  await expect(p.locator('.gameCard')).toHaveCount(0)
})

test('modèles et profils utilisent les modales pour les actions sensibles', async ({ page: p }) => {
  const dialog = message(p)
  await p.goto('models')
  await p.getByRole('link', { name: 'Skyjo', exact: true }).click()
  await button(p, 'Réinitialiser').tap()
  await expect(dialog).toContainText('Skyjo')
  await button(dialog, 'Annuler').tap()
  await p.getByRole('link', { name: 'Créer une variante' }).click()
  await p.getByLabel('Joueurs min.').fill('1')
  await p.locator('button[type=submit]').click()
  await expect(dialog).toHaveAccessibleName('Réglage à corriger')
  await button(dialog, 'Compris').tap()
  await expect(p.getByLabel('Joueurs min.')).toBeFocused()
  await p.getByLabel('Joueurs min.').fill('2')
  await p.getByLabel('Nom du modèle').fill('Skyjo')
  await p.locator('button[type=submit]').click()
  await expect(dialog).toHaveAccessibleName('Nom déjà utilisé')
  await button(dialog, 'Compris').tap()
  await p.getByLabel('Nom du modèle').fill('Variante Z')
  await p.locator('button[type=submit]').click()
  await p.getByRole('link', { name: 'Variante Z', exact: true }).click()
  await button(p, 'Supprimer').tap()
  await expect(dialog).toContainText('Variante Z')
  await button(dialog, 'Supprimer').tap()
  await expect(p.getByRole('heading', { name: 'Modèles' })).toBeVisible()
  await p.goto('players/new')
  await p.locator('#name').fill('Sam')
  await button(p, 'Créer').click()
  await p.getByText('Sam', { exact: true }).click()
  await p.getByRole('link', { name: 'Modifier' }).click()
  await button(p, 'Supprimer le joueur').tap()
  await expect(dialog).toContainText('Sam')
  await button(dialog, 'Annuler').tap()
  await expect(p.locator('#name')).toHaveValue('Sam')
})

test('un lien reste sélectionnable dans la fenêtre de partage sans presse-papiers', async ({
  page: p,
}) => {
  await p.goto('models')
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await button(p, 'Partager Skyjo').tap()
  await button(p, 'Copier le lien').tap()
  const link = p.getByRole('dialog').getByRole('textbox')
  await expect(link).toHaveValue(/#modele=/)
  await expect(link).toBeFocused()
  expect(
    await link.evaluate(
      (el) => el.readOnly && el.selectionStart === 0 && el.selectionEnd === el.value.length,
    ),
  ).toBe(true)
})

test('import JSON, annulation du remplacement, erreur puis réussite sur le même fichier', async ({
  page: p,
}) => {
  await createGame(p)
  await p.goto('import-export')
  const dialog = message(p)
  const input = p.locator('#import-file')
  const importFile = (text) =>
    input.setInputFiles({
      name: 'sauvegarde.json',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    })
  await p.getByRole('button', { name: /Remplacement/ }).click()
  await importFile('{"players":[]}')
  await expect(dialog).toHaveAccessibleName('Remplacer tes données ?')
  await button(dialog, 'Annuler').tap()
  expect(
    await p.evaluate(async () => (await import('/ScoreCompte/src/data/db.ts')).db.games.count()),
  ).toBe(1)
  await importFile('invalide')
  await expect(dialog).toHaveAccessibleName('Fichier illisible')
  await button(dialog, 'Compris').tap()
  await p.getByRole('button', { name: /Fusion/ }).tap()
  await importFile('{"players":[]}')
  await expect(dialog).toHaveAccessibleName('Importer les données ?')
  await button(dialog, 'Importer').tap()
  await expect(dialog).toHaveAccessibleName('Import terminé')
  await button(dialog, 'Compris').tap()
  await expect(dialog).toHaveCount(0)
})

test('une mise à jour attend la réponse en cours et ne s’affiche qu’une fois', async ({ page: p }) => {
  await p.goto('./')
  await p.evaluate(async () => {
    const { showAlert } = await import('/ScoreCompte/src/lib/messages.ts')
    const { offerUpdate } = await import('/ScoreCompte/src/lib/versionUpdateHandler.ts')
    showAlert({ title: 'Sauvegarde réussie', message: 'Copie terminée.', type: 'success' })
    const install = async () => {
      document.title = 'Mise à jour lancée'
    }
    void offerUpdate(install)
    void offerUpdate(install)
  })
  const dialog = message(p)
  await expect(dialog).toHaveAccessibleName('Sauvegarde réussie')
  await button(dialog, 'Compris').tap()
  await expect(dialog).toHaveAccessibleName('Nouvelle version disponible')
  await button(dialog, 'Mettre à jour').tap()
  await expect(p).toHaveTitle('Mise à jour lancée')
  await expect(dialog).toHaveCount(0)
})
