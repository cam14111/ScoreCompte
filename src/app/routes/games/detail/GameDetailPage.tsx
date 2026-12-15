import { Link, useParams, Navigate } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ScoreGrid } from '@/components/game/ScoreGrid'
import { readBoards } from '@/data/board'
export function GameDetailPage() {
  const { gameId } = useParams({ from: '/games/$gameId' })
  const b = useLiveQuery(async () => (await readBoards(gameId))[0] ?? null, [gameId])
  if (b === undefined) return null
  if (!b)
    return (
      <div className="page">
        Partie indisponible. <Link to="/games">Retour aux parties</Link>
      </div>
    )
  if (b.game.status === 'FINISHED')
    return <Navigate to="/games/$gameId/results" params={{ gameId }} replace />
  return <ScoreGrid key={gameId} board={b} />
}
