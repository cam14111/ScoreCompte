import { Link } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { playersRepository } from '@/data/repositories/playersRepository'
import { played, readBoards } from '@/data/board'
import { PlayerCard } from '@/components/players/PlayerCard'
import { buttonVariants } from '@/components/ui/Button'
import { Plus } from 'lucide-react'
import { Mascot } from '@/components/game/Mascot'
export function PlayersListPage() {
  const players = useLiveQuery(() => playersRepository.getAll(), []) ?? []
  const boards = useLiveQuery(() => readBoards(), []) ?? []
  return (
    <div className="page space-y-5">
      <div className="line justify-between">
        <h1>Joueurs</h1>
        <Link className={buttonVariants()} to="/players/new">
          <Plus />
          Nouveau
        </Link>
      </div>
      {!players.length && (
        <div className="line">
          <Mascot />
          Crée un profil ici ou ajoute tes invités en début de partie.
        </div>
      )}
      <div className="catalog">
        {players.map((player) => {
          const games = boards.filter(
            (b) =>
              b.players.some((p) => p.id === player.id) &&
              (played(b) || b.game.status === 'IN_PROGRESS'),
          )
          const done = games.filter(played)
          return (
            <PlayerCard
              key={player.id}
              player={player}
              stats={{
                totalGames: games.length,
                finishedGames: done.length,
                wins: done.filter((b) => b.winners.some((w) => w.player.id === player.id)).length,
              }}
            />
          )
        })}
      </div>
    </div>
  )
}
