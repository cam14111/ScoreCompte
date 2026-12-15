import type { GameModel } from '@/data/db'
import { Switch } from '@/components/ui/Switch'
import { Input } from '@/components/ui/Input'

export type Rules = Pick<
  GameModel,
  'scoringMode' | 'scoreLimit' | 'turnLimit' | 'showTurns' | 'showIntermediate'
>
export type Template = Rules & Pick<GameModel, 'name' | 'minPlayers' | 'maxPlayers'>
export function scoring(model?: Rules): Rules {
  return {
    scoringMode: model?.scoringMode ?? 'NORMAL',
    scoreLimit: model?.scoreLimit,
    turnLimit: model?.turnLimit,
    showTurns: model?.showTurns ?? true,
    showIntermediate: model?.showIntermediate ?? true,
  }
}
export function RuleFields({ value, update }: { value: Rules; update: (value: Rules) => void }) {
  const set = (change: Partial<Rules>) => update({ ...value, ...change })
  return (
    <div className="space-y-4">
      <fieldset>
        <legend>Qui gagne ?</legend>
        <div className="seg">
          <button
            type="button"
            aria-pressed={value.scoringMode === 'NORMAL'}
            onClick={() => set({ scoringMode: 'NORMAL' })}
          >
            Le plus grand total
          </button>
          <button
            type="button"
            aria-pressed={value.scoringMode === 'INVERTED'}
            onClick={() => set({ scoringMode: 'INVERTED' })}
          >
            Le plus petit total
          </button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Quand termine-t-on ?</legend>
        <div className="grid grid-cols-2 gap-3">
          {(['scoreLimit', 'turnLimit'] as const).map((key) => (
            <label key={key}>
              {key === 'scoreLimit' ? 'Seuil en points' : 'Manches'}
              <Input
                type="number"
                min={1}
                max={9999999}
                inputMode="numeric"
                placeholder="Libre"
                value={value[key] ?? ''}
                onChange={(e) =>
                  set({ [key]: e.target.value === '' ? undefined : e.target.valueAsNumber })
                }
              />
            </label>
          ))}
        </div>
        <p className="muted mt-2">
          La première limite atteinte déclenche une proposition de fin de partie après la manche.
        </p>
      </fieldset>
      {(['showTurns', 'showIntermediate'] as const).map((key) => {
        const name = key === 'showTurns' ? 'Numéros de manche' : 'Totaux intermédiaires'
        return (
          <div className="line justify-between" key={key}>
            {name}
            <Switch aria-label={name} checked={value[key]} onCheckedChange={(v) => set({ [key]: v })} />
          </div>
        )
      })}
    </div>
  )
}
