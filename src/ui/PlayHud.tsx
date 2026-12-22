// Small things on screen while visitors play in the room: the cozy-mode bar,
// how many ladybugs they've found, and short notes that fade away.

import { askToOpen } from '../interaction/store'
import { LADYBUGS, setMode, usePlay } from '../play/store'

export function PlayHud({ touring }: { touring: boolean }) {
  const { mode, found, toast } = usePlay()
  const all = found.length === LADYBUGS.length
  return (
    <>
      {mode === 'cozy' && (
        <div className="tour-bar" role="region" aria-label="Cozy mode">
          <span className="tour-label">Reading with Chi</span>
          <button className="hud-button" onClick={() => setMode(null)}>
            Leave
          </button>
        </div>
      )}
      {found.length > 0 && !touring && (
        <button className="ladybug-count" onClick={() => all && askToOpen('ladybugs')} disabled={!all} title={all ? "Read Chi's note" : 'Ladybugs found'} aria-label={`${found.length} of ${LADYBUGS.length} ladybugs found`}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7.5 7a4.5 4.5 0 0 1 9 0z" fill="#2a2022" />
            <path d="M12 6.5a7.5 7.5 0 0 0-7.5 7.5 7.5 7.5 0 0 0 15 0A7.5 7.5 0 0 0 12 6.5z" fill="#e0302a" />
            <path d="M12 6.5V21.5" stroke="#2a2022" strokeWidth="1.6" />
            <g fill="#2a2022">
              <circle cx="8.4" cy="12" r="1.6" />
              <circle cx="15.6" cy="12" r="1.6" />
              <circle cx="8.8" cy="17" r="1.4" />
              <circle cx="15.2" cy="17" r="1.4" />
            </g>
          </svg>
          {found.length}/{LADYBUGS.length}
        </button>
      )}
      <div className="toast-place" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            {toast.text}
          </div>
        )}
      </div>
    </>
  )
}
