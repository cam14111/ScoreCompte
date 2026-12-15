import { db, now } from './db'
import { PREDEFINED_MODELS } from './predefinedModels'

// Ajout non destructif, y compris après restauration d’une ancienne sauvegarde.
// Les identifiants stables évitent de dupliquer les nouveaux jeux entre appareils.
export async function initializePredefinedModels() {
  await db.transaction('rw', db.gameModels, async () => {
    const existing = await db.gameModels.toArray()
    const missing = PREDEFINED_MODELS.filter(
      (m) =>
        !existing.some(
          (e) =>
            e.predefinedId === m.predefinedId ||
            e.id === 'catalog-' + m.predefinedId ||
            (!e.deletedAt && e.name.localeCompare(m.name, 'fr', { sensitivity: 'base' }) === 0),
        ),
    )
    if (missing.length)
      await db.gameModels.bulkAdd(
        missing.map((m) => ({
          ...m,
          id: 'catalog-' + m.predefinedId,
          createdAt: now(),
          updatedAt: now(),
        })),
      )
  })
}
