/**
 * Which named places have open sky, for throws that go over walls.
 *
 * Read by eye from the in-game picture of each place on the official VALORANT
 * wiki (wiki.playvalorant.com, 23 December 2026). `open`: sky, sun on the floor
 * or treetops in the picture. `roof`: a ceiling in the picture. Anything else
 * isn't listed, and the app says it isn't sure.
 */
export type Roof = 'open' | 'roof' | 'unsure'

interface MapRoofs {
  readonly open: readonly string[]
  readonly roof: readonly string[]
}

export const ROOFS: Readonly<Record<string, MapRoofs>> = {
  abyss: {
    open: ['B Site', 'B Lobby', 'B Main', 'Danger', 'Attacker spawn', 'A Lobby'],
    roof: ['A Vent', 'Mid Library', 'A Tower'],
  },
  ascent: {
    open: [
      'A Site', 'A Main', 'A Lobby', 'Garden', 'Wine', 'Mid', 'Mid Top', 'Mid Bottom', 'Catwalk', 'Pizza', 'Mid Link', 'B Site', 'B Lobby',
      'Attacker spawn', 'Defender spawn',
    ],
    roof: ['Window', 'Boat House', 'B Main'],
  },
  bind: {
    open: ['A Site', 'B Site', 'B Short', 'B Fountain', 'B Long', 'A Teleporter', 'A Short', 'A Lobby', 'Attacker spawn'],
    roof: ['A Bath', 'A Tower', 'B Hall', 'Window'],
  },
  corrode: {
    open: [
      'A Lobby', 'A Main', 'Pocket', 'Yard', 'Attacker spawn', 'Arch', 'B Lobby', 'B Main', 'B Site', 'Defender spawn',
      'Mid Bottom', 'Mid Stairs',
    ],
    roof: ['A Elbow', 'B Elbow', 'B Link', 'Tower'],
  },
  haven: {
    open: [
      'A Site', 'C Site', 'Mid Courtyard', 'A Long', 'A Link', 'C Link', 'Defender spawn', 'Attacker spawn', 'A Garden',
      'C Lobby', 'C Long', 'C Cubby',
    ],
    roof: ['Mid Window', 'A Sewer', 'B Back', 'A Tower', 'C Window'],
  },
  lotus: {
    open: [
      'A Site', 'C Site', 'Defender spawn', 'A Top', 'Drop', 'A Tree', 'A Main', 'Rubble', 'Root', 'C Gravel',
      'B Pillars', 'Waterfall', 'C Main', 'Mound', 'Attacker spawn', 'C Lobby',
    ],
    roof: ['Hut', 'A Stairs', 'A Link', 'B Upper', 'C Link'],
  },
  sunset: {
    open: [
      'B Site', 'B Lobby', 'Mid Bottom', 'Courtyard', 'Mid Top', 'A Lobby', 'A Link', 'A Alley', 'Attacker spawn',
      'Defender spawn',
    ],
    roof: ['B Main', 'B Market'],
  },
}

export function roofOf(mapId: string, place: string): Roof {
  const map = ROOFS[mapId]
  if (map?.open.includes(place)) return 'open'
  return map?.roof.includes(place) ? 'roof' : 'unsure'
}
