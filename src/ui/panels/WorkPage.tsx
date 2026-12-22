// The web page on Chi's monitor: her projects, clubs and resume, from
// content/work.md. The same page shows full screen.

import { useEffect, useRef } from 'react'
import { WORK, WORK_INTRO } from '../../content/objects'
import { ToWrite } from './Paper'

const FILE = 'content/work.md'

export function WorkPage({ full = false, onToggleFull, onClose }: { full?: boolean; onToggleFull?: () => void; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => page.current?.focus({ preventScroll: true }), [])
  return (
    <div className={`work-page${full ? ' is-full' : ''}`} role="dialog" aria-modal="true" aria-label="Chi's work">
      <header className="work-bar">
        <span className="work-lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="work-address">chi's work</span>
        {onToggleFull && <button onClick={onToggleFull}>{full ? 'Back to the monitor' : 'Full screen'}</button>}
        <button onClick={onClose} aria-label="Close">
          Close
        </button>
      </header>
      <div className="work-scroll" ref={page} tabIndex={0}>
        <div className="work-hero">
          <h1>Hi, I'm Chi</h1>
          {WORK_INTRO ? <p>{WORK_INTRO}</p> : <ToWrite what="Chi's one-line introduction" file={FILE} />}
        </div>
        <div className="work-list">
          {WORK.map((w) => (
            <article key={w.title} className="work-card">
              {w.image && <img src={`/work/${w.image}`} alt="" />}
              {w.kind && w.kind.toLowerCase() !== w.title.toLowerCase() && <span className="work-kind">{w.kind}</span>}
              <h2>{w.title}</h2>
              {w.summary ? <p>{w.summary}</p> : <ToWrite what={`About ${w.title}`} file={FILE} />}
              {w.link && (
                <a href={w.link} target="_blank" rel="noopener noreferrer">
                  {w.button}
                </a>
              )}
            </article>
          ))}
          {!WORK.length && <ToWrite what="Chi's projects" file={FILE} />}
        </div>
      </div>
    </div>
  )
}
