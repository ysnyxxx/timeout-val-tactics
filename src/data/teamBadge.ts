/**
 * Short names for the team badges. The badges are this app's own drawing, not
 * the teams' logos: those are trademarks, and we have no permission to show them.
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
 * Pictures to show in place of a drawn badge, by team name. To use one, import
 * the file and add it here: { Cloud9: cloud9Url }. Only add a logo the team
 * has given permission for.
 */
export const TEAM_LOGOS: Readonly<Record<string, string>> = {}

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
