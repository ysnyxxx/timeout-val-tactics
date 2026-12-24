import { describe, expect, it } from 'vitest'

import { captionWidth, layoutCaptions } from '../timeoutCaptions.ts'
import type { Box } from '../timeoutCaptions.ts'
import {
  ADJUSTMENT_LABELS,
  CALLOUT_SCRIPTS,
  LOSS_REASON_LABELS,
  resolveCallout,
} from '../sampleData.ts'
import { MARK_GEOMETRY } from '../timeoutMapCrop.ts'
import type { Adjustment, LossReason, Side } from '../../types/tactics.ts'

function boxesOverlap(a: Box, b: Box): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
}

function markBox(at: { x: number; y: number }, r: number): Box {
  return { minX: at.x - r, minY: at.y - r, maxX: at.x + r, maxY: at.y + r }
}

const SIDES: readonly Side[] = ['attack', 'defense']
const REASONS: readonly LossReason[] = Object.keys(LOSS_REASON_LABELS) as LossReason[]
const ADJUSTMENTS: readonly Adjustment[] = Object.keys(ADJUSTMENT_LABELS) as Adjustment[]

describe('caption placement — zero overlaps', () => {
  it('never overlaps two captions on any authored callout', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const placed = layoutCaptions(script)
      expect(placed).toHaveLength(3)
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i]!
          const b = placed[j]!
          expect(
            boxesOverlap(a.box, b.box),
            `${script.id}: "${a.text}" overlaps "${b.text}"`,
          ).toBe(false)
        }
      }
    }
  })

  it('never overlaps two captions across ALL 24 trigger combinations', () => {
    // The HUD resolves any side/reason/adjustment to a script, so the layout
    // has to hold for every combination a coach can click, not just the eight
    // authored objects.
    for (const side of SIDES) {
      for (const reason of REASONS) {
        for (const adjustment of ADJUSTMENTS) {
          const { script } = resolveCallout(side, reason, adjustment)
          const placed = layoutCaptions(script)
          for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
              expect(
                boxesOverlap(placed[i]!.box, placed[j]!.box),
                `${side}/${reason}/${adjustment}: "${placed[i]!.text}" overlaps "${placed[j]!.text}"`,
              ).toBe(false)
            }
          }
        }
      }
    }
  })

  it('never lets a caption sit on top of a mark', () => {
    const g = MARK_GEOMETRY
    const utilityR = g.utilityRadius + g.utilityStroke / 2
    const warningR = g.warningArm + g.warningStroke / 2

    for (const script of CALLOUT_SCRIPTS) {
      const marks = [
        markBox(script.utilityMarks[0], utilityR),
        markBox(script.utilityMarks[1], utilityR),
        markBox(script.warningMark, warningR),
      ]
      for (const caption of layoutCaptions(script)) {
        for (const mark of marks) {
          expect(
            boxesOverlap(caption.box, mark),
            `${script.id}: "${caption.text}" covers a mark`,
          ).toBe(false)
        }
      }
    }
  })

  it('specifically fixes the B Site retake case that rendered as ANCHORART', () => {
    const { script } = resolveCallout('attack', 'retake-failed', 'fast-execute')
    const placed = layoutCaptions(script)
    const anchor = placed.find((c) => c.kind === 'warning')!
    const dart = placed.find((c) => c.text.includes('DART'))

    expect(anchor.text).toContain('ANCHOR')
    if (dart !== undefined) {
      expect(boxesOverlap(anchor.box, dart.box)).toBe(false)
      // They must not share a baseline either - that is what made them read
      // as one word.
      expect(Math.abs(anchor.y - dart.y)).toBeGreaterThan(MARK_GEOMETRY.labelFontSize * 0.9)
    }
  })
})

describe('caption placement — determinism and shape', () => {
  it('is deterministic', () => {
    for (const script of CALLOUT_SCRIPTS) {
      expect(layoutCaptions(script)).toEqual(layoutCaptions(script))
    }
  })

  it('prefers the danger label above its mark', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const warning = layoutCaptions(script).find((c) => c.kind === 'warning')!
      // "above" is the first slot tried; in practice it should win every time
      // on the authored set.
      expect(warning.y).toBeLessThan(script.warningMark.y)
    }
  })

  it('uses a sane anchor and a non-empty box for every caption', () => {
    for (const script of CALLOUT_SCRIPTS) {
      for (const caption of layoutCaptions(script)) {
        expect(['middle', 'start', 'end']).toContain(caption.anchor)
        expect(caption.box.maxX).toBeGreaterThan(caption.box.minX)
        expect(caption.box.maxY).toBeGreaterThan(caption.box.minY)
        expect(caption.text.length).toBeGreaterThan(0)
      }
    }
  })
})

describe('captionWidth', () => {
  it('grows with the text and the font size', () => {
    expect(captionWidth('AB')).toBeLessThan(captionWidth('ABCD'))
    expect(captionWidth('ABCD', 10)).toBeLessThan(captionWidth('ABCD', 30))
  })
})
