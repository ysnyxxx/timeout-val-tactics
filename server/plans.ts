import { randomBytes } from 'node:crypto'
import { Firestore } from '@google-cloud/firestore'

/** Where shared plans are kept. A plan never changes once saved. */
export interface PlanStore {
  save(plan: string): Promise<string>
  /** The plan's text, or null when it doesn't exist or is too old. */
  load(id: string): Promise<string | null>
}

export const PLAN_DAYS = 90
export const PLAN_MAX_BYTES = 64 * 1024

const DAY = 24 * 60 * 60 * 1000

export const isPlanId = (id: string) => /^[\w-]{22}$/.test(id)

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Keeps only the parts a plan has, so this can't be used to store other things.
 * The app checks every agent, skill and point again when it opens the plan.
 */
export function cleanPlan(text: string): string | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(data)) return null
  const { mapId, side, roster, showPros, boards } = data
  if (typeof mapId !== 'string' || (side !== 'attack' && side !== 'defense')) return null
  if (!Array.isArray(roster) || !isObject(boards)) return null
  return JSON.stringify({ mapId, side, roster, showPros: showPros !== false, boards })
}

/** Plans in Firestore. Google deletes each one after `expiresAt`. */
export function firestorePlans(db = new Firestore({ preferRest: true })): PlanStore {
  const plans = db.collection('plans')
  return {
    async save(plan) {
      const id = randomBytes(16).toString('base64url')
      const now = Date.now()
      await plans.doc(id).create({
        plan,
        createdAt: new Date(now),
        expiresAt: new Date(now + PLAN_DAYS * DAY),
      })
      return id
    },
    async load(id) {
      const found = (await plans.doc(id).get()).data()
      // Google can take a day to delete an old plan.
      if (found === undefined || found.expiresAt.toMillis() < Date.now()) return null
      return found.plan
    },
  }
}
