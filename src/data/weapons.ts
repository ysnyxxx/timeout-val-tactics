import { abilityName } from './tactics.ts'

const GUNS = new Set([
  'classic', 'shorty', 'frenzy', 'ghost', 'sheriff', 'bandit', 'stinger', 'spectre', 'bucky', 'judge', 'bulldog', 'guardian',
  'phantom', 'vandal', 'warden', 'marshal', 'outlaw', 'operator', 'ares', 'odin',
])
/** Skills that can't be placed on a map, so abilities.json leaves them out. */
const OTHER_SKILLS: Readonly<Record<string, string>> = {
  'blade-storm': 'Blade Storm', 'tour-de-force': 'Tour De Force', headhunter: 'Headhunter', overdrive: 'Overdrive',
  stars: 'Stars', 'high-gear': 'High Gear', 'shrouded-step': 'Shrouded Step', 'from-the-shadows': 'From the Shadows', gatecrash: 'Gatecrash',
  'dimensional-drift': 'Dimensional Drift', tailwind: 'Tailwind', updraft: 'Updraft', rendezvous: 'Rendezvous', refract: 'Refract',
  'light-speed': 'Lightspeed', 'double-tap': 'Double Tap', cascade: 'Cascade', 'healing-orb': 'Healing Orb', resurrection: 'Resurrection',
  seekers: 'Seekers', 'pick-me-up': 'Pick-me-up', 'not-dead-yet': 'Not Dead Yet', devour: 'Devour', harmonize: 'Harmonize',
}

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
