import { useSearch } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { gameModelsRepository } from '@/data/repositories/gameModelsRepository'
import { ModelForm } from '@/components/game/ModelForm'
export function ModelCreatePage() {
  const { copy } = useSearch({ from: '/models/new' })
  const model = useLiveQuery(
    async () => (copy ? ((await gameModelsRepository.getById(copy)) ?? null) : null),
    [copy],
  )
  if (model === undefined) return null
  return (
    <ModelForm
      key={copy}
      variant={!!model}
      shared={model ? { ...model, name: model.name + ' · Variante' } : undefined}
    />
  )
}
