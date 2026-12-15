import { Crown, Sigma } from 'lucide-react'
import type { Board, Round } from '@/data/board'
import { FittedName } from '@/components/players/FittedName'
import { Pawn } from '@/components/players/Pawn'
export type Position = { row: string; player: string }
export const blank: Round = { id: '', scores: new Map() }
export const rowsOf = (b: Board) =>
  b.partial.length || b.game.status === 'FINISHED' ? b.rounds : [...b.rounds, blank]
export function nextCell(b: Board): Position {
  const row = b.partial[0] ?? blank
  return { row: row.id, player: b.players.find((p) => !row.scores.has(p.id))?.id ?? '' }
}
export function Total({ b, id }: { b: Board; id: string }) {
  const win = b.winners.some((s) => s.player.id === id)
  return (
    <span className={win ? 'leading' : ''}>
      {win && <Crown size={19} aria-label="En tête" />}
      {b.ranking.find((s) => s.player.id === id)?.score ?? 0}
    </span>
  )
}
export function ScoreTable({
  b,
  at,
  choose,
  onCellPointerDown,
}: {
  b: Board
  at?: Position
  choose?: (p: Position) => void
  onCellPointerDown?: React.PointerEventHandler<HTMLButtonElement>
}) {
  const numbers = b.game.showTurns !== false
  const totals = b.game.showIntermediate !== false || !choose
  const rows = rowsOf(b)
  const count = b.players.length
  const column = b.players.some((p) => p.name.length > 7) ? 82 : 65
  return (
    <table className="scores" style={{ minWidth: Math.max(0, count * column + (numbers ? 34 : 0)) }}>
      <thead>
        <tr>
          {numbers && <th scope="col">#</th>}
          {b.players.map((p) => (
            <th key={p.id} scope="col">
              <Pawn player={p} table={b.players} />
              <FittedName text={p.name} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id}>
            {numbers && <th scope="row">{i + 1}</th>}
            {b.players.map((p) => {
              const value = r.scores.get(p.id)
              const active = at?.row === r.id && at.player === p.id
              return (
                <td key={p.id}>
                  {choose ? (
                    <button
                      aria-current={active ? 'true' : undefined}
                      aria-label={
                        'Score de ' +
                        p.name +
                        ', manche ' +
                        (i + 1) +
                        (value === undefined ? ' (vide)' : ', ' + value)
                      }
                      onPointerDown={onCellPointerDown}
                      onClick={() => choose({ row: r.id, player: p.id })}
                    >
                      {value ?? '–'}
                    </button>
                  ) : (
                    (value ?? '–')
                  )}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
      {totals && (
        <tfoot>
          <tr>
            {numbers && (
              <th>
                <Sigma size={19} />
              </th>
            )}
            {b.players.map((p) => (
              <td key={p.id}>
                <Total b={b} id={p.id} />
              </td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  )
}
