export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
interface Size { readonly w: number; readonly h: number }

/** Space between the card and what it points at, and between the card and the edge of the screen. */
const GAP = 16
const EDGE = 12

const clamp = (value: number, max: number) => Math.max(EDGE, Math.min(value, max - EDGE))

/** Where the card goes: beside the box if there is room, else over the end of it that hides the least. */
export function placeCard(box: Box | null, card: Size, screen: Size): { readonly x: number; readonly y: number } {
  if (box === null) return { x: (screen.w - card.w) / 2, y: (screen.h - card.h) / 2 }
  const beside = { x: clamp(box.x, screen.w - card.w), y: clamp(box.y, screen.h - card.h) }
  const right = box.x + box.w + GAP
  const left = box.x - GAP - card.w
  const below = box.y + box.h + GAP
  const above = box.y - GAP - card.h
  const across = right + card.w + EDGE <= screen.w ? { x: right, y: beside.y } : left >= EDGE ? { x: left, y: beside.y } : null
  const along = below + card.h + EDGE <= screen.h ? { x: beside.x, y: below } : above >= EDGE ? { x: beside.x, y: above } : null
  const wide = box.w > 1.5 * box.h
  const middle = clamp(box.x + (box.w - card.w) / 2, screen.w - card.w)
  // A tall part goes on to the top of the screen, so the card covers its lower end, and the other way around.
  const over = { x: middle, y: box.y + box.h / 2 > screen.h * 0.6 ? EDGE : screen.h - EDGE - card.h }
  return (wide ? (along ?? across) : (across ?? along)) ?? over
}

/** The part of a box that is on the screen, with some air around it. */
export function boxOnScreen(rect: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }, screen: Size): Box {
  const x = Math.max(4, rect.left - 6)
  const y = Math.max(4, rect.top - 6)
  return { x, y, w: Math.max(0, Math.min(screen.w - 4, rect.right + 6) - x), h: Math.max(0, Math.min(screen.h - 4, rect.bottom + 6) - y) }
}
