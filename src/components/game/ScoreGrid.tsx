import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Delete,
  History,
  Undo2,
  Plus,
  Minus,
  Trophy,
  Tally5,
  Circle,
  Trash2,
  Check,
} from 'lucide-react'
import { gamesRepository as games, type Edit } from '@/data/repositories/gamesRepository'
import { type Board, papayooRemaining, roundsLabel, rules, summary } from '@/data/board'
import { haptic, useStyle } from '@/state/style'
import { Appearance } from '@/app/layout/Drawer'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog'
import { MessageDialog } from '@/components/ui/MessageDialog'
import { currentMessage, showAlert } from '@/lib/messages'
import { Pawn } from '@/components/players/Pawn'
import { ScoreTable, rowsOf, nextCell, Total, blank, type Position } from './ScoreTable'
import { ArcadePawn } from './ArcadePawn'
import { FittedName } from '@/components/players/FittedName'
import de from '@/assets/de.png'

type Sheet = 'options' | 'history' | 'finish' | 'delete' | 'limit' | 'discard' | 'abandon'
export function ScoreGrid({ board: b }: { board: Board }) {
  const { game, players } = b
  const style = useStyle()
  const classic = style === 'classique',
    paper = style === 'carnet'
  const navigate = useNavigate()
  const [sheet, open] = useState<Sheet>()
  const [selection, select] = useState<Position>(() => nextCell(b))
  const [removeId, setRemoveId] = useState('')
  const [raw, setRaw] = useState<string>()
  const [draft, setDraft] = useState<Position & { value: string }>()
  const [undo, setUndo] = useState<Edit>()
  const [busy, lock] = useState(false)
  const writing = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const inputMode = useRef<'keyboard' | 'buttons'>()
  const viewport = useRef<HTMLDivElement>(null)
  const rounds = rowsOf(b)
  const at = rounds.some((r) => r.id === selection.row) ? selection : nextCell(b)
  const row = rounds.find((r) => r.id === at.row) ?? blank
  const index = rounds.indexOf(row) + 1
  const who = players.findIndex((p) => p.id === at.player)
  const player = players[who]
  const previous = row.scores.get(at.player)
  const pendingValue =
    draft && draft.row === row.id && draft.player === at.player && previous === undefined
      ? draft.value
      : undefined
  const value = raw ?? pendingValue ?? (previous ?? papayooRemaining(b, row, at.player))?.toString() ?? ''
  const valid = /^-?\d{1,7}$/.test(value)
  const last = previous === undefined && row.scores.size === players.length - 1
  const totals = game.showIntermediate !== false
  const compact = players.length >= 5
  const columns = players.length <= 5 ? players.length : Math.ceil(players.length / 2)
  const label = game.showTurns === false ? 'Saisie' : 'Manche ' + index

  // Un changement de focus pendant le toucher ferme le clavier mobile avant le clic.
  function keepKeyboard(event: React.PointerEvent) {
    if (classic && !sheet && input.current === document.activeElement && event.button === 0) {
      event.preventDefault()
    }
  }
  function focusScore() {
    input.current?.focus({ preventScroll: true })
    input.current?.select()
  }
  function adjust(step: number) {
    if (writing.current) return
    inputMode.current = 'buttons'
    input.current?.blur()
    setRaw(String(Math.max(-9999999, Math.min(9999999, (Number(value) || 0) + step))))
  }
  function choose(p: Position) {
    if (writing.current) return
    const focus = classic && inputMode.current !== 'buttons'
    if (focus && !sheet) focusScore()
    const changed = p.row !== at.row || p.player !== at.player
    if (changed && style === 'arcade' && last) {
      // Garder le dernier score en mémoire jusqu’à la validation explicite.
      if (raw !== undefined) setDraft({ ...at, value: raw })
    } else if (changed && raw && raw !== previous?.toString()) {
      save(p)
      return
    }
    select(p)
    if (changed) setRaw(undefined)
    open(undefined)
    if (focus && sheet) requestAnimationFrame(focusScore)
  }
  useEffect(() => {
    const target = viewport.current?.querySelector<HTMLElement>('[aria-current=true]')
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (classic && document.activeElement === input.current) input.current?.select()
  }, [at.row, at.player, style, classic])
  async function perform(task: () => Promise<void>) {
    if (writing.current) return
    writing.current = true
    lock(true)
    try {
      await task()
    } catch (e) {
      showAlert({
        type: 'error',
        title: 'Enregistrement impossible',
        message: e instanceof Error ? e.message : 'Réessaie dans un instant.',
      })
      open(undefined)
    } finally {
      writing.current = false
      lock(false)
    }
  }
  function save(target?: Position) {
    if (classic && !sheet && inputMode.current === 'keyboard') focusScore()
    if (!valid) {
      showAlert({
        type: 'warning',
        title: 'Score manquant',
        message: 'Saisis un nombre, même si le score est zéro.',
        buttonText: 'Retour au jeu',
      })
      return
    }
    void perform(async () => {
      const { after, edit } = await games.score(game.id, row.id, player.id, Number(value), previous)
      if (draft?.row === row.id && draft.player === player.id) setDraft(undefined)
      setUndo(edit)
      // La première case enregistrée donne son identifiant à la ligne provisoire.
      select(
        target ? { ...target, row: target.row === row.id ? edit.roundId : target.row } : nextCell(after),
      )
      setRaw(undefined)
      haptic()
      const limit = !after.partial.length && after.limit
      open(limit ? 'limit' : undefined)
      if (!limit && sheet && classic && inputMode.current !== 'buttons')
        requestAnimationFrame(focusScore)
    })
  }
  function revert() {
    if (!undo) return
    void perform(async () => {
      const after = await games.undo(game.id, undo)
      select({
        row: after.rounds.some((r) => r.id === undo.roundId) ? undo.roundId : '',
        player: undo.playerId,
      })
      setRaw(undefined)
      setUndo(undefined)
      open(undefined)
    })
  }
  function type(key: string) {
    if (writing.current) return
    let v = raw ?? pendingValue ?? ''
    if (key === 'erase') v = value.slice(0, -1)
    else if (key === 'sign') v = value.startsWith('-') ? value.slice(1) : '-' + value
    else v = v.replace(/^(-?)0$/, '$1') + key
    if (/^-?\d{0,7}$/.test(v)) {
      setRaw(v)
    }
  }
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        sheet ||
        currentMessage() ||
        e.target instanceof HTMLAnchorElement ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement
      )
        return
      if (style === 'arcade' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))
        move(e.key === 'ArrowLeft' ? -1 : 1)
      else if (/^\d$/.test(e.key)) type(e.key)
      else if (e.key === 'Backspace') type('erase')
      else if (e.key === '-') type('sign')
      else if (e.key === 'Enter' && !(style === 'arcade' && last) && !(e.target instanceof HTMLButtonElement)) save()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })
  if (!player)
    return (
      <div className="page">
        <p>Cette table est incomplète.</p>
        <Link to="/games">Retour</Link>
      </div>
    )
  const finish = () => perform(() => games.finish(b, sheet === 'discard'))
  const move = (step: number) =>
    choose({ row: row.id, player: players[(who + step + players.length) % players.length].id })
  const history = (
    <button
      className="icon"
      aria-label="Historique des manches"
      onClick={() => {
        setRemoveId('')
        open('history')
      }}
    >
      <History />
    </button>
  )
  const undoBtn = (
    <button className="icon" aria-label="Annuler la dernière saisie" disabled={!undo} onClick={revert}>
      <Undo2 />
    </button>
  )
  const next = (
    <button className="next" disabled={busy} onPointerDown={keepKeyboard} onClick={() => save()}>
      {previous !== undefined ? 'Valider' : last ? 'Valider la manche' : 'Suivant'}
      {last || previous !== undefined ? <Check /> : <ArrowRight />}
    </button>
  )
  const name = game.gameName
  const pending = b.partial[0]
  const missing = pending
    ? players
        .filter((p) => !pending.scores.has(p.id))
        .map((p) => p.name)
        .join(', ')
    : ''
  return (
    <div className={'play ' + style}>
      <div className="playtop">
        <div className="line">
          <Link to="/games" className="icon" aria-label="Retour aux parties">
            {classic ? <ChevronLeft /> : <ArrowLeft />}
          </Link>
          {classic && <Tally5 className="text-primary" size={31} />}
          <h1 className="truncate" title={name}>
            {name}
          </h1>
          {paper && (
            <>
              <img src={de} alt="" width="68" />
              <Tally5 className="coral" size={35} />
            </>
          )}
          <div className="grow" />
          {!paper && !classic && history}
          <button className="icon" aria-label="Options de partie" onClick={() => open('options')}>
            <Ellipsis size={29} />
          </button>
        </div>
        <p className="rule">
          {classic || paper ? rules(game) : label + ' · ' + rules(game).split(' · ')[0]}
        </p>
        {(paper || classic) && (
          <div className="line justify-between headround">
            <h2>{label}</h2>
            {paper ? (
              <button
                className="coral underline font-extrabold"
                onClick={() => {
                  setRemoveId('')
                  open('history')
                }}
              >
                Historique
              </button>
            ) : (
              undoBtn
            )}
          </div>
        )}
      </div>
      {classic ? (
        <div ref={viewport} className="gridScroll">
          <ScoreTable b={b} at={at} choose={choose} onCellPointerDown={keepKeyboard} />
        </div>
      ) : paper ? (
        <div ref={viewport} className="paperScroll">
          <div className={'paperRow paperLabels ' + (!totals ? 'hideSum' : '')}>
            <span>Joueurs</span>
            {totals && <span>Total</span>}
            <span>{label}</span>
          </div>
          {players.map((p) => (
            <button
              key={p.id}
              aria-current={p.id === player.id ? 'true' : undefined}
              className={'paperRow ' + (!totals ? 'hideSum' : '')}
              onClick={() => choose({ player: p.id, row: row.id })}
            >
              <span className="line">
                <Pawn player={p} table={players} />
                <FittedName text={p.name} min={12} />
              </span>
              {totals && <Total b={b} id={p.id} />}
              <span className="entry">
                {p.id === player.id ? (
                  <span aria-live="polite">{value}</span>
                ) : (
                  (row.scores.get(p.id) ?? '–')
                )}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className={'arcStage' + (compact ? ' crowded' : '')}>
          <div
            className="arcStrip"
            ref={viewport}
            style={
              compact ? { gridTemplateColumns: 'repeat(' + columns + ', minmax(56px, 1fr))' } : undefined
            }
          >
            {players.map((p) => (
              <button
                key={p.id}
                aria-current={p.id === player.id ? 'true' : undefined}
                onClick={() => choose({ row: row.id, player: p.id })}
              >
                <span className="arcName">
                  {(!compact || !totals) && (
                    <Circle color={p.color} size={compact ? 8 : 13} fill={p.color} />
                  )}
                  <FittedName text={p.name} min={10} />
                </span>
                {totals && (
                  <span className="arcTotal">
                    {compact && <Circle color={p.color} size={9} fill={p.color} />}
                    {b.complete.length ? <Total b={b} id={p.id} /> : '–'}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="mascot">
            <ArcadePawn color={player.color} />
            <h2>
              Score
              <FittedName
                text={(/^[aàâeéèêëiîïoôuùûüœ]/i.test(player.name) ? 'd’' : 'de ') + player.name}
                min={18}
              />
            </h2>
          </div>
          <div className="arcEntry">
            <button className="icon" aria-label="Joueur précédent" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <output
              data-empty={value === ''}
              style={
                value.length > 2
                  ? { fontSize: `min(1em, calc((100cqw - 145px) / ${value.length * 0.62}))` }
                  : undefined
              }
            >
              {value}
              <small>
                <span> pts</span>
              </small>
            </output>
            <button className="icon" aria-label="Joueur suivant" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
      {classic ? (
        <div className="classicDock">
          <div className="line">
            <Pawn player={player} table={players} />
            <div className="min-w-0">
              <h3>
                <FittedName text={'À toi, ' + player.name} min={14} />
              </h3>
              <div className="muted">
                {label} · {row.scores.size}/{players.length} scores saisis
              </div>
            </div>
          </div>
          <div className="line my-3">
            <button className="icon" aria-label="Retirer un point" onClick={() => adjust(-1)}>
              <Minus />
            </button>
            <input
              ref={input}
              inputMode="numeric"
              placeholder="0"
              aria-label={'Score de ' + player.name}
              value={value}
              onFocus={(e) => {
                inputMode.current = 'keyboard'
                e.target.select()
              }}
              onChange={(e) => {
                if (/^-?\d{0,7}$/.test(e.target.value)) {
                  if (writing.current) return
                  inputMode.current = 'keyboard'
                  setRaw(e.target.value)
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  save()
                }
              }}
            />
            <button className="icon" aria-label="Ajouter un point" onClick={() => adjust(1)}>
              <Plus />
            </button>
          </div>
          <div className="line">
            <button
              className="icon"
              aria-label="Inverser le signe"
              onPointerDown={keepKeyboard}
              onClick={() => type('sign')}
            >
              <span>±</span>
            </button>
            {next}
          </div>
        </div>
      ) : (
        <div className="keyboard">
          <div className="pad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'sign', '0', 'erase'].map((k) => (
              <button
                key={k}
                aria-label={k === 'erase' ? 'Effacer' : k === 'sign' ? 'Inverser le signe' : k}
                onClick={() => type(k)}
              >
                {k === 'erase' ? <Delete /> : k === 'sign' ? <span>±</span> : k}
              </button>
            ))}
          </div>
          {next}
        </div>
      )}
      <Dialog open={sheet === 'options' || sheet === 'history'} onOpenChange={() => open(undefined)}>
        <DialogContent className="space-y-4">
          {sheet === 'options' && (
            <>
              <DialogTitle>{game.title || name}</DialogTitle>
              <p className="muted">
                {rules(game)} · {roundsLabel(b.complete.length)} jouée{b.complete.length > 1 ? 's' : ''}
              </p>
              <Button className="w-full" onClick={() => open('finish')}>
                <Trophy />
                Terminer la partie
              </Button>
              <div className="actions">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setRemoveId('')
                    open('history')
                  }}
                >
                  <History />
                  Historique
                </Button>
                <Button disabled={!undo} variant="secondary" onClick={revert}>
                  <Undo2 />
                  Annuler la saisie
                </Button>
              </div>
              <Appearance />
            </>
          )}
          {sheet === 'history' && (
            <>
              <DialogTitle>Historique des manches</DialogTitle>
              <p className="muted">
                Touche un score pour le corriger. Les totaux portent sur les manches complètes.
              </p>
              <div className="overflow-auto max-h-[45dvh]">
                <ScoreTable b={b} at={at} choose={choose} />
              </div>
              {b.rounds.length > 0 && (
                <>
                  <label className="block">
                    Manche à supprimer
                    <select value={removeId} onChange={(e) => setRemoveId(e.target.value)}>
                      <option value="" disabled>
                        Choisir une manche
                      </option>
                      {b.rounds.map((r, i) => (
                        <option key={r.id} value={r.id}>
                          Manche {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button disabled={!removeId} variant="outline" onClick={() => open('delete')}>
                    <Trash2 />
                    Supprimer la manche
                  </Button>
                </>
              )}
            </>
          )}
          <Button className="w-full" variant="outline" onClick={() => open(undefined)}>
            Fermer
          </Button>
        </DialogContent>
      </Dialog>
      {sheet === 'delete' && (
        <MessageDialog
          type="delete"
          title={`Supprimer la manche ${b.rounds.findIndex((r) => r.id === removeId) + 1} ?`}
          message="Tous les scores de cette manche seront supprimés. Les totaux seront recalculés."
          onDismiss={() => open(undefined)}
        >
          <button onClick={() => open(undefined)}>Retour au jeu</button>
          <button
            className="danger"
            disabled={busy}
            onClick={() =>
              perform(async () => {
                const after = await games.deleteRound(game.id, removeId)
                if (draft?.row === removeId) setDraft(undefined)
                select(nextCell(after))
                setRemoveId('')
                setUndo(undefined)
                setRaw(undefined)
                open(undefined)
              })
            }
          >
            Confirmer la suppression
          </button>
        </MessageDialog>
      )}
      {(sheet === 'finish' || sheet === 'limit' || sheet === 'discard') && (
        <MessageDialog
          key={sheet}
          type={sheet === 'discard' || !b.complete.length ? 'warning' : 'finish'}
          title={
            sheet === 'limit'
              ? b.limit
              : sheet === 'discard'
                ? 'Écarter les scores incomplets ?'
                : 'Terminer la partie ?'
          }
          onDismiss={() => open(undefined)}
          message={
            <>
              {(raw !== undefined || draft) && <p>Le score en cours de saisie n’est pas validé.</p>}
              {pending && (
                <p>
                  Scores manquants pour {missing}.{' '}
                  {sheet === 'discard' ? 'Toutes les manches incomplètes seront retirées.' : ''}
                </p>
              )}
              {b.complete.length ? (
                <>
                  <p>
                    {roundsLabel(b.complete.length)} validée{b.complete.length > 1 ? 's' : ''}.
                  </p>
                  {totals && (
                    <p>
                      <strong>{summary(b)}</strong>
                    </p>
                  )}
                </>
              ) : (
                <p>
                  Aucune manche complète. Tu peux reprendre plus tard ou abandonner sans modifier les
                  statistiques.
                </p>
              )}
            </>
          }
        >
          <button onClick={() => open(undefined)}>
            {sheet === 'limit' ? 'Continuer à jouer' : 'Retour au jeu'}
          </button>
          {b.complete.length ? (
            <button
              disabled={busy}
              className={sheet === 'discard' ? 'danger' : 'primary'}
              onClick={() => (pending && sheet !== 'discard' ? open('discard') : finish())}
            >
              {pending && sheet !== 'discard'
                ? 'Ignorer les manches incomplètes'
                : 'Confirmer le résultat'}
            </button>
          ) : (
            <>
              <Link className="primary" to="/games">
                Reprendre plus tard
              </Link>
              <button className="danger" onClick={() => open('abandon')}>
                Abandonner sans compter
              </button>
            </>
          )}
        </MessageDialog>
      )}
      {sheet === 'abandon' && (
        <MessageDialog
          type="delete"
          title="Abandonner la partie ?"
          message={
            <>
              La partie <strong>{name}</strong> et ses scores seront supprimés. Elle ne comptera pas dans
              les statistiques.
            </>
          }
          onDismiss={() => open('finish')}
        >
          <button onClick={() => open('finish')}>Annuler</button>
          <button
            className="danger"
            disabled={busy}
            onClick={() =>
              perform(async () => {
                await games.softDelete(game.id)
                await navigate({ to: '/games', replace: true })
              })
            }
          >
            Abandonner
          </button>
        </MessageDialog>
      )}
    </div>
  )
}
