// The cream-paper panel every object's panel is built on (a side panel, or a
// bottom sheet on phones), and the note that marks words Chi hasn't written yet.

import type { ReactNode } from 'react'
import { closePanel } from '../../interaction/store'

export function Paper({ title, className = '', onClose = closePanel, children }: { title: string; className?: string; onClose?: () => void; children: ReactNode }) {
  return (
    <aside className={`info-panel ${className}`} role="dialog" aria-label={title}>
      <div className="info-panel-head">
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      {children}
    </aside>
  )
}

/** Marks a gap for Chi to fill in. */
export function ToWrite({ what, file }: { what: string; file: string }) {
  return (
    <div className="placeholder-note">
      <strong>Placeholder</strong>
      <span>
        {what} goes here (<code>{file}</code>).
      </span>
    </div>
  )
}

/** A burst of petals for a finished game. */
export function Petals() {
  return (
    <div className="petal-burst" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            animationDelay: `${(i % 7) * 0.12}s`,
            animationDuration: `${1.8 + (i % 5) * 0.3}s`,
            background: ['#f7a8c9', '#ffd6e6', '#ffe39a', '#d9c8ff'][i % 4],
          }}
        />
      ))}
    </div>
  )
}
