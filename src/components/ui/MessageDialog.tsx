import { useId, useSyncExternalStore, type ReactNode } from 'react'
import {
  Check,
  CircleAlert,
  Dice5,
  Info,
  RefreshCw,
  RotateCcw,
  Tally5,
  Trash2,
  TriangleAlert,
  Trophy,
} from 'lucide-react'
import { answerMessage, currentMessage, subscribeToMessages, type Message } from '@/lib/messages'
import { useModal } from './Dialog'
import './messageDialog.css'

const icons = {
  error: CircleAlert,
  success: Check,
  warning: TriangleAlert,
  info: Info,
  delete: Trash2,
  restore: RotateCcw,
  update: RefreshCw,
  finish: Trophy,
}

interface Props extends Message {
  onDismiss: () => void
  children: ReactNode
}

export function MessageDialog({ title, message, type = 'info', onDismiss, children }: Props) {
  const ref = useModal()
  const id = useId()
  const Icon = icons[type]
  return (
    <dialog
      className="messageDialog"
      data-kind={type}
      ref={ref}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={id + '-title'}
      aria-describedby={id + '-message'}
      onCancel={(event) => {
        event.preventDefault()
        onDismiss()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss()
      }}
    >
      <div className="messageCard">
        <div className="messageArt" aria-hidden="true">
          <Tally5 size={25} strokeWidth={2.6} />
          <span>
            <Icon size={33} strokeWidth={2.25} />
          </span>
          <Dice5 size={23} strokeWidth={2.3} />
        </div>
        <h2 id={id + '-title'}>{title}</h2>
        <div id={id + '-message'} className="messageBody">
          {message}
        </div>
        <div className="messageActions">{children}</div>
      </div>
    </dialog>
  )
}

export function MessageHost() {
  const item = useSyncExternalStore(subscribeToMessages, currentMessage)
  if (!item) return null
  const cancel = () => answerMessage(item, false)
  return (
    <MessageDialog key={item.id} {...item} onDismiss={cancel}>
      {item.cancelText && (
        <button type="button" onClick={cancel}>
          {item.cancelText}
        </button>
      )}
      <button
        type="button"
        className={item.destructive ? 'danger' : 'primary'}
        onClick={() => answerMessage(item, true)}
      >
        {item.confirmText}
      </button>
    </MessageDialog>
  )
}
