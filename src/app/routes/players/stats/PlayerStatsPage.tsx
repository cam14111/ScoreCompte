import { FittedName } from '@/components/players/FittedName'
import { Link, useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Pencil } from 'lucide-react'
import { readBoards, played, standings, rules, type Board } from '@/data/board'
import { playersRepository } from '@/data/repositories/playersRepository'
import { buttonVariants } from '@/components/ui/Button'
import { Pawn } from '@/components/players/Pawn'

const plural = (n: number, s: string) => n + ' ' + s + (n > 1 ? 's' : '')
const keyOf = (b: Board) =>
  JSON.stringify([
    b.game.modelId,
    b.game.gameName,
    b.game.scoringMode,
    b.game.scoreLimit,
    b.game.turnLimit,
  ])
const avg = (numbers: number[]) =>
  (numbers.reduce((a, b) => a + b, 0) / numbers.length).toLocaleString('fr-FR', {
    maximumFractionDigits: 1,
  })

export function PlayerStatsPage() {
  const { playerId } = useParams({ from: '/players/$playerId/stats' })
  const player = useLiveQuery(() => playersRepository.getById(playerId), [playerId])
  const boards = useLiveQuery(() => readBoards(), []) ?? []
  const [game, setGame] = useState('')
  const [rival, setRival] = useState('')
  if (!player) return <Link to="/players">Retour aux joueurs</Link>
  const finished = boards
    .filter((b) => played(b) && b.players.some((p) => p.id === playerId))
    .sort((a, b) => (b.game.finishedAt ?? 0) - (a.game.finishedAt ?? 0))
  const groups = new Map(finished.map((b) => [keyOf(b), b.game]))
  const subset = finished.filter((b) => !game || keyOf(b) === game)
  const others = new Map(
    subset.flatMap((b) => b.players.filter((p) => p.id !== playerId).map((p) => [p.id, p.name])),
  )
  const list = subset.filter((b) => !rival || b.players.some((p) => p.id === rival))
  const mine = list.map((b) => b.ranking.find((s) => s.player.id === playerId)!)
  const wins = mine.filter((s) => s.rank === 1).length
  const scores = mine.map((s) => s.score)
  const comparable = game || groups.size === 1
  const inverted = list[0]?.game.scoringMode === 'INVERTED'
  let streak = 0,
    record = 0,
    comeback = 0
  for (const [i, s] of mine.entries()) {
    streak = s.rank === 1 ? streak + 1 : 0
    record = Math.max(streak, record)
    const b = list[i]
    if (s.rank === 1 && b.complete.length > 1) {
      const midway = standings(
        b.players,
        b.complete.slice(0, Math.ceil(b.complete.length / 2)),
        b.game.scoringMode === 'INVERTED',
      )
      comeback = Math.max(comeback, (midway.find((r) => r.player.id === playerId)?.rank ?? 1) - 1)
    }
  }
  const duels = mine.map(
    (m, i) => m.rank - (list[i].ranking.find((s) => s.player.id === rival)?.rank ?? m.rank),
  )
  return (
    <div className="page narrow space-y-5">
      <Link to="/players" className="line muted w-fit">
        <ArrowLeft size={17} />
        Joueurs
      </Link>
      <div className="line">
        <Pawn player={player} />
        <h1 className="grow">
          <FittedName text={player.name} min={16} />
        </h1>
        <Link
          className={buttonVariants({ variant: 'secondary' })}
          to="/players/$playerId"
          params={{ playerId }}
        >
          <Pencil size={16} />
          Modifier
        </Link>
      </div>
      {!finished.length ? (
        <p>Les records apparaîtront après une première partie terminée.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Jeu et variante
              <select
                value={game}
                onChange={(e) => {
                  setGame(e.target.value)
                  setRival('')
                }}
              >
                <option value="">Tous les jeux</option>
                {Array.from(groups).map(([k, g]) => (
                  <option key={k} value={k}>
                    {g.gameName} · {rules(g)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Confrontations
              <select value={rival} onChange={(e) => setRival(e.target.value)}>
                <option value="">Tout le monde</option>
                {Array.from(others).map(([id, name]) => (
                  <option key={id} value={id}>
                    Face à {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {mine.length > 0 && (
            <div className="panel space-y-3">
              <h2>
                {plural(wins, 'victoire')} en {plural(mine.length, 'partie')}
              </h2>
              <p>
                {avg(mine.map((s) => (s.rank === 1 ? 100 : 0)))} % de victoires · Rang moyen{' '}
                {avg(mine.map((s) => s.rank))}
              </p>
              {rival && (
                <p>
                  Face à {others.get(rival)} · {duels.filter((d) => d < 0).length} devant,{' '}
                  {duels.filter((d) => d > 0).length} derrière,{' '}
                  {plural(duels.filter((d) => !d).length, 'égalité')}
                </p>
              )}
              {comparable && (
                <p>
                  {scores.length === 1 ? 'Score' : 'Record'} ·{' '}
                  <strong>{inverted ? Math.min(...scores) : Math.max(...scores)} pts</strong>
                  {scores.length > 1
                    ? ' · Moyenne ' +
                      avg(scores) +
                      ' pts · Moins bon score ' +
                      (inverted ? Math.max(...scores) : Math.min(...scores)) +
                      ' pts'
                    : ''}
                </p>
              )}
              {record > 1 && <p>Meilleure série · {record} victoires consécutives</p>}
              {comeback > 0 && (
                <p>
                  Plus belle remontée · {plural(comeback, 'place')} gagnée{comeback > 1 ? 's' : ''}{' '}
                  depuis la mi-partie pour finir en tête
                </p>
              )}
              <p className="muted">
                {comparable
                  ? 'Une première place partagée compte comme une victoire.'
                  : 'Choisis un jeu pour comparer les scores.'}
              </p>
            </div>
          )}
          <h2>Historique</h2>
          {list.map((b, i) => (
            <Link
              key={b.game.id}
              className="line panel justify-between"
              to="/games/$gameId/results"
              params={{ gameId: b.game.id }}
            >
              <span>
                <b>{b.game.gameName}</b>
                <span className="muted block">
                  {new Date(b.game.startedAt).toLocaleDateString('fr-FR')}
                </span>
              </span>
              <span>
                {mine[i].rank === 1 ? '1er' : mine[i].rank + 'e'} sur {b.players.length} ·{' '}
                <b>{mine[i].score} pts</b>
              </span>
            </Link>
          ))}
        </>
      )}
    </div>
  )
}
