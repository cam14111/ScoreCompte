import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Copy, EyeOff, RotateCcw, Trash2 } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { gameModelsRepository as repo } from '@/data/repositories/gameModelsRepository'
import { RuleFields, scoring, type Template } from './Rules'
import type { GameModel } from '@/data/db'
import { useAlertDialog } from '@/contexts/AlertContext'

export function ModelForm({
  existing,
  shared,
  variant,
}: {
  existing?: GameModel
  shared?: Template
  variant?: boolean
}) {
  const source = existing ?? shared
  const [model, set] = useState<Template>({
    ...scoring(source),
    name: source?.name ?? '',
    minPlayers: source?.minPlayers ?? 2,
    maxPlayers: source?.maxPlayers ?? 6,
  })
  const [busy, lock] = useState(false)
  const navigate = useNavigate()
  const { showAlert } = useAlertDialog()
  async function run(action: () => Promise<unknown>) {
    if (busy) return
    lock(true)
    try {
      await action()
      await navigate({ to: '/models' })
    } catch (e) {
      showAlert({ type: 'error', message: String(e) })
    } finally {
      lock(false)
    }
  }
  async function save() {
    const name = model.name.trim()
    if (!name) return
    const found = (await repo.getAll(true)).find(
      (m) => m.id !== existing?.id && m.name.localeCompare(name, 'fr', { sensitivity: 'base' }) === 0,
    )
    if (found) {
      showAlert({
        message: found.isHidden
          ? 'Ce jeu est masqué dans la bibliothèque. Tu peux le réafficher ou renommer la variante.'
          : 'Ce nom existe déjà. Donne un nom distinct à ta variante.',
      })
      return
    }
    await run(() =>
      existing ? repo.update(existing.id, { ...model, name }) : repo.create({ ...model, name }),
    )
  }
  return (
    <form
      className="page narrow space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Link className="muted" to="/models">
        Retour aux modèles
      </Link>
      <h1>
        {existing
          ? 'Modifier le modèle'
          : variant
            ? 'Nouvelle variante'
            : shared
              ? 'Modèle partagé'
              : 'Nouveau modèle'}
      </h1>
      {shared && !variant && <p>Vérifie les réglages avant d’ajouter cette fiche sur ton appareil.</p>}
      <label className="block">
        Nom du modèle
        <Input
          required
          maxLength={80}
          value={model.name}
          onChange={(e) => set({ ...model, name: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {(['minPlayers', 'maxPlayers'] as const).map((k) => (
          <label key={k}>
            {k === 'minPlayers' ? 'Joueurs min.' : 'Joueurs max.'}
            <Input
              type="number"
              required
              inputMode="numeric"
              min={k === 'minPlayers' ? 2 : model.minPlayers || 2}
              max={100}
              value={model[k] || ''}
              onChange={(e) => set({ ...model, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <RuleFields value={scoring(model)} update={(rules) => set({ ...model, ...rules })} />
      <Button className="w-full" type="submit" disabled={busy || !model.name.trim()}>
        {existing ? 'Enregistrer' : shared ? 'Ajouter à mes modèles' : 'Créer le modèle'}
      </Button>
      {existing && (
        <div className="actions">
          <Link
            className={buttonVariants({ variant: 'secondary' })}
            to="/models/new"
            search={{ copy: existing.id }}
          >
            <Copy />
            Créer une variante
          </Link>
          <Button
            variant="outline"
            onClick={() =>
              run(() => (existing.isHidden ? repo.show(existing.id) : repo.hide(existing.id)))
            }
          >
            <EyeOff />
            {existing.isHidden ? 'Réafficher' : 'Masquer'}
          </Button>
          {existing.isPredefined ? (
            <Button
              variant="outline"
              onClick={() =>
                confirm('Revenir aux réglages d’origine ?') && run(() => repo.restore(existing.id))
              }
            >
              <RotateCcw />
              Réinitialiser
            </Button>
          ) : (
            <Button
              variant="destructive"
              onClick={() =>
                confirm('Supprimer ce modèle ?') &&
                run(async () => {
                  if (!(await repo.canDelete(existing.id)))
                    throw Error('Ce modèle est utilisé dans une partie en cours.')
                  await repo.softDelete(existing.id)
                })
              }
            >
              <Trash2 />
              Supprimer
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
