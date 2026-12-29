import { db, type Game, type Player, type Turn, type TurnScore } from './db'

export type Round = { id: string; scores: Map<string, number> }
export type Standing = { player: Player; score: number; rank: number }
export type Board = ReturnType<typeof summarize>

export const PAPAYOO_TOTAL = 250

export function papayooRemaining({ game, players }: Board, round: Round, playerId: string) {
  if (game.modelId !== 'catalog-papayoo' && !/^papayo[ou]$/i.test(game.gameName.trim())) return
  let remaining = PAPAYOO_TOTAL
  for (const player of players) {
    if (player.id === playerId) continue
    const score = round.scores.get(player.id)
    if (score === undefined) return
    remaining -= score
  }
  return remaining
}

function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const id = key(item)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(item)
  }
  return groups
}

export function standings(players: Player[], rounds: Round[], inverted: boolean): Standing[] {
  const sorted = players
    .map((player) => ({
      player,
      score: rounds.reduce((sum, row) => sum + (row.scores.get(player.id) ?? 0), 0),
      rank: 0,
    }))
    .sort((a, b) => (inverted ? a.score - b.score : b.score - a.score))
  sorted.forEach((s, i) => (s.rank = i && s.score === sorted[i - 1].score ? sorted[i - 1].rank : i + 1))
  return sorted
}

// Une case vide et un zéro sont distincts. Les lignes vierges de la v2 restent en base.
function summarize(game: Game, players: Player[], turns: Turn[], scores: Map<string, TurnScore[]>) {
  const rounds: Round[] = turns
    .map((t) => ({ id: t.id, scores: new Map(scores.get(t.id)?.map((s) => [s.playerId, s.points])) }))
    .filter((t) => t.scores.size > 0)
  const isComplete = (row: Round) => players.length > 0 && players.every((p) => row.scores.has(p.id))
  const complete = rounds.filter(isComplete)
  const partial = rounds.filter((r) => !isComplete(r))
  const ranking = standings(players, complete, game.scoringMode === 'INVERTED')
  const winners = complete.length ? ranking.filter((s) => s.rank === 1) : []
  const limit =
    game.turnLimit && complete.length >= game.turnLimit
      ? 'Nombre de manches atteint'
      : game.scoreLimit && ranking.some((s) => s.score >= game.scoreLimit!)
        ? 'Seuil de ' + game.scoreLimit + ' points atteint'
        : ''
  return { game, players, rounds, complete, partial, ranking, winners, limit }
}

export async function readBoards(gameId?: string) {
  const games = (gameId ? await db.games.where('id').equals(gameId).toArray() : await db.games.toArray())
    .filter((g) => !g.deletedAt && g.status !== 'ARCHIVED')
    .sort((a, b) => b.startedAt - a.startedAt)
  if (!games.length) return []
  const [links, turns] = await Promise.all([
    (gameId ? db.gamePlayers.where('gameId').equals(gameId) : db.gamePlayers.toCollection())
      .filter((g) => !g.deletedAt)
      .sortBy('sortOrder'),
    (gameId ? db.turns.where('gameId').equals(gameId) : db.turns.toCollection())
      .filter((t) => !t.deletedAt)
      .sortBy('turnIndex'),
  ])
  const [players, scores] = await Promise.all([
    db.players.bulkGet([...new Set(links.map((g) => g.playerId))]),
    (gameId ? db.turnScores.where('turnId').anyOf(turns.map((t) => t.id)) : db.turnScores.toCollection())
      .filter((s) => !s.deletedAt)
      .toArray(),
  ])
  const byId = new Map(players.map((p) => [p?.id, p]))
  const tables = groupBy(links, (l) => l.gameId),
    rows = groupBy(turns, (t) => t.gameId),
    cells = groupBy(scores, (s) => s.turnId)
  return games.map((game) => {
    const table = (tables.get(game.id) ?? []).map(
      (l) =>
        byId.get(l.playerId) ?? {
          id: l.playerId,
          name: 'Joueur absent',
          avatarType: 'initial' as const,
          avatarValue: '?',
          color: '#64748b',
          createdAt: 0,
          updatedAt: 0,
          deletedAt: 1,
        },
    )
    return summarize(game, table, rows.get(game.id) ?? [], cells)
  })
}

export const played = (b: Board) => b.game.status === 'FINISHED' && b.complete.length > 0
export const winnerNames = (b: Board) => b.winners.map((w) => w.player.name).join(' et ')
export const roundsLabel = (n: number) => n + ' manche' + (n > 1 ? 's' : '')
export const titleOf = (game: Game) =>
  game.title && !/\d{4} \d\d:\d\d$/.test(game.title) ? game.title : game.gameName
export function rules(g: Pick<Game, 'scoringMode' | 'scoreLimit' | 'turnLimit'>) {
  return [
    g.scoringMode === 'INVERTED' ? 'Le plus petit total gagne' : 'Le plus grand total gagne',
    g.scoreLimit ? 'Fin à ' + g.scoreLimit + ' pts' : '',
    g.turnLimit ? roundsLabel(g.turnLimit) : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function summary(b: Board) {
  if (!b.winners.length) return 'Sans manche complète'
  if (b.winners.length > 1)
    return 'Égalité entre ' + winnerNames(b) + ' · ' + b.winners[0].score + ' pts'
  const gap = Math.abs(b.ranking[0].score - b.ranking[1]?.score)
  return (
    winnerNames(b) +
    ' gagne avec ' +
    b.ranking[0].score +
    ' pts' +
    (gap ? ' · ' + gap + ' d’avance sur ' + b.ranking[1].player.name : '')
  )
}
