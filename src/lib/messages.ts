import type { ReactNode } from 'react'

export type MessageType =
  'info' | 'warning' | 'success' | 'error' | 'delete' | 'restore' | 'update' | 'finish'

export interface Message {
  title: string
  message: ReactNode
  type?: MessageType
}

interface Confirmation extends Message {
  confirmText: string
  cancelText?: string
  destructive?: boolean
}

interface PendingMessage extends Confirmation {
  id: number
  resolve: (accepted: boolean) => void
}

// Les mises à jour peuvent arriver avant le montage de React ou pendant une confirmation.
// Ne jamais remplacer la question en cours ni perdre sa réponse.
const pending: PendingMessage[] = []
const listeners = new Set<() => void>()
let id = 0

export function subscribeToMessages(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const currentMessage = (): PendingMessage | undefined => pending[0]

function enqueue(options: Confirmation) {
  return new Promise<boolean>((resolve) => {
    pending.push({ ...options, id: ++id, resolve })
    listeners.forEach((notify) => notify())
  })
}

export function answerMessage(item: PendingMessage, accepted: boolean) {
  if (item !== currentMessage()) return
  pending.shift()
  listeners.forEach((notify) => notify())
  item.resolve(accepted)
}

export function askConfirmation(options: Confirmation) {
  return enqueue({ cancelText: 'Annuler', ...options })
}

export function showAlert({ buttonText, ...options }: Message & { buttonText?: string }) {
  void enqueue({ ...options, confirmText: buttonText ?? 'Compris' })
}
