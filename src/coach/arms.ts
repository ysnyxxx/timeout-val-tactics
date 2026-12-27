/**
 * What a player can be killed with, by id. The server takes no other name from
 * the browser. No imports, so the server can run it as it is.
 */
export const GUNS: ReadonlySet<string> = new Set([
  'classic', 'shorty', 'frenzy', 'ghost', 'sheriff', 'bandit', 'stinger', 'spectre', 'bucky', 'judge', 'bulldog', 'guardian',
  'phantom', 'vandal', 'warden', 'marshal', 'outlaw', 'operator', 'ares', 'odin',
])
/** Skills that can't be placed on a map, so abilities.json leaves them out. */
export const OTHER_SKILLS: Readonly<Record<string, string>> = {
  'blade-storm': 'Blade Storm', 'tour-de-force': 'Tour De Force', headhunter: 'Headhunter', overdrive: 'Overdrive',
  stars: 'Stars', 'high-gear': 'High Gear', 'shrouded-step': 'Shrouded Step', 'from-the-shadows': 'From the Shadows', gatecrash: 'Gatecrash',
  'dimensional-drift': 'Dimensional Drift', tailwind: 'Tailwind', updraft: 'Updraft', rendezvous: 'Rendezvous', refract: 'Refract',
  'light-speed': 'Lightspeed', 'double-tap': 'Double Tap', cascade: 'Cascade', 'healing-orb': 'Healing Orb', resurrection: 'Resurrection',
  seekers: 'Seekers', 'pick-me-up': 'Pick-me-up', 'not-dead-yet': 'Not Dead Yet', devour: 'Devour', harmonize: 'Harmonize',
}
