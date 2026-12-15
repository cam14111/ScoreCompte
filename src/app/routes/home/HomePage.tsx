import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Plus, MoonStar, Users, Library, History, Star, RotateCcw } from 'lucide-react'
import { readBoards, played } from '@/data/board'
import { modelLink, readModelLink } from '@/lib/modelLink'
import { gameModelsRepository } from '@/data/repositories/gameModelsRepository'
import { gamesRepository } from '@/data/repositories/gamesRepository'
import { Button, buttonVariants } from '@/components/ui/Button'
import { GameCard } from '@/components/game/GameCard'
import { Mascot } from '@/components/game/Mascot'
import { ModelForm } from '@/components/game/ModelForm'
import { TableAvatars } from '@/components/players/Pawn'
import { useState } from 'react'
import { showAlert } from '@/lib/messages'

export function HomePage() {
  const location = useLocation()
  const hash = '#' + location.hash.replace(/^#/, '')
  const boards = useLiveQuery(() => readBoards(), []) ?? []
  const models = useLiveQuery(() => gameModelsRepository.getAll(true), []) ?? []
  const navigate = useNavigate()
  const [busy, lock] = useState(false)
  if (hash.startsWith('#modele=')) {
    const shared = readModelLink(hash)
    if (!shared)
      return (
        <div className="page">
          Modèle partagé invalide.{' '}
          <Link className="underline" to="/">
            Accueil
          </Link>
        </div>
      )
    const same = models.find((m) => modelLink(m) === modelLink(shared))
    if (same)
      return (
        <div className="page narrow space-y-5">
          <h1>{same.name}</h1>
          <p>Ce modèle est déjà dans ta bibliothèque.</p>
          <Link
            className={buttonVariants()}
            to={same.isHidden ? '/models' : '/games/new'}
            search={same.isHidden ? {} : { model: same.id }}
          >
            {same.isHidden ? 'Voir les modèles masqués' : 'Jouer'}
          </Link>
        </div>
      )
    return <ModelForm shared={shared} key={hash} />
  }
  const visible = models.filter((m) => !m.isHidden)
  const recent = [...new Set(boards.map((b) => b.game.modelId))]
  const suggestions = visible
    .filter((m) => m.favorite || recent.includes(m.id))
    .sort(
      (a, b) =>
        Number(!!b.favorite) - Number(!!a.favorite) || recent.indexOf(a.id) - recent.indexOf(b.id),
    )
    .slice(0, 6)
  const featured = suggestions.length
    ? suggestions
    : visible.filter((m) => ['skyjo', '6-qui-prend', 'flip-7', 'uno'].includes(m.predefinedId ?? ''))
  const running = boards
    .filter((b) => b.game.status === 'IN_PROGRESS')
    .sort((a, b) => b.game.updatedAt - a.game.updatedAt)[0]
  const done = boards.filter(played).sort((a, b) => (b.game.finishedAt ?? 0) - (a.game.finishedAt ?? 0))
  const last = done.find((b) => b.players.every((p) => !p.deletedAt) && b.players.length >= 2)
  async function again() {
    if (!last || busy) return
    lock(true)
    try {
      const game = await gamesRepository.replay(last)
      await navigate({ to: '/games/$gameId', params: { gameId: game.id } })
    } catch (e) {
      lock(false)
      showAlert({
        type: 'error',
        title: 'Revanche indisponible',
        message: e instanceof Error ? e.message : 'Réessaie dans un instant.',
      })
    }
  }
  return (
    <div className="page home">
      <section className="space-y-5">
        <div className="welcome line justify-between">
          <div>
            <p className="eyebrow">{running ? 'Partie en cours' : 'À ton tour'}</p>
            <h1>{running ? 'On reprend ?' : 'On joue à quoi ?'}</h1>
          </div>
          <Mascot />
        </div>
        {running && <GameCard b={running} resume />}
        <div className="flex flex-col gap-2">
          <Link
            className={buttonVariants({
              variant: running ? 'secondary' : 'default',
              size: 'lg',
              className: 'primaryHome',
            })}
            to="/games/new"
          >
            <Plus />
            Nouvelle partie
            <ArrowRight className="ml-auto" />
          </Link>
          {last && (
            <Button
              variant="outline"
              className="h-auto min-h-14 whitespace-normal"
              disabled={busy}
              onClick={again}
            >
              <RotateCcw size={19} />
              <span className="grow text-left">Même table · {last.game.gameName}</span>
              <TableAvatars players={last.players} />
            </Button>
          )}
          <Link className="navlink" to="/games/new" search={{ evening: 'new' }}>
            <MoonStar />
            Nouvelle soirée
            <ArrowRight size={18} className="ml-auto" />
          </Link>
        </div>
        {featured.length > 0 && (
          <section>
            <div className="line justify-between mb-3">
              <h2>{suggestions.length ? 'Tes jeux' : 'Jeux du moment'}</h2>
              <Link className="muted underline" to="/models">
                Tous les modèles
              </Link>
            </div>
            <div className="actions">
              {featured.map((m) => (
                <Link className="chip outline-chip" to="/games/new" key={m.id} search={{ model: m.id }}>
                  {m.favorite && <Star size={16} />}
                  {m.name}
                </Link>
              ))}
            </div>
          </section>
        )}
      </section>
      <section className="space-y-5">
        <div className="seg homeNav">
          <Link to="/games">
            <History />
            Parties
          </Link>
          <Link to="/players">
            <Users />
            Joueurs
          </Link>
          <Link to="/models">
            <Library />
            Modèles
          </Link>
        </div>
        {done.length > 0 ? (
          <>
            <h2>Derniers résultats</h2>
            {done.slice(0, 3).map((b) => (
              <GameCard key={b.game.id} b={b} />
            ))}
          </>
        ) : (
          <div className="panel">
            <h2>Ta première table</h2>
            <p className="muted mt-2">
              Choisis un modèle et ajoute tes invités. Les scores sont conservés ici, même hors ligne.
            </p>
          </div>
        )}
      </section>
    </div>
  )
}
