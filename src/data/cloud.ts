import { AGENT_SKILLS } from './agentSkills.ts'
import { abilityName } from './tactics.ts'

/** What the live app has on Google Cloud. Running it on your own computer has none of it. */
export interface Cloud {
  readonly share: boolean
  /** Whether the AI coach is turned on. */
  readonly coach: boolean
  /** Paths such as `skills/kayo/flash-drive.mp4` and `matches/haven/scrim.mp4`. */
  readonly videos: readonly string[]
}

export interface Clip {
  readonly title: string
  readonly url: string
}

export const NO_CLOUD: Cloud = { share: false, coach: false, videos: [] }

/** Reads an answer from our server. Other web hosts can answer with a page instead. */
async function readJson(res: Response): Promise<Record<string, unknown>> {
  if (!res.ok || !res.headers.get('content-type')?.startsWith('application/json')) {
    throw new Error(`Bad answer (${res.status})`)
  }
  return res.json()
}

export async function loadCloud(): Promise<Cloud> {
  try {
    const { share, coach, videos } = await readJson(await fetch('/api/cloud'))
    return {
      share: share === true,
      coach: coach === true,
      videos: Array.isArray(videos) ? videos.filter((v) => typeof v === 'string') : [],
    }
  } catch {
    return NO_CLOUD
  }
}

/** Saves a plan online and gives the link to it. */
export async function sharePlan(plan: string): Promise<string> {
  const { id } = await readJson(
    await fetch('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: plan }),
  )
  if (typeof id !== 'string') throw new Error('No plan id')
  return `${window.location.origin}/?plan=${id}`
}

/** The text of a shared plan, or null when there is none with this id. */
export async function loadSharedPlan(id: string): Promise<string | null> {
  const res = await fetch(`/api/plans/${encodeURIComponent(id)}`)
  return res.status === 404 ? null : JSON.stringify(await readJson(res))
}

/** Only letters and numbers, so "KAY/O", "kay-o" and "kayo" are the same name. */
const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

function toClip(path: string): Clip {
  const file = path.split('/').at(-1)!.replace(/\.\w+$/, '')
  return {
    title: file.replace(/[-_]+/g, ' ').trim(),
    url: `/videos/${path.split('/').map(encodeURIComponent).join('/')}`,
  }
}

/** Files in `skills/<agent>/` whose name starts with the skill's name. */
export function skillClips(videos: readonly string[], agent: string, ability: string): readonly Clip[] {
  const nameOf = (path: string) => plain(path.split('/').at(-1)!.replace(/\.\w+$/, ''))
  const names = (id: string) => [plain(id), plain(abilityName(id))]
  /** Length of the skill name the file starts with. The longest one is the skill meant. */
  const match = (file: string, id: string) =>
    Math.max(0, ...names(id).filter((name) => file.startsWith(name)).map((name) => name.length))
  return videos
    .filter((path) => path.startsWith('skills/') && plain(path.split('/').slice(1, -1).join('')) === plain(agent))
    .filter((path) => {
      const length = match(nameOf(path), ability)
      return length > 0 && (AGENT_SKILLS[agent] ?? []).every((id) => match(nameOf(path), id) <= length)
    })
    .map(toClip)
}

/** Files in `matches/<map>/`. */
export function matchClips(videos: readonly string[], mapId: string): readonly Clip[] {
  return videos
    .filter((path) => path.startsWith('matches/') && plain(path.split('/').slice(1, -1).join('')) === plain(mapId))
    .map(toClip)
}
