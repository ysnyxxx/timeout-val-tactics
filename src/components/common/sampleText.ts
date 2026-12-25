/** What a number is counted from, in words: "from 44 uses". `of` is the plural. */
export const fromText = (n: number, of = 'rounds') => `from ${n.toLocaleString('en-US')} ${n === 1 ? of.slice(0, -1) : of}`
