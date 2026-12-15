import { useRef, useState, useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Home,
  Trophy,
  Users,
  Library,
  Database,
  X,
  Sun,
  Moon,
  MonitorSmartphone,
  Gamepad2,
  NotebookPen,
  Table2,
} from 'lucide-react'
import { settingsStore, type ThemePreference } from '@/state/settingsStore'
import { changeStyle, styles, useStyle, type Style, vibrationEnabled, setVibration } from '@/state/style'
import packageJson from '../../../package.json'

export function Appearance() {
  const current = useStyle()
  const [theme, setTheme] = useState(() => settingsStore.getTheme())
  const [vibrate, setVibrate] = useState(vibrationEnabled)
  const options = { carnet: NotebookPen, arcade: Gamepad2, classique: Table2 }
  const themes = {
    system: ['Système', MonitorSmartphone],
    light: ['Clair', Sun],
    dark: ['Sombre', Moon],
  } as const
  return (
    <div className="space-y-4">
      <fieldset>
        <legend>Style de jeu</legend>
        <div className="seg">
          {(Object.keys(styles) as Style[]).map((k) => {
            const Icon = options[k]
            return (
              <button
                key={k}
                aria-pressed={current === k}
                onClick={() => {
                  changeStyle(k)
                  setTheme(settingsStore.getTheme())
                }}
              >
                <Icon />
                {styles[k]}
              </button>
            )
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend>Thème</legend>
        <div className="seg">
          {(Object.keys(themes) as ThemePreference[]).map((k) => {
            const [label, Icon] = themes[k]
            return (
              <button
                key={k}
                aria-pressed={theme === k}
                onClick={() => {
                  settingsStore.setTheme(k)
                  setTheme(k)
                }}
              >
                <Icon />
                {label}
              </button>
            )
          })}
        </div>
      </fieldset>
      {'vibrate' in navigator && (
        <label className="line text-sm">
          <input
            type="checkbox"
            checked={vibrate}
            onChange={(e) => {
              setVibrate(e.target.checked)
              setVibration(e.target.checked)
            }}
          />
          Vibrer à la saisie
        </label>
      )}
    </div>
  )
}

export function Drawer({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  const items = [
    { icon: Home, label: 'Accueil', to: '/' },
    { icon: Trophy, label: 'Parties', to: '/games' },
    { icon: Users, label: 'Joueurs', to: '/players' },
    { icon: Library, label: 'Modèles de jeux', to: '/models' },
    { icon: Database, label: 'Mes données', to: '/backup' },
  ] as const
  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-label="Menu"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="min-h-full p-5 space-y-6">
        <div className="line justify-between">
          <h2>ScoreCompte</h2>
          <button className="icon" onClick={close} aria-label="Fermer le menu">
            <X />
          </button>
        </div>
        <nav>
          {items.map(({ to, label, icon: Icon }) => (
            <Link className="navlink" to={to} key={to} onClick={close} activeOptions={{ exact: true }}>
              <Icon size={20} />
              {label}
            </Link>
          ))}
        </nav>
        <Appearance />
        <p className="muted text-center">ScoreCompte v{packageJson.version}</p>
      </div>
    </dialog>
  )
}
