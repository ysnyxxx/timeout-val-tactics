/**
 * Short names for the team badges. The badges are this app's own drawing. They
 * show for a team with no logo below, and for every team when logos are off.
 */
const SHORT: Readonly<Record<string, string>> = {
  '100 Thieves': '100T',
  '100 Thieves GC': '100T',
  '1UP Esports': '1UP',
  '2GAME eSports': '2G',
  '2Game': '2G',
  'ALTERNATE aTTaX Ruby': 'ATX',
  'Barça eSports': 'BAR',
  'Bilibili Gaming': 'BLG',
  Cloud9: 'C9',
  'Cloud9 GC': 'C9',
  'Corinthians Esports': 'COR',
  'DRX Academy GC': 'DRXA',
  'DRX Changers': 'DRX',
  'Evil Geniuses': 'EG',
  FURIA: 'FUR',
  Fnatic: 'FNC',
  'FlyQuest Red': 'FLY',
  'G2 Esports': 'G2',
  'G2 Gozen': 'G2',
  GIANTX: 'GX',
  'Gen.G': 'GEN',
  'Gen.G GC': 'GEN',
  'Gentle Mates': 'M8',
  'KRÜ Esports': 'KRÜ',
  'Karmine Corp GC': 'KC',
  LOUD: 'LOUD',
  Leviatan: 'LEV',
  'Leviatán Esports': 'LEV',
  MIBR: 'MIBR',
  'Made In Brazil': 'MIBR',
  'Paper Rex': 'PRX',
  'Rex Regum Qeon': 'RRQ',
  'SEN Otters': 'SEN',
  'SK Nebula': 'SK',
  'SaD GC': 'SAD',
  Sentinels: 'SEN',
  'Shopify Rebellion Gold': 'SR',
  'Team Falcons Vega': 'FLC',
  'Team Heretics': 'TH',
  'Team Leveling': 'TLV',
  'Team Liquid': 'TL',
  'Team Liquid Visa': 'TL',
  'VISA KRÜ Blaze': 'KRÜ',
  'WOLVES ESPORTS': 'WOL',
  'Xi Lai Gaming': 'XLG',
}

/**
 * Teams with a real logo: the picture in `src/assets/teams`. All come from the
 * team sprays in VALORANT itself. A Game Changers team is here only when it
 * belongs to an organisation with such a spray. Logos are trademarks of the
 * teams, see NOTICE. To add one, put a square .webp there and name it here.
 */
export const TEAM_LOGOS: Readonly<Record<string, string>> = {
  '100 Thieves': '100t',
  '100 Thieves GC': '100t',
  '2GAME eSports': '2g',
  '2Game': '2g',
  'Bilibili Gaming': 'blg',
  Cloud9: 'c9',
  'Cloud9 GC': 'c9',
  'DRX Academy GC': 'drx',
  'DRX Changers': 'drx',
  'Evil Geniuses': 'eg',
  FURIA: 'fur',
  Fnatic: 'fnc',
  'G2 Esports': 'g2',
  'G2 Gozen': 'g2',
  GIANTX: 'gx',
  'Gen.G': 'gen',
  'Gen.G GC': 'gen',
  'Gentle Mates': 'm8',
  'KRÜ Esports': 'kru',
  'Karmine Corp GC': 'kc',
  LOUD: 'loud',
  Leviatan: 'lev',
  'Leviatán Esports': 'lev',
  MIBR: 'mibr',
  'Made In Brazil': 'mibr',
  NRG: 'nrg',
  'Nova Esports GC': 'nova',
  'Paper Rex': 'prx',
  'Rex Regum Qeon': 'rrq',
  'SEN Otters': 'sen',
  Sentinels: 'sen',
  'Team Heretics': 'th',
  'Team Liquid': 'tl',
  'Team Liquid Visa': 'tl',
  'VISA KRÜ Blaze': 'kru',
  'WOLVES ESPORTS': 'wol',
  'Xi Lai Gaming': 'xlg',
}

/** Words that say nothing about which team it is. */
const FILLER = /^(gc|e-?sports|gaming|team|club|the|de|das|e)$/i

/** Up to four characters that stand for a team. */
export function shortName(name: string): string {
  const known = SHORT[name]
  if (known !== undefined) return known
  const words = name.split(/[\s-]+/).filter((w) => /[\p{L}\p{N}]/u.test(w))
  const telling = words.filter((w) => !FILLER.test(w))
  const used = telling.length > 0 ? telling : words
  if (used.length === 0) return name.slice(0, 4)
  const short = used.length === 1 ? used[0]!.slice(0, used[0]!.length === 4 ? 4 : 3) : used.slice(0, 3).map((w) => [...w][0]).join('')
  return short.toUpperCase()
}

/** A steady colour for a team, as a hue from 0 to 359. Short names carry the meaning, not the colour. */
export function badgeHue(name: string): number {
  const short = shortName(name)
  // The user's own team has the app's own blue.
  if (short === 'C9') return 199
  let hash = 7
  for (const char of short) hash = (hash * 31 + char.codePointAt(0)!) % 9973
  return (hash * 137) % 360
}
