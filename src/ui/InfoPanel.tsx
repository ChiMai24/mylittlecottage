// The one reusable pop-up panel: title, picture, text and buttons, on cream
// paper with a hand-drawn edge. A side panel on wide screens, a bottom sheet
// on phones (see .info-panel in styles.css). Phase 5 fills in each object's
// real content; until then it shows a clearly marked placeholder.

import { useEffect } from 'react'
import { ACTION_PLACEHOLDER } from '../config/interactions'
import { closePanel, useInteraction } from '../interaction/store'

export function InfoPanel() {
  const { open } = useInteraction()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closePanel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null
  const it = open.interaction
  return (
    <aside className="info-panel" role="dialog" aria-label={open.title} key={`${it.id}:${open.item ?? ''}`}>
      <div className="info-panel-head">
        <h2>{open.title}</h2>
        <button className="icon-button" onClick={closePanel} aria-label="Close">
          ×
        </button>
      </div>
      {open.picture && <img className="info-panel-picture" src={open.picture} alt={open.title} />}
      <p className="info-panel-text">{ACTION_PLACEHOLDER[it.action]}</p>
      <div className="placeholder-note">
        <strong>Placeholder</strong>
        <span>
          Coming in Phase {it.phase}.{it.content ? <> Chi's words for this go in <code>{it.content}</code>.</> : null}
        </span>
      </div>
      <div className="info-panel-actions">
        <button className="hud-button" onClick={closePanel}>
          Close
        </button>
      </div>
    </aside>
  )
}
