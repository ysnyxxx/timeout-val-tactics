import { isGun, weaponName } from '../../data/weapons.ts'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { abilityImage, gunImage } from '../tactics/agentArt.ts'


/** What a player was hit with, or a skill they used. Shows the name when there is no picture. */
export function WeaponIcon({ id, height = 16 }: { readonly id: string; readonly height?: number }) {
  const src = gunImage(id)
  if (src !== null) return <img className="gun" src={src} alt="" style={{ height, maxWidth: height * 3.6 }} draggable={false} />
  return isGun(id) || abilityImage(id) === null ? <span className="gun-name">{weaponName(id)}</span> : <AbilityIcon ability={id} size={height + 6} />
}
