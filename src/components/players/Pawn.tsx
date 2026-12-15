import type { Player } from '@/data/db'
import { PlayerAvatar } from './PlayerAvatar'

export function Pawn({
  player,
  table = [],
  small = false,
}: {
  player: Player
  table?: Player[]
  small?: boolean
}) {
  const initials = table.some((p) => p.id !== player.id && p.name[0] === player.name[0])
    ? player.name.slice(0, 2)
    : player.name.slice(0, 1).toUpperCase()
  return (
    <PlayerAvatar
      name={player.name}
      type={player.avatarType}
      value={player.avatarType === 'initial' ? initials : player.avatarValue}
      color={player.color}
      size={small ? 'sm' : 'md'}
      className="shrink-0"
    />
  )
}
export function TableAvatars({ players }: { players: Player[] }) {
  return (
    <div className="flex -space-x-1 items-center">
      {players.slice(0, 4).map((p) => (
        <Pawn key={p.id} small table={players} player={p} />
      ))}
      {players.length > 4 && <span className="pl-2">+{players.length - 4}</span>}
    </div>
  )
}
