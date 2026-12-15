import { useState } from 'react'
import { askConfirmation, showAlert } from '@/lib/messages'
import { Link } from '@tanstack/react-router'
import {
  ChevronRight,
  Crown,
  Ellipsis,
  Trash2,
  Tally1,
  Tally2,
  Tally3,
  Tally4,
  Tally5,
} from 'lucide-react'
import { type Board, roundsLabel, titleOf, winnerNames } from '@/data/board'
import { gamesRepository } from '@/data/repositories/gamesRepository'
import { TableAvatars } from '@/components/players/Pawn'
import { Button } from '@/components/ui/Button'

export function GameCard({
  b,
  manage = false,
  resume = false,
}: {
  b: Board
  manage?: boolean
  resume?: boolean
}) {
  const [extra, set] = useState(false)
  const { game, players, complete } = b
  const running = game.status === 'IN_PROGRESS'
  const n = complete.length
  const started = new Date(game.startedAt)
  const Mark = [Tally5, Tally1, Tally2, Tally3, Tally4][n % 5]
  return (
    <div className={'gameCard ' + (resume ? 'resume' : '')}>
      <div className="line">
        <Link
          className="grow min-w-0"
          to={running ? '/games/$gameId' : '/games/$gameId/results'}
          params={{ gameId: game.id }}
        >
          <div className="line justify-between">
            <h3 className="truncate">
              {resume ? 'Reprendre ' : ''}
              {titleOf(game)}
            </h3>
            <ChevronRight size={20} />
          </div>
          <div className="muted line">
            {n > 0 && <Mark size={17} />}
            {roundsLabel(n)} jouée{n > 1 ? 's' : ''}
            {running
              ? ' · ' +
                (b.partial.length
                  ? 'À compléter'
                  : game.showTurns
                    ? 'Manche ' + (n + 1) + ' à saisir'
                    : 'À suivre')
              : ''}
          </div>
          <div className="line mt-3 justify-between flex-wrap">
            <TableAvatars players={players} />
            {!running && b.winners.length > 0 ? (
              <b className="line">
                <Crown size={18} />
                {winnerNames(b)} · {b.ranking[0].score} pts
              </b>
            ) : (
              <span className="muted">{players.length} joueurs</span>
            )}
          </div>
          {!resume && (
            <span className="muted">
              {started.toLocaleString('fr-FR', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
              {game.eveningId ? ' · Soirée' : ''}
              {!running && !n ? ' · Hors statistiques' : ''}
            </span>
          )}
        </Link>
        {manage && (
          <button
            className="icon"
            aria-label={'Options ' + titleOf(game)}
            aria-expanded={extra}
            onClick={() => set(!extra)}
          >
            <Ellipsis />
          </button>
        )}
      </div>
      {extra && (
        <Button
          variant="outline"
          className="mt-3"
          onClick={async () => {
            const accepted = await askConfirmation({
              type: 'delete',
              title: 'Supprimer la partie ?',
              message: (
                <>
                  <p>
                    <strong>{titleOf(game)}</strong> ·{' '}
                    {started.toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    à {started.toLocaleTimeString('fr-FR', { timeStyle: 'short' })}
                  </p>
                  <p>Cette partie et tous ses scores seront définitivement supprimés.</p>
                </>
              ),
              confirmText: 'Supprimer',
              destructive: true,
            })
            if (!accepted) return
            try {
              await gamesRepository.softDelete(game.id)
            } catch {
              showAlert({
                type: 'error',
                title: 'Suppression impossible',
                message: 'La partie est toujours enregistrée. Réessaie dans un instant.',
              })
            }
          }}
        >
          <Trash2 />
          Supprimer la partie
        </Button>
      )}
    </div>
  )
}
