import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { QRCodeSVG } from 'qrcode.react'
import { Star, QrCode, Plus, ChevronRight, Copy } from 'lucide-react'
import { gameModelsRepository as repo } from '@/data/repositories/gameModelsRepository'
import type { GameModel } from '@/data/db'
import { modelLink } from '@/lib/modelLink'
import { Button, buttonVariants } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog'
import { rules } from '@/data/board'

export function ModelsListPage() {
  const models = useLiveQuery(() => repo.getAll(true), []) ?? []
  const [filter, set] = useState('Tous')
  const [share, setShare] = useState<GameModel>()
  const [copy, setCopy] = useState<'ready' | 'copied' | 'manual'>('ready')
  const url = share ? modelLink(share) : ''
  const shown = models
    .filter((m) =>
      filter === 'Masqués'
        ? m.isHidden
        : !m.isHidden && (filter === 'Tous' || (filter === 'Favoris' ? m.favorite : !m.isPredefined)),
    )
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name, 'fr'))
  return (
    <div className="page space-y-5">
      <div className="line justify-between">
        <h1>Modèles</h1>
        <Link className={buttonVariants()} to="/models/new">
          <Plus />
          Nouveau
        </Link>
      </div>
      <div className="seg">
        {['Tous', 'Favoris', 'Perso', 'Masqués'].map((f) => (
          <button key={f} aria-pressed={f === filter} onClick={() => set(f)}>
            {f}
          </button>
        ))}
      </div>
      <p className="muted">
        Les préréglages sont adaptables à ton édition. Compte les points ou les victoires à la table,
        puis saisis les scores.
      </p>
      {!shown.length && (
        <p>
          {filter === 'Favoris'
            ? 'Touche une étoile pour retrouver tes jeux ici.'
            : 'Aucun modèle dans cette catégorie.'}
        </p>
      )}
      <div className="catalog">
        {shown.map((m) => (
          <div key={m.id} className="panel">
            <div className="line">
              <Link className="line grow font-bold" to="/models/$modelId" params={{ modelId: m.id }}>
                {m.name}
                <ChevronRight size={16} />
              </Link>
              <button
                className="icon"
                aria-label={'Favori ' + m.name}
                aria-pressed={!!m.favorite}
                onClick={() => repo.update(m.id, { favorite: !m.favorite })}
              >
                <Star fill={m.favorite ? 'currentColor' : 'none'} />
              </button>
              <button
                className="icon"
                aria-label={'Partager ' + m.name}
                onClick={() => {
                  setCopy('ready')
                  setShare(m)
                }}
              >
                <QrCode />
              </button>
            </div>
            <p className="muted">
              {m.minPlayers} à {m.maxPlayers} joueurs · {rules(m)}
            </p>
            <div className="actions mt-3">
              {m.isHidden ? (
                <Button onClick={() => repo.show(m.id)}>Réafficher</Button>
              ) : (
                <Link
                  className={buttonVariants({ variant: 'secondary' })}
                  to="/games/new"
                  search={{ model: m.id }}
                >
                  Jouer
                </Link>
              )}
              <Link
                className={buttonVariants({ variant: 'ghost' })}
                to="/models/new"
                search={{ copy: m.id }}
              >
                <Copy size={17} />
                Variante
              </Link>
            </div>
          </div>
        ))}
      </div>
      <Dialog open={!!share} onOpenChange={() => setShare(undefined)}>
        <DialogContent className="space-y-4 text-center">
          <DialogTitle>Partager {share?.name}</DialogTitle>
          <p>
            Scanne ce code avec l’appareil photo. Seuls le nom du modèle et ses réglages sont partagés.
          </p>
          {share && (
            <QRCodeSVG className="mx-auto max-w-full h-auto" value={url} size={264} marginSize={4} />
          )}
          {copy === 'manual' ? (
            <label className="block">
              Copie ce lien pour partager le modèle
              <input
                autoFocus
                readOnly
                className="w-full border rounded-xl bg-card text-base p-3"
                value={url}
                onFocus={(event) => event.target.select()}
                onClick={(event) => event.currentTarget.select()}
              />
            </label>
          ) : (
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  setCopy('copied')
                } catch {
                  setCopy('manual')
                }
              }}
            >
              {copy === 'copied' ? 'Copié !' : 'Copier le lien'}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setShare(undefined)}>
            Fermer
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
