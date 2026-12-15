import { useSyncExternalStore } from 'react'
import { settingsStore } from './settingsStore'
export const styles = { carnet: 'Carnet', arcade: 'Arcade', classique: 'Classique' }
export type Style = keyof typeof styles
const get = () => (document.documentElement.dataset.style || 'classique') as Style
const listeners = new Set<() => void>()
export function useStyle() {
  return useSyncExternalStore((cb) => {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }, get)
}
export function changeStyle(value: Style) {
  document.documentElement.dataset.style = value
  try {
    localStorage.setItem('score_style', value)
  } catch {
    /* mode privé */
  }
  // Un thème choisi explicitement reste prioritaire.
  if (!preference('app_theme')) settingsStore.applyDefault(value === 'carnet' ? 'light' : 'dark')
  else settingsStore.refresh()
  listeners.forEach((cb) => cb())
}
function preference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export const vibrationEnabled = () => preference('score_vibration') !== 'off'
export function setVibration(value: boolean) {
  try {
    localStorage.setItem('score_vibration', value ? 'on' : 'off')
  } catch {
    /* Stockage indisponible */
  }
}
export function haptic() {
  if (vibrationEnabled() && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    navigator.vibrate?.(12)
}
