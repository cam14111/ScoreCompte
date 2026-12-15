import { useParams } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { gameModelsRepository } from '@/data/repositories/gameModelsRepository'
import { ModelForm } from '@/components/game/ModelForm'
export function ModelEditPage() {
  const { modelId } = useParams({ from: '/models/$modelId' })
  const model = useLiveQuery(
    async () => (await gameModelsRepository.getById(modelId)) ?? null,
    [modelId],
  )
  return model ? (
    <ModelForm key={model.id} existing={model} />
  ) : model === null ? (
    <p>Modèle indisponible.</p>
  ) : null
}
