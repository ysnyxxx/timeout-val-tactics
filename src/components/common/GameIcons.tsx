import type { ReactNode } from 'react'

/**
 * This app's own solid game icons: flat, one colour, on a 24-unit grid, so they
 * sit well beside VALORANT's ability icons. All are decorative; the text or
 * label beside them carries the meaning.
 */
const SWORD = 'M10.7 14.5V.5L12-3l1.3 3.5v14zM7.5 15.3h9v2h-9zM11 18.1h2v6h-2z'
const SHIELD = 'M12 1.5 21 5v6.5c0 5.2-3.7 9-9 11-5.3-2-9-5.8-9-11V5z'

const ICONS = {
  attack: (
    <>
      <path d={SWORD} transform="rotate(45 12 12)" />
      <path d={SWORD} transform="rotate(-45 12 12)" />
    </>
  ),
  defense: <path fillRule="evenodd" d={`${SHIELD}M12 4.6v14.9c3.8-1.7 6.2-4.4 6.2-8V6.9z`} />,
  smoke: <path d="M6.5 19.5a5 5 0 0 1-.8-9.9 6.5 6.5 0 0 1 12.4-1.2 5.6 5.6 0 0 1-.6 11.1z" />,
  flash: <path d="m12 1 1.9 6.2 5.7-3-3 5.6L23 12l-6.4 2.2 3 5.6-5.7-3L12 23l-1.9-6.2-5.7 3 3-5.6L1 12l6.4-2.2-3-5.6 5.7 3z" />,
  recon: (
    <>
      <path d="m12 1 4.5 10-3.2-1V17h-2.6v-7l-3.2 1z" />
      <path d="M5.2 12.5a7 7 0 1 0 13.6 0h2.7a9.6 9.6 0 1 1-19 0z" />
    </>
  ),
  operator: (
    <path
      fillRule="evenodd"
      d="M10.8 1h2.4v3.1a8 8 0 0 1 6.7 6.7H23v2.4h-3.1a8 8 0 0 1-6.7 6.7V23h-2.4v-3.1a8 8 0 0 1-6.7-6.7H1v-2.4h3.1a8 8 0 0 1 6.7-6.7zM12 6.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2zm0 3.4a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z"
    />
  ),
  odin: <path d="M1 9h2.5V7H8l1-1.5h6L16 7h1.5v1.5H23V11h-5.5v1.5H13l1.5 6h-4L9 14H8l-1 3H4l1-4.5H1z" />,
  all: <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" />,
  combo: <path d="M8 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17 6a3.2 3.2 0 1 1 0 6.4A3.2 3.2 0 0 1 17 6zM1 21c0-4.8 2.8-8 7-8s7 3.2 7 8zM16.8 21c0-2.7-.7-5-2-6.6.7-.3 1.4-.4 2.2-.4 3.6 0 6 2.7 6 7z" />,
  mid: <path fillRule="evenodd" d="M9 1h6v2.4h-1.8v1.9a9 9 0 1 1-2.4 0V3.4H9zm1.8 8v6h5v-2.4h-2.6V9z" />,
  setup: <path d="M2 4h20v3H2zM3.5 8.5h3V21h-3zM8.2 8.5h3V21h-3zM12.8 8.5h3V21h-3zM17.5 8.5h3V21h-3z" />,
  start: <path d="M5 2.5 21 12 5 21.5z" />,
  postplant: <path d="M12 .8 15.5 8 12 23.2 8.5 8zM5.6 7l2 3.2 1.6 8L3 12.8zM18.4 7l-2 3.2-1.6 8 6.2-5.4z" />,
  late: <path d="M5 1h14v3.4L13.8 12l5.2 7.6V23H5v-3.4L10.2 12 5 4.4z" />,
  overtime: <path fillRule="evenodd" d="M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zM10.7 6.5v4.2H6.5v2.6h4.2v4.2h2.6v-4.2h4.2v-2.6h-4.2V6.5z" />,
  rush: <path d="M2 3h5.5l6 9-6 9H2l6-9zM11.5 3H17l6 9-6 9h-5.5l6-9z" />,
  firstblood: <path d="M12 1.2c4.2 5.4 7 9 7 13.3a7 7 0 0 1-14 0c0-4.3 2.8-7.9 7-13.3z" />,
  clutch: <path d="M12 1.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM3 22.5c0-5.7 3.6-9.5 9-9.5s9 3.8 9 9.5z" />,
  fire: <path fillRule="evenodd" d="M12.8 1c.6 4.2 6.7 6.7 6.7 13.2A7.6 7.6 0 0 1 12 22.5a7.6 7.6 0 0 1-7.5-8.1c0-3 1.6-5 3-6.6.3 1.7 1 2.7 2 3.2C9.3 7 10.3 3.6 12.8 1zM12 13c-1.7 1.7-2.7 2.9-2.7 4.4a2.7 2.7 0 0 0 5.4 0c0-1.5-1-2.7-2.7-4.4z" />,
  stun: <path d="M13.5 1 4 13.5h6L8.5 23 20 9.5h-6.5z" />,
  slow: <path d="M10.8 1h2.4v4.2L16 3.6l1.2 2-4 2.4v2l1.7-1 .1-4.6h2.3v3.3L21 5.6l1.2 2-3.7 2.1 2.9 1.7-1.2 2-4-2.3-1.7 1 1.7 1 4-2.3 1.2 2-2.9 1.7 3.7 2.1-1.2 2-3.7-2.1v3.3H15l-.1-4.6-1.7-1v2l4 2.4-1.2 2-2.8-1.6V23h-2.4v-4.2L8 20.4l-1.2-2 4-2.4v-2l-1.7 1-.1 4.6H6.7v-3.3L3 18.4l-1.2-2 3.7-2.1-2.9-1.7 1.2-2 4 2.3 1.7-1-1.7-1-4 2.3-1.2-2 2.9-1.7-3.7-2.1 1.2-2 3.7 2.1V4.4H9l.1 4.6 1.7 1V8l-4-2.4 1.2-2 2.8 1.6z" />,
  trap: <path d="M2 14C2 8 6 4 12 4s10 4 10 10h-3l-2-4-2 4-3-5-3 5-2-4-2 4zM2 16h20v4H2z" />,
  wall: <path d="M2 4h9v4H2zM13 4h9v4h-9zM2 10h4v4H2zM8 10h8v4H8zM18 10h4v4h-4zM2 16h9v4H2zM13 16h9v4h-9z" />,
  kill: <path fillRule="evenodd" d="M12 2a9 9 0 0 1 9 9c0 3.2-1.6 5.6-4 7v4H7v-4c-2.4-1.4-4-3.8-4-7a9 9 0 0 1 9-9zM8.4 9a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM15.6 9a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM12 14l1.5 3h-3z" />,
  cross: <path d="M5 2 12 9l7-7 3 3-7 7 7 7-3 3-7-7-7 7-3-3 7-7-7-7z" />,
} satisfies Record<string, ReactNode>

/** The bare shape, for use inside another drawing. */
export function GameIconShape({ name }: { readonly name: keyof typeof ICONS }) {
  return ICONS[name]
}

export function GameIcon({ name, size = 16 }: { readonly name: keyof typeof ICONS; readonly size?: number }) {
  return (
    <svg className="game-icon" viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
      {ICONS[name]}
    </svg>
  )
}
