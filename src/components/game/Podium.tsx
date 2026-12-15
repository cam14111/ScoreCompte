import { FittedName } from '@/components/players/FittedName'
import { PlayerAvatar } from '@/components/players/PlayerAvatar'
import { Trophy } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { Player } from '@/data/db'

interface PodiumProps {
  players: Array<{
    player: Player
    score: number
    rank: number
  }>
}

export function Podium({ players }: PodiumProps) {
  const top3 = players.slice(0, 3)
  const podiumOrder = [
    top3[1], // 2nd place (left)
    top3[0], // 1st place (center)
    top3[2], // 3rd place (right)
  ].filter(Boolean)

  // Hauteurs fixes par rang : #1 le plus haut, #2 moyen, #3 le plus bas
  const heights = ['h-36', 'h-28', 'h-20'] // #1: 144px, #2: 112px, #3: 80px
  const trophyColors = ['text-yellow-500', 'text-gray-400', 'text-amber-600']

  return (
    <div className="flex items-end justify-center gap-3 py-3 podium">
      {podiumOrder.map((item) => {
        if (!item) return null
        const originalIndex = item.rank - 1

        return (
          <div key={item.player.id} className="flex flex-col items-center gap-2">
            {/* Trophy */}
            <Trophy className={cn('h-6 w-6', trophyColors[originalIndex])} />

            {/* Avatar */}
            <PlayerAvatar
              type={item.player.avatarType}
              value={item.player.avatarValue}
              color={item.player.color}
              name={item.player.name}
              size="lg"
            />

            {/* Name */}
            <p className="font-semibold text-sm text-center w-20">
              <FittedName text={item.player.name} />
            </p>

            {/* Score */}
            <p className="text-2xl font-bold">{item.score}</p>

            {/* Podium block */}
            <div
              className={cn(
                'w-20 rounded-t-lg flex items-center justify-center font-bold text-white',
                heights[originalIndex],
                originalIndex === 0
                  ? 'bg-yellow-500'
                  : originalIndex === 1
                    ? 'bg-gray-400'
                    : 'bg-amber-600',
              )}
            >
              #{item.rank}
            </div>
          </div>
        )
      })}
    </div>
  )
}
