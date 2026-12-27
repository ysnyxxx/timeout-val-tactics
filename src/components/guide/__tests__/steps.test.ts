import { describe, expect, it } from 'vitest'

import { guideSteps } from '../steps.ts'

const code = Object.values(import.meta.glob<string>('/src/components/**/*.tsx', { query: '?raw', import: 'default', eager: true })).join('\n')

describe('guideSteps', () => {
  it('points only at parts that the app has', () => {
    for (const { at, around } of guideSteps(true)) {
      for (const name of [at, around]) if (name !== undefined) expect(code, name).toContain(`guide="${name}"`)
    }
  })
  it('leaves out the AI where it is turned off', () => {
    expect(guideSteps(true).some((step) => step.at === 'ai-chat')).toBe(true)
    expect(guideSteps(false).some((step) => step.at?.startsWith('ai-'))).toBe(false)
  })
})
