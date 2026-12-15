import { PLAYER_NAME_MAX, validPlayerName } from '@/lib/playerName'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Plus, Check, Star, Users, ChevronDown, X } from 'lucide-react'
import { gamesRepository as games } from '@/data/repositories/gamesRepository'
import { gameModelsRepository as models } from '@/data/repositories/gameModelsRepository'
import { playersRepository } from '@/data/repositories/playersRepository'
import { db, type GameModel, type Player, generateId } from '@/data/db'
import { readBoards, rules, type Board } from '@/data/board'
import { showAlert } from '@/lib/messages'
import { scoring, RuleFields } from '@/components/game/Rules'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Pawn } from '@/components/players/Pawn'
import { PLAYER_COLORS } from '@/lib/colors'

type Draft = { model: string; ids: string[]; title: string; config: ReturnType<typeof scoring> }
const free = { id: 'free', name: 'Partie libre', minPlayers: 2, maxPlayers: 100, ...scoring() }
function draft(model?: GameModel, ids: string[] = []): Draft {
  return { model: model?.id ?? '', ids, title: '', config: scoring(model) }
}
export function GameCreatePage() {
  const params = useSearch({ from: '/games/new' })
  const data = useLiveQuery(
    async () => ({
      library: await models.getAll(),
      people: await playersRepository.getAll(),
      boards: await readBoards(),
    }),
    [],
  )
  if (!data) return null
  return <Setup key={JSON.stringify(params)} {...data} {...params} />
}

function Setup({
  people,
  boards,
  library,
  model,
  evening,
  table,
}: {
  people: Player[]
  boards: Board[]
  library: GameModel[]
  model?: string
  evening?: string
  table?: string
}) {
  const navigate = useNavigate()
  const storage = ['table-v3', model, evening, table].join(':')
  const previous = boards.find((b) => b.game.id === table) ?? boards[0]
  const last = previous?.players.filter((p) => !p.deletedAt).map((p) => p.id) ?? []
  const [form, set] = useState<Draft>(() => {
    try {
      const saved = sessionStorage.getItem(storage)
      if (saved) {
        const v: Draft = JSON.parse(saved)
        return { ...v, ids: v.ids.filter((id) => people.some((p) => p.id === id)) }
      }
    } catch {
      /* Brouillon indisponible */
    }
    return draft(
      library.find((m) => m.id === model),
      table ? last : [],
    )
  })
  const [guest, enter] = useState('')
  const [invalidGuest, setInvalidGuest] = useState('')
  const [busy, lock] = useState(false)
  const [picking, pick] = useState(!form.model)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    try {
      sessionStorage.setItem(storage, JSON.stringify(form))
    } catch {
      /* Stockage indisponible */
    }
  }, [form, storage])
  const selected = form.model === 'free' ? free : library.find((m) => m.id === form.model)
  const ids = form.ids
  const invalidLimit = [form.config.scoreLimit, form.config.turnLimit].some(
    (v) => v !== undefined && (!Number.isSafeInteger(v) || v < 1 || v > 9999999),
  )
  const min = selected?.minPlayers ?? 2,
    max = selected?.maxPlayers ?? 100
  const chosen = ids.map((id) => people.find((p) => p.id === id)).filter((p): p is Player => !!p)
  const favorite = library.filter((m) => m.favorite)
  const recent = [...new Set(boards.map((b) => b.game.modelId))]
    .map((id) => library.find((m) => m.id === id))
    .filter((m): m is GameModel => !!m && !m.favorite)
    .slice(0, 5)
  const rest = library
    .filter((m) => !m.favorite && !recent.includes(m))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  function choose(id: string) {
    const game = library.find((m) => m.id === id)
    set({ ...draft(game, ids), model: id })
    pick(false)
  }
  function toggle(id: string) {
    if (ids.includes(id)) set({ ...form, ids: ids.filter((i) => i !== id) })
    else if (ids.length < max) set({ ...form, ids: [...ids, id] })
  }
  async function add() {
    if (busy) return
    const names = [
      ...new Set(
        guest
          .split(/[,;\n]+/)
          .map((n) => n.trim())
          .filter(Boolean),
      ),
    ]
    if (!names.length) return
    const tooLong = names.find(
      (name) =>
        !validPlayerName(name) &&
        !people.some((p) => p.name.localeCompare(name, 'fr', { sensitivity: 'accent' }) === 0),
    )
    if (tooLong) {
      setInvalidGuest(tooLong)
      input.current?.focus()
      return
    }
    const fresh = names.filter(
      (name) => !chosen.some((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase()),
    )
    if (fresh.length + ids.length > max) {
      showAlert({
        type: 'warning',
        title: 'Table complète',
        message: 'Cette table accepte au maximum ' + max + ' joueurs.',
      })
      return
    }
    lock(true)
    try {
      const colors = [1, 10, 12, 7, 3, 14, 0, 5, 11, 8, 2, 4, 6, 9, 13, 15, 16].map(
        (i) => PLAYER_COLORS[i].value,
      )
      const added = await db.transaction('rw', db.players, async () => {
        const members = [...people]
        const next = new Set(ids)
        for (const name of names) {
          const found = members.find(
            (p) => p.name.localeCompare(name, 'fr', { sensitivity: 'accent' }) === 0,
          )
          if (found) {
            next.add(found.id)
            continue
          }
          const color =
            colors.find((c) => !members.some((p) => p.color === c)) ??
            colors[members.length % colors.length]
          const p = await playersRepository.create({
            name,
            color,
            avatarType: 'initial',
            avatarValue: name[0].toUpperCase(),
          })
          members.push(p)
          next.add(p.id)
        }
        return [...next]
      })
      set({ ...form, ids: added })
      enter('')
      input.current?.focus()
    } catch {
      showAlert({
        type: 'error',
        title: 'Ajout impossible',
        message: 'Vérifie les prénoms des invités et réessaie.',
      })
    } finally {
      lock(false)
    }
  }
  async function start() {
    if (!selected || invalidLimit || busy || ids.length < min || ids.length > max) return
    lock(true)
    try {
      const game = await games.create({
        ...form.config,
        playerIds: ids,
        modelId: form.model === 'free' ? undefined : selected.id,
        gameName: selected.name,
        title: form.title.trim() || undefined,
        eveningId: evening === 'new' ? generateId() : evening,
      })
      try {
        sessionStorage.removeItem(storage)
      } catch {
        /* Stockage indisponible */
      }
      await navigate({ to: '/games/$gameId', params: { gameId: game.id }, replace: true })
    } catch (e) {
      lock(false)
      showAlert({
        type: 'error',
        title: 'Partie impossible à créer',
        message: e instanceof Error ? e.message : 'Réessaie dans un instant.',
      })
    }
  }
  const gap = min - ids.length
  return (
    <div className="page narrow setup space-y-5">
      <h1>{evening ? (evening === 'new' ? 'Nouvelle soirée' : 'Jeu suivant') : 'Nouvelle partie'}</h1>
      {evening && (
        <p className="muted">
          Classement de la soirée · Une victoire par gagnant, même en cas d’égalité.
        </p>
      )}
      <section className="space-y-3">
        <h2>À quoi on joue ?</h2>
        {selected && !picking ? (
          <button className="panel line w-full text-left" onClick={() => pick(true)}>
            <span className="grow">
              <strong className="text-xl">{selected.name}</strong>
              <span className="muted block">
                {min} à {max} joueurs · {rules(form.config)}
              </span>
            </span>
            <ChevronDown />
          </button>
        ) : (
          <>
            {favorite.length > 0 && (
              <div className="actions">
                {favorite.map((m) => (
                  <Button variant="secondary" key={m.id} onClick={() => choose(m.id)}>
                    <Star size={16} />
                    {m.name}
                  </Button>
                ))}
              </div>
            )}
            <label className="block">
              <span className="sr-only">Choisir un modèle</span>
              <select value={selected?.id ?? ''} onChange={(e) => choose(e.target.value)}>
                <option disabled value="">
                  Choisir un modèle
                </option>
                <option value="free">Partie libre</option>
                {(
                  [
                    ['Favoris', favorite],
                    ['Récents', recent],
                    ['Tous les autres jeux', rest],
                  ] as const
                ).map(([label, list]) =>
                  list.length ? (
                    <optgroup key={label} label={label}>
                      {list.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null,
                )}
              </select>
            </label>
            <div className="actions">
              {(recent.length
                ? recent
                : library.filter(
                    (m) =>
                      ['skyjo', '6-qui-prend', 'flip-7'].includes(m.predefinedId ?? '') && !m.favorite,
                  )
              ).map((m) => (
                <Button key={m.id} variant="outline" onClick={() => choose(m.id)}>
                  {m.name}
                </Button>
              ))}
              {selected && (
                <Button variant="ghost" onClick={() => pick(false)}>
                  Garder {selected.name}
                </Button>
              )}
            </div>
            <Link className="muted underline" to="/models">
              Gérer mes modèles
            </Link>
          </>
        )}
        {selected && (
          <details className="fold">
            <summary>Réglages de cette partie</summary>
            <RuleFields value={form.config} update={(config) => set({ ...form, config })} />
            <label className="block mt-4">
              Titre facultatif
              <Input
                value={form.title}
                maxLength={70}
                onChange={(e) => set({ ...form, title: e.target.value })}
              />
            </label>
          </details>
        )}
      </section>
      <section className="space-y-3">
        <div className="line justify-between">
          <h2>À table · {ids.length}</h2>
          {last.length > 1 && (
            <Button variant="secondary" onClick={() => set({ ...form, ids: last })}>
              <Users size={16} />
              Même table
            </Button>
          )}
        </div>
        <div className="actions">
          {chosen.map((p) => (
            <button
              className="chip"
              key={p.id}
              onClick={() => toggle(p.id)}
              aria-label={'Retirer ' + p.name}
            >
              <Pawn player={p} table={chosen} small />
              {p.name}
              <X size={15} />
            </button>
          ))}
        </div>
        <form
          className="line"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <Input
            ref={input}
            aria-label="Prénoms des invités"
            placeholder="Léa, Lou, Nina…"
            value={guest}
            maxLength={260}
            aria-describedby="guest-hint"
            aria-invalid={!!invalidGuest}
            onChange={(e) => {
              enter(e.target.value)
              setInvalidGuest('')
            }}
          />
          <Button type="submit" variant="secondary" disabled={!guest.trim() || busy}>
            <Plus size={18} />
            Invité
          </Button>
        </form>
        {invalidGuest && (
          <p role="alert" className="notice">
            Raccourcis « {invalidGuest} » à {PLAYER_NAME_MAX} caractères maximum.
          </p>
        )}
        <p className="muted" id="guest-hint">
          Sépare les prénoms par des virgules, {PLAYER_NAME_MAX} caractères maximum par prénom. Les
          nouveaux joueurs seront gardés sur cet appareil.
        </p>
        <div className="actions">
          {people
            .filter((p) => !ids.includes(p.id))
            .map((p) => (
              <button
                className="chip outline-chip"
                disabled={ids.length >= max}
                key={p.id}
                onClick={() => toggle(p.id)}
              >
                <Pawn player={p} small table={people} />
                {p.name}
              </button>
            ))}
        </div>
      </section>
      <div className="sticky-action">
        {invalidLimit && (
          <p role="alert">
            Choisis des limites entières entre 1 et 9 999 999 ou laisse les champs vides.
          </p>
        )}
        <Button
          className="w-full"
          disabled={busy || invalidLimit || !selected || !!guest.trim() || gap > 0 || ids.length > max}
          onClick={start}
        >
          {!selected ? (
            'Choisir un jeu'
          ) : guest.trim() ? (
            'Valider les invités'
          ) : gap > 0 ? (
            'Encore ' + gap + ' joueur' + (gap > 1 ? 's' : '')
          ) : ids.length > max ? (
            'Maximum ' + max + ' joueurs'
          ) : (
            <>
              <Check size={18} />
              Démarrer la partie
              <ArrowRight size={18} />
            </>
          )}
        </Button>
      </div>
    </div>
  )
}
