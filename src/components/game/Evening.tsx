import { Link } from '@tanstack/react-router'
import { MoonStar, ArrowRight } from 'lucide-react'
import type { Player } from '@/data/db'
import { type Board, played } from '@/data/board'
import { Pawn } from '@/components/players/Pawn'
import { buttonVariants } from '@/components/ui/Button'

export function Evening({ boards, id }: { boards: Board[]; id: string }) {
  const all = boards.filter((b) => b.game.eveningId === id)
  const results = all.filter(played)
  const counts = new Map<string, { player: Player; wins: number }>()
  for (const b of all) {
    for (const player of b.players) {
      if (!counts.has(player.id)) counts.set(player.id, { player, wins: 0 })
      if (played(b) && b.winners.some((s) => s.player.id === player.id)) counts.get(player.id)!.wins++
    }
  }
  const table = Array.from(counts.values()).sort((a, b) => b.wins - a.wins)
  const last = all[0]?.game
  if (!last) return null
  return (
    <section className="panel space-y-3">
      <h2 className="line">
        <MoonStar />
        Classement de la soirée
      </h2>
      <p className="muted">
        {results.length} partie{results.length > 1 ? 's' : ''} · Une victoire par gagnant, même à égalité
      </p>
      {table.map(({ player, wins }, i) => (
        <div className="line" key={player.id}>
          <b>{table.findIndex((t) => t.wins === table[i].wins) + 1}</b>
          <Pawn player={player} small />
          <strong className="grow">{player.name}</strong>
          {wins} victoire{wins > 1 ? 's' : ''}
        </div>
      ))}
      <Link
        className={buttonVariants({ className: 'w-full' })}
        to="/games/new"
        search={{ evening: id, table: last.id }}
      >
        Jeu suivant
        <ArrowRight size={17} />
      </Link>
    </section>
  )
}
