import { useId } from 'react'
import pion from '@/assets/pion.png'

// La matière orange du pion a un canal vert supérieur au bleu et inférieur au rouge.
// Deux masques conservent le visage, les éclats citron et les reflets neutres.
export function ArcadePawn({ color }: { color: string }) {
  const id = useId()
  const rgb = /^#[0-9a-f]{6}$/i.test(color) ? color : '#f97316'
  const tint = [1, 3, 5].map((i) => {
    const channel = parseInt(rgb.slice(i, i + 2), 16) / 255
    return [0.72 * channel, 0.6 * channel, 1 - 1.32 * channel, 0, 0].join(' ')
  })
  return (
    <svg className="arcPawn" aria-hidden="true" viewBox="0 0 384 384">
      <defs>
        <filter id={id} colorInterpolationFilters="sRGB">
          <feColorMatrix
            in="SourceGraphic"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  7 -7 0 0 0"
            result="warm"
          />
          <feColorMatrix
            in="SourceGraphic"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 8 -8 0 0"
            result="gold"
          />
          <feComposite in="warm" in2="gold" operator="in" result="paint" />
          <feColorMatrix in="SourceGraphic" values={tint.join(' ') + ' 0 0 0 1 0'} />
          <feComposite in2="paint" operator="in" />
          <feComposite in2="SourceGraphic" operator="over" />
        </filter>
      </defs>
      <image href={pion} width="384" height="384" filter={'url(#' + id + ')'} />
    </svg>
  )
}
