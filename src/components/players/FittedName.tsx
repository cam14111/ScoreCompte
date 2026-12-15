import { useLayoutEffect, useRef } from 'react'

// Mesurer dans la vraie police, y compris après le chargement des polices hors ligne.
// Les anciens noms très longs peuvent passer à la ligne au lieu de devenir illisibles.
export function FittedName({ text, min = 11 }: { text: string; min?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const box = ref.current!
    const label = box.firstElementChild as HTMLElement
    let width = 0
    function fit() {
      if (!box.isConnected || !box.clientWidth) return
      label.style.fontSize = ''
      label.style.whiteSpace = 'nowrap'
      // Les colonnes de la grille peuvent mesurer une fraction de pixel.
      const style = getComputedStyle(box)
      const available = parseFloat(style.width)
      const natural = parseFloat(getComputedStyle(label).width)
      if (natural > available) {
        const size = parseFloat(style.fontSize)
        label.style.fontSize = Math.max(min, (size * (available - 1)) / natural) + 'px'
      }
      label.style.whiteSpace = ''
      width = box.clientWidth
    }
    fit()
    const observer = new ResizeObserver(() => {
      if (width !== box.clientWidth) fit()
    })
    observer.observe(box)
    void document.fonts.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [text, min])
  return (
    <span className="fitName" ref={ref}>
      <span>{text}</span>
    </span>
  )
}
