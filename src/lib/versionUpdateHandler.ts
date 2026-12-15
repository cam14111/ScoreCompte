import { askConfirmation, showAlert } from './messages'

let isUpdateModalShown = false

/**
 * Checks if an error is a dynamic import failure (typically caused by version updates)
 */
function isDynamicImportError(error: unknown): boolean {
  if (error instanceof Error) {
    const message = error.message.toLowerCase()
    return (
      message.includes('failed to fetch dynamically imported module') ||
      message.includes('loading chunk') ||
      message.includes('loading css chunk') ||
      message.includes('dynamically imported module')
    )
  }
  return false
}

// Le service worker et le chargement d’une page peuvent signaler la même mise à jour.
export async function offerUpdate(install?: () => Promise<void>) {
  if (isUpdateModalShown) return
  isUpdateModalShown = true
  try {
    const accepted = await askConfirmation({
      type: 'update',
      title: 'Nouvelle version disponible',
      message: install
        ? 'ScoreCompte est prêt à se mettre à jour. Termine ta saisie avant de recharger l’application.'
        : 'Recharge ScoreCompte pour ouvrir cette page avec la dernière version.',
      cancelText: 'Plus tard',
      confirmText: 'Mettre à jour',
    })
    if (!accepted) return
    if (install) await install()
    else window.location.reload()
  } catch {
    showAlert({
      type: 'error',
      title: 'Mise à jour impossible',
      message: 'Vérifie ta connexion et rouvre ScoreCompte.',
    })
  } finally {
    isUpdateModalShown = false
  }
}

/**
 * Initializes the version update handler
 * Should be called early in the application lifecycle
 */
export function initVersionUpdateHandler(): void {
  // Handle unhandled promise rejections (catches dynamic import failures)
  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    if (isDynamicImportError(event.reason)) {
      event.preventDefault()
      void offerUpdate()
    }
  })

  // Handle regular errors as fallback
  window.addEventListener('error', (event: ErrorEvent) => {
    if (isDynamicImportError(event.error)) {
      event.preventDefault()
      void offerUpdate()
    }
  })
}
