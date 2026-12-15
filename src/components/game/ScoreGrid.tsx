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
import { type Board, roundsLabel, rules, summary } from '@/data/board'
import { haptic, useStyle } from '@/state/style'
import { Appearance } from '@/app/layout/Drawer'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog'
import { Pawn } from '@/components/players/Pawn'
import { ScoreTable, rowsOf, nextCell, Total, blank, type Position } from './ScoreTable'
import pion from '@/assets/pion.png'
import de from '@/assets/de.png'

type Sheet = 'options' | 'history' | 'finish' | 'delete' | 'limit' | 'discard'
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
  const [error, warn] = useState('')
  const [undo, setUndo] = useState<Edit>()
  const [busy, lock] = useState(false)
  const writing = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const rounds = rowsOf(b)
  const at = rounds.some((r) => r.id === selection.row) ? selection : nextCell(b)
  const row = rounds.find((r) => r.id === at.row) ?? blank
  const index = rounds.indexOf(row) + 1
  const who = players.findIndex((p) => p.id === at.player)
  const player = players[who]
  const previous = row.scores.get(at.player)
  const value = raw ?? previous?.toString() ?? ''
  const valid = /^-?\d{1,7}$/.test(value)
  const last = previous === undefined && row.scores.size === players.length - 1
  const totals = game.showIntermediate !== false
  const label = game.showTurns === false ? 'Saisie' : 'Manche ' + index

  function choose(p: Position) {
    if (writing.current) return
    select(p)
    setRaw(undefined)
    warn('')
    open(undefined)
    if (classic) {
      const focusScore = () => {
        input.current?.focus()
        input.current?.select()
      }
      // Le champ reste inactif tant que l'historique est ouvert.
      if (sheet) requestAnimationFrame(focusScore)
      else focusScore()
    }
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
    warn('')
    try {
      await task()
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Impossible d’enregistrer le score.')
      open(undefined)
    } finally {
      writing.current = false
      lock(false)
    }
  }
  function save() {
    if (!valid) {
      warn('Saisis un nombre, même si le score est zéro.')
      return
    }
    void perform(async () => {
      const { after, edit } = await games.score(game.id, row.id, player.id, Number(value), previous)
      setUndo(edit)
      select(nextCell(after))
      setRaw(undefined)
      haptic()
      if (!after.partial.length && after.limit) open('limit')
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
    let v = raw ?? ''
    if (key === 'erase') v = value.slice(0, -1)
    else if (key === 'sign') v = value.startsWith('-') ? value.slice(1) : '-' + value
    else v = v.replace(/^(-?)0$/, '$1') + key
    if (/^-?\d{0,7}$/.test(v)) {
      setRaw(v)
      warn('')
    }
  }
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        sheet ||
        e.target instanceof HTMLAnchorElement ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement
      )
        return
      if (/^\d$/.test(e.key)) type(e.key)
      else if (e.key === 'Backspace') type('erase')
      else if (e.key === '-') type('sign')
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) save()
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
    <button className="next" disabled={busy} onClick={save}>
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
          <ScoreTable b={b} at={at} choose={choose} />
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
                <span className="truncate">{p.name}</span>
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
        <div className="arcStage">
          <div className="arcStrip" ref={viewport}>
            {players.map((p) => (
              <button
                key={p.id}
                aria-current={p.id === player.id ? 'true' : undefined}
                onClick={() => choose({ row: row.id, player: p.id })}
              >
                <span className="truncate">
                  <span style={{ color: p.color }}>
                    <Circle size={14} fill="currentColor" />
                  </span>
                  {p.name}
                </span>
                {totals && <Total b={b} id={p.id} />}
              </button>
            ))}
          </div>
          <div className="mascot">
            <img src={pion} alt="" />
            <h2>
              Score
              <br />
              de {player.name}
            </h2>
          </div>
          <div className="arcEntry">
            <button className="icon" aria-label="Joueur précédent" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <output
              data-empty={value === ''}
              style={{ fontSize: value.length > 4 ? 'clamp(28px,10vw,50px)' : undefined }}
            >
              {value || '0'}
              <small> pts</small>
            </output>
            <button className="icon" aria-label="Joueur suivant" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {classic ? (
        <div className="classicDock">
          <div className="line">
            <Pawn player={player} table={players} />
            <div className="min-w-0">
              <h3 className="truncate">À toi, {player.name}</h3>
              <div className="muted">
                {label} · {row.scores.size}/{players.length} scores saisis
              </div>
            </div>
          </div>
          <div className="line my-3">
            <button
              className="icon"
              aria-label="Retirer un point"
              onClick={() => setRaw(String(Math.max(-9999999, (Number(value) || 0) - 1)))}
            >
              <Minus />
            </button>
            <input
              ref={input}
              inputMode="numeric"
              placeholder="0"
              aria-label={'Score de ' + player.name}
              value={value}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                if (/^-?\d{0,7}$/.test(e.target.value)) {
                  setRaw(e.target.value)
                  warn('')
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  save()
                }
              }}
            />
            <button
              className="icon"
              aria-label="Ajouter un point"
              onClick={() => setRaw(String(Math.min(9999999, (Number(value) || 0) + 1)))}
            >
              <Plus />
            </button>
          </div>
          <div className="line">
            <button className="icon" aria-label="Inverser le signe" onClick={() => type('sign')}>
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
      <Dialog open={!!sheet} onOpenChange={() => open(undefined)}>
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
          {sheet === 'delete' && (
            <>
              <DialogTitle>
                Supprimer la manche {b.rounds.findIndex((r) => r.id === removeId) + 1} et ses scores ?
              </DialogTitle>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    const after = await games.deleteRound(game.id, removeId)
                    select(nextCell(after))
                    setRemoveId('')
                    setUndo(undefined)
                    setRaw(undefined)
                    open(undefined)
                  })
                }
              >
                Confirmer la suppression
              </Button>
            </>
          )}
          {(sheet === 'finish' || sheet === 'limit' || sheet === 'discard') && (
            <>
              <DialogTitle>
                {sheet === 'limit'
                  ? b.limit
                  : sheet === 'discard'
                    ? 'Écarter les scores incomplets ?'
                    : 'Terminer la partie ?'}
              </DialogTitle>
              {raw !== undefined && <p>Le score en cours de saisie n’est pas validé.</p>}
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
                  {totals && <p>{summary(b)}</p>}
                  <Button
                    disabled={busy}
                    className="w-full"
                    onClick={() => (pending && sheet !== 'discard' ? open('discard') : finish())}
                  >
                    {pending && sheet !== 'discard'
                      ? 'Ignorer les manches incomplètes'
                      : 'Confirmer le résultat'}
                  </Button>
                </>
              ) : (
                <>
                  <p>
                    Aucune manche complète. Tu peux reprendre plus tard ou abandonner sans modifier les
                    statistiques.
                  </p>
                  <Link className="navlink" to="/games">
                    Reprendre plus tard
                  </Link>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      if (confirm('Abandonner cette partie et retirer ses scores ?'))
                        void perform(async () => {
                          await games.softDelete(game.id)
                          await navigate({ to: '/games', replace: true })
                        })
                    }}
                  >
                    Abandonner sans compter
                  </Button>
                </>
              )}
            </>
          )}
          <Button className="w-full" variant="outline" onClick={() => open(undefined)}>
            {sheet === 'limit'
              ? 'Continuer à jouer'
              : sheet === 'options' || sheet === 'history'
                ? 'Fermer'
                : 'Retour au jeu'}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
