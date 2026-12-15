import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, Navigate } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { RotateCcw, Share2, ArrowLeft } from 'lucide-react'
import confetti from 'canvas-confetti'
import { readBoards, played, summary } from '@/data/board'
import { gamesRepository } from '@/data/repositories/gamesRepository'
import { Podium } from '@/components/game/Podium'
import { Evening } from '@/components/game/Evening'
import { ScoreTable } from '@/components/game/ScoreTable'
import { showAlert } from '@/lib/messages'
import { Button } from '@/components/ui/Button'
import { resultCard, shareResult } from '@/lib/resultCard'

export function GameResultsPage() {
  const { gameId } = useParams({ from: '/games/$gameId/results' })
  const boards = useLiveQuery(() => readBoards(), [])
  const b = boards?.find((b) => b.game.id === gameId)
  const [file, setFile] = useState<File>()
  const [busy, lock] = useState(false)
  const navigate = useNavigate()
  useEffect(() => {
    let current = true
    if (b && played(b)) {
      resultCard(b)
        .then((f) => {
          if (current) setFile(f)
        })
        .catch(() => {
          if (current) setFile(undefined)
        })
    }
    return () => {
      current = false
    }
  }, [b])
  const finishedAt = b?.game.finishedAt
  useEffect(() => {
    if (!finishedAt || Date.now() - finishedAt > 6000) return
    const timer = setTimeout(
      () =>
        void confetti({
          particleCount: 65,
          spread: 95,
          origin: { y: 0.55 },
          disableForReducedMotion: true,
        }),
      160,
    )
    return () => clearTimeout(timer)
  }, [finishedAt])
  if (!boards) return null
  if (!b) return <Navigate to="/games" replace />
  if (b.game.status === 'IN_PROGRESS')
    return <Navigate to="/games/$gameId" params={{ gameId }} replace />
  const { game, ranking } = b
  return (
    <div className="page narrow space-y-4">
      <Link className="line muted w-fit" to="/games">
        <ArrowLeft size={17} />
        Retour aux parties
      </Link>
      <div className="text-center">
        <h1>{game.gameName}</h1>
        <h2 className="mt-2">{summary(b)}</h2>
      </div>
      {played(b) && <Podium players={ranking} />}
      <div className="actions">
        <Button
          className="grow"
          disabled={busy || b.players.some((p) => !!p.deletedAt)}
          onClick={async () => {
            lock(true)
            try {
              const game = await gamesRepository.replay(b, b.game.eveningId)
              await navigate({ to: '/games/$gameId', params: { gameId: game.id } })
            } catch (e) {
              showAlert({
                type: 'error',
                title: 'Revanche indisponible',
                message: e instanceof Error ? e.message : 'Réessaie dans un instant.',
              })
              lock(false)
            }
          }}
        >
          <RotateCcw size={18} />
          Revanche
        </Button>
        {played(b) && (
          <Button disabled={!file} variant="outline" onClick={() => file && shareResult(file)}>
            <Share2 size={18} />
            Partager
          </Button>
        )}
      </div>
      {b.players.some((p) => !!p.deletedAt) && (
        <p>Un profil a été supprimé. Crée une nouvelle partie pour adapter la table.</p>
      )}
      {game.eveningId && <Evening boards={boards} id={game.eveningId} />}
      {b.partial.length > 0 && (
        <p>Les manches incomplètes de cette ancienne partie sont exclues du classement.</p>
      )}
      {played(b) && (
        <>
          <div className="divide-y">
            {ranking.slice(3).map((r) => (
              <div key={r.player.id} className="line py-3">
                <b>{r.rank}</b>
                {r.player.name}
                <b className="ml-auto">{r.score} pts</b>
              </div>
            ))}
          </div>
          <details className="fold">
            <summary>Détail des manches</summary>
            <div className="overflow-auto">
              <ScoreTable b={b} />
            </div>
          </details>
        </>
      )}
    </div>
  )
}
