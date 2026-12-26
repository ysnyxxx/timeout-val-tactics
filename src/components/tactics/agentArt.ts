/**
 * VALORANT agent portraits, ability icons and gun icons. Riot Games' artwork, not covered by
 * this project's licence; see NOTICE. The UI falls back to initials and its own
 * glyphs without them, so the folders can be emptied or replaced.
 */
const agents = import.meta.glob<string>('../../assets/agents/*.webp', { eager: true, query: '?url', import: 'default' })
const abilities = import.meta.glob<string>('../../assets/abilities/*.webp', { eager: true, query: '?url', import: 'default' })
const guns = import.meta.glob<string>('../../assets/weapons/*.webp', { eager: true, query: '?url', import: 'default' })

export function agentImage(id: string): string | null {
  return agents[`../../assets/agents/${id.replace('/', '')}.webp`] ?? null
}

export function abilityImage(id: string): string | null {
  return abilities[`../../assets/abilities/${id.replace("'", '')}.webp`] ?? null
}

export function gunImage(id: string): string | null {
  return guns[`../../assets/weapons/${id === 'knife' ? 'melee' : id}.webp`] ?? null
}
