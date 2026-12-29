import { db, type Game, generateId, now } from '../db'
import { PAPAYOO_TOTAL, papayooRemaining, readBoards, type Board } from '../board'
import { markDataDirty } from './backupIntegration'

type Start = Pick<
  Game,
  | 'modelId'
  | 'gameName'
  | 'title'
  | 'eveningId'
  | 'scoreLimit'
  | 'turnLimit'
  | 'scoringMode'
  | 'showTurns'
  | 'showIntermediate'
> & { playerIds: string[] }
export type Edit = {
  roundId: string
  playerId: string
  previous?: number
  points: number
  stamp: number
}

async function change<T>(gameId: string, fn: (b: Board) => Promise<T>) {
  const result = await db.transaction(
    'rw',
    [db.games, db.gamePlayers, db.turns, db.turnScores, db.players],
    async () => {
      const [board] = await readBoards(gameId)
      if (!board || board.game.status !== 'IN_PROGRESS')
        throw Error('Cette partie est déjà terminée ou indisponible.')
      const result = await fn(board)
      await db.games.update(gameId, { updatedAt: now() })
      return result
    },
  )
  markDataDirty()
  return result
}
async function removeRound(id: string) {
  const update = { deletedAt: now(), updatedAt: now() }
  await db.turns.update(id, update)
  await db.turnScores.where('turnId').equals(id).modify(update)
}
export const gamesRepository = {
  async create({ playerIds, ...data }: Start) {
    if (playerIds.length < 2 || new Set(playerIds).size !== playerIds.length)
      throw Error('Choisis au moins deux joueurs différents.')
    const game: Game = {
      ...data,
      id: generateId(),
      status: 'IN_PROGRESS',
      startedAt: now(),
      createdAt: now(),
      updatedAt: now(),
    }
    await db.transaction('rw', db.games, db.gamePlayers, db.players, async () => {
      const players = await db.players.bulkGet(playerIds)
      if (players.some((p) => !p || p.deletedAt))
        throw Error('Un profil a été supprimé. Recompose la table.')
      await db.games.add(game)
      await db.gamePlayers.bulkAdd(
        playerIds.map((playerId, sortOrder) => ({
          id: generateId(),
          gameId: game.id,
          playerId,
          sortOrder,
          createdAt: now(),
          updatedAt: now(),
        })),
      )
    })
    markDataDirty()
    return game
  },
  replay(b: Board, eveningId?: string) {
    const { modelId, gameName, scoreLimit, turnLimit, scoringMode, showTurns, showIntermediate } = b.game
    return this.create({
      modelId,
      gameName,
      scoreLimit,
      turnLimit,
      scoringMode,
      showTurns,
      showIntermediate,
      eveningId,
      title: gameName + ' · Revanche',
      playerIds: b.players.map((p) => p.id),
    })
  },
  async softDelete(id: string) {
    await db.games.update(id, { deletedAt: now(), updatedAt: now() })
    markDataDirty()
  },
  deleteRound(gameId: string, id: string) {
    return change(gameId, async (b) => {
      if (!b.rounds.some((r) => r.id === id)) throw Error('Cette manche a déjà été supprimée.')
      await removeRound(id)
      const [after] = await readBoards(gameId)
      return after
    })
  },
  score(gameId: string, roundId: string, playerId: string, points: number, expected?: number) {
    return change(gameId, async (b) => {
      if (!b.players.some((p) => p.id === playerId) || !Number.isSafeInteger(points))
        throw Error('Score incorrect.')
      const round = b.rounds.find((r) => r.id === roundId)
      if (
        (roundId && !round) ||
        (!roundId && b.partial.length) ||
        round?.scores.get(playerId) !== expected
      )
        throw Error('La manche a changé. Vérifie le tableau avant de reprendre.')
      const remaining = round && papayooRemaining(b, round, playerId)
      if (remaining !== undefined && points !== remaining)
        throw Error(
          `La manche totalise ${PAPAYOO_TOTAL - remaining + points} points au lieu de ${PAPAYOO_TOTAL}. Le score attendu pour ce joueur est ${remaining}.`,
        )
      const stamp = now()
      if (!roundId) {
        roundId = generateId()
        const turns = await db.turns.where('gameId').equals(gameId).toArray()
        await db.turns.add({
          gameId,
          id: roundId,
          turnIndex: turns.reduce((n, t) => Math.max(n, t.turnIndex + 1), 0),
          createdAt: stamp,
          updatedAt: stamp,
        })
      }
      const existing = await db.turnScores
        .where('[turnId+playerId]')
        .equals([roundId, playerId])
        .filter((s) => !s.deletedAt)
        .first()
      await db.turnScores.put({
        id: existing?.id ?? generateId(),
        turnId: roundId,
        playerId,
        points,
        createdAt: existing?.createdAt ?? stamp,
        updatedAt: stamp,
      })
      const [after] = await readBoards(gameId)
      return { after, edit: { roundId, playerId, previous: existing?.points, points, stamp } }
    })
  },
  undo(id: string, edit: Edit) {
    return change(id, async () => {
      const cell = await db.turnScores
        .where('[turnId+playerId]')
        .equals([edit.roundId, edit.playerId])
        .filter((s) => !s.deletedAt)
        .first()
      if (!cell || cell.updatedAt !== edit.stamp || cell.points !== edit.points)
        throw Error('Ce score a déjà changé.')
      await db.turnScores.update(
        cell.id,
        edit.previous === undefined
          ? { deletedAt: now(), updatedAt: now() }
          : { points: edit.previous, updatedAt: now() },
      )
      if (
        !(await db.turnScores
          .where('turnId')
          .equals(edit.roundId)
          .filter((s) => !s.deletedAt)
          .count())
      )
        await removeRound(edit.roundId)
      const [board] = await readBoards(id)
      return board
    })
  },
  finish(b: Board, discardIncomplete: boolean) {
    return change(b.game.id, async (current) => {
      if (!current.complete.length) throw Error('Aucune manche complète.')
      if (current.game.updatedAt !== b.game.updatedAt || (current.partial.length && !discardIncomplete))
        throw Error('Les scores ont changé. Vérifie la dernière manche.')
      for (const r of current.partial) await removeRound(r.id)
      await db.games.update(b.game.id, {
        status: 'FINISHED',
        finishedAt: now(),
        winnerPlayerId: current.winners.length === 1 ? current.winners[0].player.id : undefined,
        winnerIds: current.winners.map((w) => w.player.id),
      })
    })
  },
}
