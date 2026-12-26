/** Shown where wins are left out, because wins of one or two maps would give away a match in the data. */
export const WINS_HIDDEN = 'Wins are hidden for rosters with 1 or 2 maps, because of the match data license.'

/** What a number is counted from, in words: "from 44 uses". `of` is the plural. */
export const fromText = (n: number, of = 'rounds') => `from ${n.toLocaleString('en-US')} ${n === 1 ? of.slice(0, -1) : of}`
