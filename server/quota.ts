/** Counts use per key in fixed time windows. Each copy of the server keeps its own count. */
export class Quota {
  private readonly used = new Map<string, number>()
  private endsAt = 0
  private readonly limit: number
  private readonly windowMs: number

  constructor(limit: number, windowMs: number) {
    this.limit = limit
    this.windowMs = windowMs
  }

  /** Adds to the count, or returns false and adds nothing when that would pass the limit. */
  take(key = '', amount = 1, now = Date.now()): boolean {
    if (now >= this.endsAt) {
      this.used.clear()
      this.endsAt = now + this.windowMs
    }
    const next = (this.used.get(key) ?? 0) + amount
    if (next > this.limit) return false
    this.used.set(key, next)
    return true
  }
}
