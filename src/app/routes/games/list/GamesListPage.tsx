import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { readBoards } from '@/data/board'
import { GameCard } from '@/components/game/GameCard'
import { Evening } from '@/components/game/Evening'
import { buttonVariants } from '@/components/ui/Button'
import { Mascot } from '@/components/game/Mascot'
export function GamesListPage() {
  const boards = useLiveQuery(() => readBoards(), []) ?? []
  const [filter, set] = useState(0)
  const evenings = [...new Set(boards.map((b) => b.game.eveningId).filter((id): id is string => !!id))]
  const shown = boards.filter(
    (b) => !filter || b.game.status === (filter === 1 ? 'IN_PROGRESS' : 'FINISHED'),
  )
  return (
    <div className="page space-y-5">
      <div className="line justify-between">
        <h1>Parties</h1>
        <Link className={buttonVariants()} to="/games/new">
          <Plus />
          Nouvelle
        </Link>
      </div>
      <div className="seg">
        {['Toutes', 'En cours', 'Terminées', 'Soirées'].map((f, i) => (
          <button key={i} aria-pressed={i === filter} onClick={() => set(i)}>
            {f}
          </button>
        ))}
      </div>
      {filter === 3 ? (
        <>
          <Link
            className={buttonVariants({ variant: 'secondary' })}
            to="/games/new"
            search={{ evening: 'new' }}
          >
            Nouvelle soirée
          </Link>
          {evenings.map((id) => (
            <details key={id} className="fold">
              <summary>
                Soirée du{' '}
                {new Date(boards.find((b) => b.game.eveningId === id)!.game.startedAt).toLocaleString(
                  'fr-FR',
                  { dateStyle: 'medium', timeStyle: 'short' },
                )}
              </summary>
              <Evening id={id} boards={boards} />
              {boards
                .filter((b) => b.game.eveningId === id)
                .map((b) => (
                  <GameCard key={b.game.id} b={b} />
                ))}
            </details>
          ))}
        </>
      ) : (
        <div className="catalog">
          {shown.length ? (
            shown.map((b) => <GameCard key={b.game.id} b={b} manage />)
          ) : (
            <div className="line">
              <Mascot />
              Aucune partie ici pour le moment.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
