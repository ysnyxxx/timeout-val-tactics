import { GUNS, OTHER_SKILLS } from '../coach/arms.ts'
import { abilityName } from './tactics.ts'

export const isGun = (id: string) => GUNS.has(id) || id === 'knife' || id === 'melee'

/** "Vandal", or the name of a skill. */
export function weaponName(id: string): string {
  if (GUNS.has(id)) return id.charAt(0).toUpperCase() + id.slice(1)
  if (isGun(id)) return 'Knife'
  return OTHER_SKILLS[id] ?? abilityName(id)
}

/** For use after "with": "a Vandal", "an Operator", "Shock Bolt". */
export function withName(id: string | null): string {
  if (id === null) return 'something the data does not name'
  if (!GUNS.has(id)) return isGun(id) ? 'a knife' : weaponName(id)
  return `${/^[aeiou]/.test(id) ? 'an' : 'a'} ${weaponName(id)}`
}
