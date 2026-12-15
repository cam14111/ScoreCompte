import de from '@/assets/de.png'
import pion from '@/assets/pion.png'
import { useStyle } from '@/state/style'
export function Mascot() {
  return <img className="mascotArt" src={useStyle() === 'arcade' ? pion : de} alt="" />
}
