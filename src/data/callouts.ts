/**
 * Other names players use for a place, and what lies above or below it. Names
 * come from the callout guides of Pro Game Guides and THESPIKE.GG (read 24
 * December 2026).
 */
export const NOTES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ascent: {
    Heaven: 'Also called Rafters. Hell is the area below it.',
    Mid: 'Also called Courtyard.',
    Tree: 'Also called A Link.',
    'Boat House': 'Also called B Back.',
  },
  haven: {
    'A Sewer': 'Also called A Short.',
    'A Tower': 'Also called Heaven. Hell is the area below it.',
  },
  bind: {
    'A Bath': 'Also called Showers.',
    'A Exit': 'You come out here when you take a teleporter.',
    Lamps: 'Also called U-Hall.',
    'A Tower': 'Also called Heaven.',
    'B Exit': 'You come out here when you take a teleporter.',
    'B Fountain': 'Also called B Lobby.',
    Window: 'Also called Hookah.',
  },
}

export function placeNote(mapId: string, place: string): string | null {
  return NOTES[mapId]?.[place] ?? null
}
