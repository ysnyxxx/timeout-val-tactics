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
  all: <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" />,
  combo: <path d="M8 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17 6a3.2 3.2 0 1 1 0 6.4A3.2 3.2 0 0 1 17 6zM1 21c0-4.8 2.8-8 7-8s7 3.2 7 8zM16.8 21c0-2.7-.7-5-2-6.6.7-.3 1.4-.4 2.2-.4 3.6 0 6 2.7 6 7z" />,
  mid: <path fillRule="evenodd" d="M9 1h6v2.4h-1.8v1.9a9 9 0 1 1-2.4 0V3.4H9zm1.8 8v6h5v-2.4h-2.6V9z" />,
  setup: <path d="M2 4h20v3H2zM3.5 8.5h3V21h-3zM8.2 8.5h3V21h-3zM12.8 8.5h3V21h-3zM17.5 8.5h3V21h-3z" />,
  start: <path d="M5 2.5 21 12 5 21.5z" />,
  postplant: <path d="M12 .8 15.5 8 12 23.2 8.5 8zM5.6 7l2 3.2 1.6 8L3 12.8zM18.4 7l-2 3.2-1.6 8 6.2-5.4z" />,
  rush: <path d="M2 3h5.5l6 9-6 9H2l6-9zM11.5 3H17l6 9-6 9h-5.5l6-9z" />,
  firstblood: <path d="M12 1.2c4.2 5.4 7 9 7 13.3a7 7 0 0 1-14 0c0-4.3 2.8-7.9 7-13.3z" />,
  clutch: <path d="M12 1.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM3 22.5c0-5.7 3.6-9.5 9-9.5s9 3.8 9 9.5z" />,
} satisfies Record<string, ReactNode>

export function GameIcon({ name, size = 16 }: { readonly name: keyof typeof ICONS; readonly size?: number }) {
  return (
    <svg className="game-icon" viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
      {ICONS[name]}
    </svg>
  )
}
