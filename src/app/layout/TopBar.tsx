import { Menu, Palette, Tally5 } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { styles, useStyle } from '@/state/style'

export function TopBar({ onMenuClick }: { onMenuClick: () => void }) {
  const style = useStyle()
  return (
    <header className="bar">
      <div className="line">
        <button className="icon" aria-label="Ouvrir le menu" onClick={onMenuClick}>
          <Menu />
        </button>
        <Link to="/" className="brand">
          <Tally5 size={28} />
          ScoreCompte
        </Link>
        <button className="picker" onClick={onMenuClick} aria-label="Choisir le style">
          <Palette size={18} />
          {styles[style]}
        </button>
      </div>
    </header>
  )
}
