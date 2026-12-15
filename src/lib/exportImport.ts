import { played, readBoards } from '@/data/board'
import { db, type GameModel } from '@/data/db'
import { initializePredefinedModels } from '@/data/initialization'

export interface ExportData {
  version: string
  exportedAt: number
  players: any[]
  gameModels: any[]
  games: any[]
  gamePlayers: any[]
  turns: any[]
  turnScores: any[]
}

export const exportToJSON = async (
  options: {
    includeInProgress?: boolean
    includeFinished?: boolean
    includePlayers?: boolean
    includeModels?: boolean
  } = {},
): Promise<ExportData> => {
  const {
    includeInProgress = true,
    includeFinished = true,
    includePlayers = true,
    includeModels = true,
  } = options

  const data: ExportData = {
    version: '1.0.0',
    exportedAt: Date.now(),
    players: [],
    gameModels: [],
    games: [],
    gamePlayers: [],
    turns: [],
    turnScores: [],
  }

  // Export players
  if (includePlayers) {
    data.players = await db.players.filter((p) => !p.deletedAt).toArray()
  }

  // Export game models
  if (includeModels) {
    data.gameModels = await db.gameModels.filter((m) => !m.deletedAt).toArray()
  }

  // Export games based on filters
  const games = await db.games
    .filter((g) => {
      if (g.deletedAt) return false
      if (!includeInProgress && g.status === 'IN_PROGRESS') return false
      if (!includeFinished && g.status === 'FINISHED') return false
      return true
    })
    .toArray()

  data.games = games

  // Export related data for selected games
  const gameIds = games.map((g) => g.id)

  if (gameIds.length > 0) {
    data.gamePlayers = await db.gamePlayers
      .where('gameId')
      .anyOf(gameIds)
      .filter((gp) => !gp.deletedAt)
      .toArray()

    data.turns = await db.turns
      .where('gameId')
      .anyOf(gameIds)
      .filter((t) => !t.deletedAt)
      .toArray()

    const turnIds = data.turns.map((t) => t.id)
    if (turnIds.length > 0) {
      data.turnScores = await db.turnScores
        .where('turnId')
        .anyOf(turnIds)
        .filter((ts) => !ts.deletedAt)
        .toArray()
    }
  }

  return data
}

export const downloadJSON = (data: ExportData, filename?: string) => {
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || `score-counter-export-${new Date().toISOString().split('T')[0]}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export const exportToCSV = async (): Promise<string> => {
  const rows: string[][] = [['Date', 'Jeu', 'Titre', 'Joueur', 'Score', 'Classement', 'Victoire']]
  for (const board of (await readBoards()).filter(played)) {
    const { game, ranking } = board
    const date = new Date(game.finishedAt ?? game.startedAt).toLocaleDateString('fr-FR')
    const safe = (text: string) => (/^[=+@\-\t\r]/.test(text) ? "'" + text : text)
    for (const entry of ranking)
      rows.push([
        date,
        safe(game.gameName),
        safe(game.title ?? ''),
        safe(entry.player.name),
        String(entry.score),
        String(entry.rank),
        entry.rank === 1 ? 'Oui' : 'Non',
      ])
  }
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(';')).join('\n')
}

export const downloadCSV = (csv: string, filename?: string) => {
  const BOM = '\uFEFF'
  const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || `score-counter-export-${new Date().toISOString().split('T')[0]}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const tables = ['players', 'gameModels', 'games', 'gamePlayers', 'turns', 'turnScores'] as const
type RecordsToImport = Partial<Record<(typeof tables)[number], unknown[]>>

// Validation structurelle : rejette les fichiers qui ne proviennent pas de l'app
// avant d'écrire quoi que ce soit en base (surtout en mode "replace").
export function validateImportData(data: unknown): { valid: boolean; error?: string } {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { valid: false, error: 'Le fichier ne contient pas un export valide.' }
  }
  const d = data as Record<string, unknown>

  const hasAtLeastOneTable = tables.some((t) => d[t] !== undefined)
  if (!hasAtLeastOneTable) {
    return {
      valid: false,
      error: 'Aucune donnée reconnue dans ce fichier (joueurs, parties, modèles…).',
    }
  }

  for (const table of tables) {
    const rows = d[table]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) {
      return { valid: false, error: `Le champ "${table}" doit être une liste.` }
    }
    for (const row of rows) {
      if (
        typeof row !== 'object' ||
        row === null ||
        typeof (row as any).id !== 'string' ||
        (row as any).id === ''
      ) {
        return {
          valid: false,
          error: `Un enregistrement de "${table}" est invalide (identifiant manquant).`,
        }
      }
      const r = row as Record<string, unknown>
      const valid = {
        players: typeof r.name === 'string',
        gameModels: typeof r.name === 'string' && ['NORMAL', 'INVERTED'].includes(String(r.scoringMode)),
        games:
          typeof r.gameName === 'string' &&
          ['IN_PROGRESS', 'FINISHED', 'ARCHIVED'].includes(String(r.status)),
        gamePlayers: typeof r.gameId === 'string' && typeof r.playerId === 'string',
        turns: typeof r.gameId === 'string' && Number.isFinite(r.turnIndex),
        turnScores:
          typeof r.turnId === 'string' && typeof r.playerId === 'string' && Number.isFinite(r.points),
      }
      if (!valid[table]) return { valid: false, error: 'Données invalides dans la table ' + table + '.' }
    }
  }
  return { valid: true }
}

export const importFromJSON = async (
  data: ExportData,
  mode: 'merge' | 'replace' = 'merge',
): Promise<{ success: boolean; message: string }> => {
  try {
    const validation = validateImportData(data)
    if (!validation.valid) {
      return { success: false, message: validation.error || 'Fichier invalide.' }
    }

    await writeImport(data, mode === 'replace' ? 'replace' : 'add')

    const stats = {
      players: data.players?.length || 0,
      models: data.gameModels?.length || 0,
      games: data.games?.length || 0,
    }

    return {
      success: true,
      message: `Import réussi : ${stats.players} joueurs, ${stats.models} modèles, ${stats.games} parties`,
    }
  } catch (error) {
    console.error('Import error:', error)
    return {
      success: false,
      message: `Erreur lors de l'import : ${error instanceof Error ? error.message : 'Unknown error'}`,
    }
  }
}

// Une seule transaction couvre aussi la réinstallation des modèles absents.
// La fusion JSON garde les données locales. La fusion Drive actualise les identifiants connus.
export async function writeImport(data: RecordsToImport, mode: 'replace' | 'add' | 'merge') {
  await db.transaction(
    'rw',
    tables.map((name) => db.table(name)),
    async () => {
      if (mode === 'replace') await Promise.all(tables.map((name) => db.table(name).clear()))
      const local = await db.gameModels.toArray()
      const aliases = new Map<string, string>()
      for (const name of tables) {
        const table = db.table(name)
        let rows = (data[name] ?? []).map((entry) => {
          const { dirty, ...row } = entry as Record<string, unknown> & { id: string }
          return row
        })
        if (name === 'gameModels' && mode !== 'replace') {
          // Les versions antérieures à la v3 donnaient à chaque modèle un UUID propre à l’appareil.
          const fields: (keyof GameModel)[] = [
            'name',
            'minPlayers',
            'maxPlayers',
            'scoringMode',
            'scoreLimit',
            'turnLimit',
            'showTurns',
            'showIntermediate',
            'isHidden',
            'favorite',
          ]
          rows = rows.filter((row) => {
            if (!row.predefinedId) return true
            const existing = local.find((m) => m.predefinedId === row.predefinedId && !m.deletedAt)
            if (!existing || existing.id === row.id || fields.some((k) => existing[k] !== row[k]))
              return true
            aliases.set(row.id, existing.id)
            return false
          })
        }
        if (name === 'games')
          for (const row of rows) {
            const model = aliases.get(String(row.modelId))
            if (model) row.modelId = model
          }
        if (mode === 'add') {
          const existing = await table.bulkGet(rows.map((r) => r.id))
          rows = rows.filter((_, i) => !existing[i])
        }
        if (rows.length) await table.bulkPut(rows)
      }
      await initializePredefinedModels()
    },
  )
}
