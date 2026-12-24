import { Play } from 'lucide-react'
import { useState } from 'react'

import type { Clip } from '../../data/cloud.ts'

interface ClipsProps {
  readonly heading: string
  readonly clips: readonly Clip[]
}

/** A list of videos. Nothing loads until one is picked, and nothing shows when there are none. */
export function Clips({ heading, clips }: ClipsProps) {
  const [openUrl, setOpenUrl] = useState<string | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (clips.length === 0) return null
  return (
    <section className="panel__section">
      <h3 className="panel__title">{heading}</h3>
      <div className="stack">
        {clips.map(({ url, title }) => (
          <div key={url} className="tac-clip">
            <button aria-expanded={url === openUrl} onClick={() => { setFailedUrl(null); setOpenUrl(url === openUrl ? null : url) }}>
              <Play size={13} /> {title}
            </button>
            {url === openUrl && (url === failedUrl
              ? <p className="tac-dim">This video didn&apos;t play. Try again later.</p>
              : <video src={url} controls autoPlay playsInline onError={() => setFailedUrl(url)} />)}
          </div>
        ))}
      </div>
    </section>
  )
}
