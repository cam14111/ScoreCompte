import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { gamesRepository } from '@/data/repositories/gamesRepository'
import { PlayerAvatar } from '@/components/players/PlayerAvatar'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/cn'
import { Trophy, Trash2, ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import { useConfirm } from '@/hooks/useDialog'
import type { Player, Turn } from '@/data/db'

interface ScoreGridProps {
  gameId: string
  onTurnComplete?: () => void
  onEditingChange?: (isEditing: boolean) => void
  onBack?: () => void
  onFinish?: () => void
}

interface PlayerColumn {
  playerId: string
  player: Player
  sortOrder: number
}

interface TurnRow {
  turn: Turn
  scores: Record<string, number>
}

const cellKey = (turnId: string, playerId: string) => `${turnId}:${playerId}`

export function ScoreGrid({ gameId, onTurnComplete, onEditingChange, onBack, onFinish }: ScoreGridProps) {
  const [players, setPlayers] = useState<PlayerColumn[]>([])
  const [turns, setTurns] = useState<TurnRow[]>([])
  const [totals, setTotals] = useState<Record<string, number>>({})
  const [editingCell, setEditingCell] = useState<{ turnId: string; playerId: string } | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [scoringMode, setScoringMode] = useState<'NORMAL' | 'INVERTED'>('NORMAL')
  const { isOpen, options, confirm, handleConfirm, handleCancel } = useConfirm()

  // L'input de saisie vit dans la barre du bas : il reste monté d'une cellule
  // à l'autre, ce qui évite au clavier mobile de se fermer entre deux scores.
  const inputRef = useRef<HTMLInputElement>(null)
  // Vrai le temps de passer d'une cellule à une autre : le blur déclenché par
  // le changement de focus ne doit pas fermer la saisie.
  const isSwitchingRef = useRef(false)
  // Cellules du tableau, pour faire défiler la cellule active dans la vue.
  const cellRefs = useRef<Map<string, HTMLTableCellElement>>(new Map())
  // Deux chargements concurrents ne doivent pas créer deux premiers tours vides.
  const firstTurnCreationRef = useRef<Promise<unknown> | null>(null)

  // Notifier le parent quand l'édition commence/termine
  useEffect(() => {
    onEditingChange?.(editingCell !== null)
  }, [editingCell, onEditingChange])

  const loadGameData = useCallback(async () => {
    const game = await gamesRepository.getById(gameId)
    if (!game) return

    setScoringMode(game.scoringMode)

    const gamePlayers = await gamesRepository.getGamePlayers(gameId)
    setPlayers(gamePlayers)

    let gameTurns = await gamesRepository.getTurns(gameId)

    // Créer automatiquement le premier tour si aucun tour n'existe
    if (gameTurns.length === 0) {
      if (!firstTurnCreationRef.current) {
        firstTurnCreationRef.current = gamesRepository.createNextTurn(gameId)
      }
      await firstTurnCreationRef.current
      gameTurns = await gamesRepository.getTurns(gameId)
    }

    const turnsWithScores = await Promise.all(
      gameTurns.map(async (turn) => {
        const scores = await gamesRepository.getTurnScores(turn.id)
        const scoresMap: Record<string, number> = {}
        scores.forEach(score => {
          scoresMap[score.playerId] = score.points
        })
        return { turn, scores: scoresMap }
      })
    )
    setTurns(turnsWithScores)

    const totalsMap = await gamesRepository.calculateTotals(gameId)
    setTotals(totalsMap)
  }, [gameId])

  useEffect(() => {
    loadGameData()
  }, [loadGameData])

  // Amener la cellule en cours de saisie dans le champ de vision (le tableau
  // défile horizontalement quand il y a beaucoup de joueurs).
  useEffect(() => {
    if (!editingCell) return
    const el = cellRefs.current.get(cellKey(editingCell.turnId, editingCell.playerId))
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [editingCell])

  const focusInput = () => {
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      el.focus()
      el.select()
    })
  }

  /** Enregistre la valeur en cours de saisie (sans rien changer au focus). */
  const persistCurrentValue = async () => {
    if (!editingCell) return
    const raw = inputValue.trim()
    // Une saisie vide (ou un simple « - ») n'écrase pas la cellule
    if (raw === '' || raw === '-') return
    await gamesRepository.setTurnScore(editingCell.turnId, editingCell.playerId, parseInt(raw, 10) || 0)
    await loadGameData()
  }

  const startEditing = async (turnId: string, playerId: string, currentValue?: number) => {
    if (editingCell?.turnId === turnId && editingCell?.playerId === playerId) {
      focusInput()
      return
    }

    if (editingCell) {
      isSwitchingRef.current = true
      await persistCurrentValue()
    }

    setEditingCell({ turnId, playerId })
    setInputValue(currentValue !== undefined ? String(currentValue) : '')
    focusInput()
    requestAnimationFrame(() => {
      isSwitchingRef.current = false
    })
  }

  const stopEditing = () => {
    setEditingCell(null)
    setInputValue('')
  }

  /** Valide la saisie puis passe automatiquement au score suivant. */
  const handleSaveAndAdvance = async () => {
    if (!editingCell) return

    const currentTurnId = editingCell.turnId
    const currentPlayerId = editingCell.playerId
    const currentPlayerIndex = players.findIndex(p => p.playerId === currentPlayerId)
    const currentTurnIndex = turns.findIndex(t => t.turn.id === currentTurnId)

    if (currentTurnIndex === -1 || currentPlayerIndex === -1) return

    isSwitchingRef.current = true
    await persistCurrentValue()

    // Récupérer les scores actuels du tour après sauvegarde
    const currentTurnScores = await gamesRepository.getTurnScores(currentTurnId)
    const filledPlayerIds = new Set(currentTurnScores.map(s => s.playerId))
    const allScoresEntered = filledPlayerIds.size === players.length

    let nextTurnId: string | undefined
    let nextPlayerId: string | undefined

    // Chercher le prochain score non renseigné (après le joueur actuel)
    for (let i = currentPlayerIndex + 1; i < players.length; i++) {
      if (!filledPlayerIds.has(players[i].playerId)) {
        nextTurnId = currentTurnId
        nextPlayerId = players[i].playerId
        break
      }
    }

    // Si pas trouvé, chercher un score non renseigné avant le joueur actuel
    if (!nextPlayerId) {
      for (let i = 0; i < currentPlayerIndex; i++) {
        if (!filledPlayerIds.has(players[i].playerId)) {
          nextTurnId = currentTurnId
          nextPlayerId = players[i].playerId
          break
        }
      }
    }

    // Le tour est complet : on passe à la suite
    if (!nextPlayerId && allScoresEntered) {
      // Recharger d'abord pour avoir les données à jour
      await loadGameData()

      // Vérifier les conditions de fin AVANT de continuer
      const endCheck = await gamesRepository.checkEndConditions(gameId)

      // Si la partie devrait se terminer, notifier et ne pas créer de nouveau tour
      if (endCheck.shouldEnd && onTurnComplete) {
        await onTurnComplete()
        // Ne pas créer de nouveau tour ni changer le focus
        isSwitchingRef.current = false
        stopEditing()
        return
      }

      // Reprendre un tour suivant déjà existant mais incomplet
      // (ex. après « Continuer et ignorer ») plutôt que d'en empiler un vide
      const existingTurns = await gamesRepository.getTurns(gameId)
      const currentIndex = existingTurns.findIndex(t => t.id === currentTurnId)

      for (let i = currentIndex + 1; i < existingTurns.length && !nextPlayerId; i++) {
        const turnScores = await gamesRepository.getTurnScores(existingTurns[i].id)
        const filled = new Set(turnScores.map(s => s.playerId))
        const missing = players.find(p => !filled.has(p.playerId))
        if (missing) {
          nextTurnId = existingTurns[i].id
          nextPlayerId = missing.playerId
        }
      }

      // Sinon, créer le tour suivant
      if (!nextPlayerId) {
        const newTurn = await gamesRepository.createNextTurn(gameId)
        nextTurnId = newTurn.id
        nextPlayerId = players[0].playerId
      }

      // Recharger à nouveau pour obtenir le nouveau tour
      await loadGameData()
    }

    if (nextTurnId && nextPlayerId) {
      setEditingCell({ turnId: nextTurnId, playerId: nextPlayerId })
      setInputValue('')
      focusInput()
      requestAnimationFrame(() => {
        isSwitchingRef.current = false
      })
    } else {
      // Plus rien à saisir : on referme la saisie
      isSwitchingRef.current = false
      stopEditing()
    }
  }

  const handleBlur = async () => {
    // Changement de cellule en cours : ne pas fermer la saisie
    if (isSwitchingRef.current) return
    await persistCurrentValue()
    stopEditing()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSaveAndAdvance()
    } else if (e.key === 'Escape') {
      stopEditing()
    }
  }

  const handleToggleSign = () => {
    setInputValue(prev => {
      if (prev === '' || prev === '0') return '-'
      if (prev.startsWith('-')) return prev.slice(1)
      return '-' + prev
    })
    inputRef.current?.focus()
  }

  const handleDeleteTurn = async (turnId: string) => {
    const confirmed = await confirm({
      title: 'Supprimer le tour',
      message: 'Êtes-vous sûr de vouloir supprimer ce tour ?',
      destructive: true,
      confirmText: 'Supprimer',
      cancelText: 'Annuler'
    })

    if (confirmed) {
      await gamesRepository.deleteTurn(turnId)
      loadGameData()
    }
  }

  const getWinnerIds = (): string[] => {
    const entries = Object.entries(totals)
    if (entries.length === 0) return []

    if (scoringMode === 'INVERTED') {
      const minScore = Math.min(...entries.map(([, score]) => score))
      return entries.filter(([, score]) => score === minScore).map(([id]) => id)
    } else {
      const maxScore = Math.max(...entries.map(([, score]) => score))
      return entries.filter(([, score]) => score === maxScore).map(([id]) => id)
    }
  }

  const winnerIds = getWinnerIds()

  // === Contexte de la saisie en cours (affiché dans la barre du bas) ===
  const editingContext = useMemo(() => {
    if (!editingCell) return null

    const turnIndex = turns.findIndex(t => t.turn.id === editingCell.turnId)
    const playerColumn = players.find(p => p.playerId === editingCell.playerId)
    if (turnIndex === -1 || !playerColumn) return null

    const turnScores = turns[turnIndex].scores
    const filledCount = players.filter(p => turnScores[p.playerId] !== undefined).length
    const remainingOthers = players.filter(
      p => p.playerId !== editingCell.playerId && turnScores[p.playerId] === undefined
    ).length

    return {
      turnNumber: turnIndex + 1,
      player: playerColumn.player,
      filledCount,
      isLastOfTurn: remainingOthers === 0,
    }
  }, [editingCell, turns, players])

  const hasAnyScore = turns.some(({ scores }) => Object.keys(scores).length > 0)

  return (
    <>
      <ConfirmDialog
        open={isOpen}
        onOpenChange={handleCancel}
        title={options?.title}
        message={options?.message || ''}
        confirmText={options?.confirmText}
        cancelText={options?.cancelText}
        destructive={options?.destructive}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
      <div className="h-full flex flex-col">
        {/* Single scroll container for the entire table */}
        <div className="flex-1 overflow-auto min-h-0">
          {/* border-separate (et non border-collapse) : c'est la seule façon
              d'obtenir un en-tête, un pied et une colonne collants qui restent
              alignés et gardent leurs bordures pendant le défilement. */}
          <table
            className="w-full border-separate border-spacing-0"
            style={{ minWidth: `${48 + players.length * 80 + 48}px` }}
          >
            <colgroup>
              <col style={{ width: '48px', minWidth: '48px' }} />
              {players.map(({ playerId }) => (
                <col key={playerId} style={{ width: '80px', minWidth: '80px' }} />
              ))}
              <col style={{ width: '48px', minWidth: '48px' }} />
            </colgroup>
            {/* Sticky Header */}
            <thead className="sticky top-0 z-20">
              <tr>
                <th
                  className="sticky left-0 z-30 border-l border-t border-b border-r p-2 text-center font-medium"
                  style={{ backgroundColor: 'hsl(var(--muted))' }}
                >
                  #
                </th>
                {players.map(({ playerId, player }) => {
                  const isActiveColumn = editingCell?.playerId === playerId
                  return (
                    <th
                      key={playerId}
                      className="border-t border-b border-r p-0"
                      // Fond opaque obligatoire : l'en-tête est collant, les lignes
                      // défilent dessous. La surbrillance est portée par le contenu.
                      style={{ backgroundColor: 'hsl(var(--card))' }}
                      aria-current={isActiveColumn ? 'true' : undefined}
                    >
                      <div
                        className={cn(
                          'h-full p-2 flex flex-col items-center gap-1 transition-colors',
                          isActiveColumn && 'bg-primary/20'
                        )}
                      >
                        <PlayerAvatar
                          type={player.avatarType}
                          value={player.avatarValue}
                          color={player.color}
                          name={player.name}
                          size="sm"
                        />
                        <span
                          className={cn(
                            'text-xs font-medium truncate max-w-[70px]',
                            isActiveColumn && 'text-primary font-semibold'
                          )}
                        >
                          {player.name}
                        </span>
                      </div>
                    </th>
                  )
                })}
                <th
                  className="border-t border-b border-r p-2"
                  style={{ backgroundColor: 'hsl(var(--muted))' }}
                ></th>
              </tr>
            </thead>
            {/* Score Rows */}
            <tbody>
              {turns.map(({ turn, scores }, index) => {
                const isActiveRow = editingCell?.turnId === turn.id
                return (
                  <tr key={turn.id}>
                    <td
                      className="sticky left-0 z-10 border-l border-b border-r p-0 text-center font-medium"
                      style={{ backgroundColor: 'hsl(var(--card))' }}
                    >
                      {/* Fond opaque + calque de surbrillance : la colonne collante
                          ne doit pas laisser transparaître les cellules qui défilent */}
                      <div
                        className={cn(
                          'min-h-[44px] flex items-center justify-center transition-colors',
                          isActiveRow ? 'bg-primary/20 text-primary font-bold' : 'text-muted-foreground'
                        )}
                      >
                        {index + 1}
                      </div>
                    </td>
                    {players.map(({ playerId, player }) => {
                      const isEditing = isActiveRow && editingCell?.playerId === playerId
                      const isActiveColumn = editingCell?.playerId === playerId
                      const value = scores[playerId]
                      const isEmpty = value === undefined

                      return (
                        <td
                          key={playerId}
                          ref={(el) => {
                            if (el) cellRefs.current.set(cellKey(turn.id, playerId), el)
                            else cellRefs.current.delete(cellKey(turn.id, playerId))
                          }}
                          className={cn(
                            // Les marges de défilement compensent l'en-tête et le
                            // pied de tableau collants lors du scrollIntoView
                            'border-b border-r p-0 text-center cursor-pointer transition-colors touch-manipulation no-tap-highlight scroll-mt-[84px] scroll-mb-[60px]',
                            isEditing && 'bg-primary text-primary-foreground',
                            !isEditing && isActiveRow && 'bg-primary/10',
                            !isEditing && !isActiveRow && isActiveColumn && 'bg-primary/5'
                          )}
                          style={{
                            backgroundColor:
                              isEditing || isActiveRow || isActiveColumn ? undefined : 'hsl(var(--card))'
                          }}
                          // Empêche le clavier de se fermer quand on passe
                          // d'une cellule à l'autre pendant la saisie
                          onMouseDown={(e) => {
                            if (editingCell) e.preventDefault()
                          }}
                          onClick={() => startEditing(turn.id, playerId, value)}
                          aria-label={`Score de ${player.name}, tour ${index + 1}${isEmpty ? ' (non saisi)' : `: ${value}`}`}
                        >
                          <div className="px-2 py-2 min-h-[44px] flex items-center justify-center">
                            {isEditing ? (
                              <span className="text-lg font-bold tabular-nums">
                                {inputValue === '' || inputValue === '-' ? (
                                  <span className="opacity-70">{inputValue || '_'}</span>
                                ) : (
                                  inputValue
                                )}
                              </span>
                            ) : isEmpty ? (
                              <span className="text-muted-foreground/50">–</span>
                            ) : (
                              <span className="tabular-nums">{value}</span>
                            )}
                          </div>
                        </td>
                      )
                    })}
                    <td className="border-b border-r p-1" style={{ backgroundColor: 'hsl(var(--muted))' }}>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onMouseDown={(e) => {
                          if (editingCell) e.preventDefault()
                        }}
                        onClick={() => handleDeleteTurn(turn.id)}
                        aria-label={`Supprimer le tour ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            {/* Sticky Footer */}
            <tfoot className="sticky bottom-0 z-20">
              <tr className="font-bold">
                <td
                  className="sticky left-0 z-30 border-l border-t border-b border-r p-0 text-center"
                  style={{ backgroundColor: 'hsl(var(--muted))' }}
                >
                  <div className="h-11 flex items-center justify-center">
                    <Trophy className="h-4 w-4" />
                  </div>
                </td>
                {players.map(({ playerId }) => {
                  const isWinner = winnerIds.includes(playerId)
                  return (
                    <td
                      key={playerId}
                      className="border-t border-b border-r p-0 text-center text-lg"
                      style={{ backgroundColor: 'hsl(var(--card))' }}
                    >
                      {/* Hauteur fixe et fond porté par le contenu : dans un pied
                          de tableau collant, des cellules de hauteurs différentes
                          se désalignent au défilement */}
                      <div
                        className={cn(
                          'h-11 flex items-center justify-center gap-1 px-1',
                          isWinner && 'bg-yellow-500/20'
                        )}
                      >
                        {isWinner && <Trophy className="h-4 w-4 shrink-0 text-yellow-500" />}
                        <span className="tabular-nums">{totals[playerId] || 0}</span>
                      </div>
                    </td>
                  )
                })}
                <td
                  className="border-t border-b border-r"
                  style={{ backgroundColor: 'hsl(var(--muted))' }}
                ></td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Barre de saisie — remplace les actions pendant l'édition */}
        {editingContext ? (
          <div className="border-t bg-card px-3 py-3 safe-bottom">
            {/* Qui / quel tour : le contexte manquant quand le clavier masque le tableau */}
            <div className="flex items-center gap-2 mb-2">
              <PlayerAvatar
                type={editingContext.player.avatarType}
                value={editingContext.player.avatarValue}
                color={editingContext.player.color}
                name={editingContext.player.name}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-tight truncate">
                  {editingContext.player.name}
                </p>
                <p className="text-xs text-muted-foreground leading-tight">
                  Tour {editingContext.turnNumber} · {editingContext.filledCount}/{players.length} saisis
                </p>
              </div>
              <button
                type="button"
                className="h-9 w-9 shrink-0 rounded-md flex items-center justify-center text-muted-foreground hover:bg-accent active:bg-accent touch-manipulation no-tap-highlight"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleBlur}
                aria-label="Fermer la saisie"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className="h-12 w-14 shrink-0 rounded-md border border-input bg-background text-base font-semibold hover:bg-accent active:bg-accent touch-manipulation no-tap-highlight"
                onMouseDown={(e) => {
                  e.preventDefault() // Empêche le blur de l'input
                  handleToggleSign()
                }}
                tabIndex={-1}
                aria-label="Inverser le signe du score"
              >
                +/–
              </button>
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                enterKeyHint="next"
                pattern="-?[0-9]*"
                placeholder="0"
                className="flex-1 min-w-0 h-12 rounded-md border-2 border-primary bg-background px-3 text-center text-2xl font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                value={inputValue}
                onChange={(e) => {
                  // Accepte les chiffres et le signe moins au début
                  const val = e.target.value
                  if (val === '' || val === '-' || /^-?\d*$/.test(val)) {
                    setInputValue(val)
                  }
                }}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                onFocus={(e) => e.target.select()}
                autoFocus
                aria-label={`Score de ${editingContext.player.name} au tour ${editingContext.turnNumber}`}
              />
              <Button
                className="h-12 shrink-0 px-4"
                onMouseDown={(e) => e.preventDefault()} // Empêche le blur de l'input
                onClick={handleSaveAndAdvance}
              >
                {editingContext.isLastOfTurn ? (
                  <>
                    <Check className="h-5 w-5" />
                    Valider
                  </>
                ) : (
                  <>
                    Suivant
                    <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : (
          <div className="border-t p-4 bg-card safe-bottom">
            {!hasAnyScore && (
              <p className="mb-3 text-center text-sm text-muted-foreground">
                Touchez une case du tableau pour saisir un score
              </p>
            )}
            <div className="flex gap-3">
              <Button
                onClick={onBack}
                variant="outline"
                className="flex-1"
                size="lg"
              >
                <ArrowLeft className="h-5 w-5 mr-2" />
                Retour
              </Button>
              <Button
                onClick={onFinish}
                className="flex-1"
                size="lg"
              >
                <Trophy className="h-5 w-5 mr-2" />
                Terminer
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
