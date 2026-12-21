// "Take the tour" button, and while touring: which stop, Next and Skip.

import { useAvatar } from '../avatar/store'
import { endTour, nextStep, startTour, TOUR_STOPS, useTour } from '../avatar/tour'
import { closeChat } from '../chat/store'
import { closePanel } from '../interaction/store'

export function TourControls() {
  const tour = useTour()
  useAvatar() // re-render as her state changes

  if (!tour.active)
    return (
      <button
        className="hud-button tour-start"
        onClick={() => {
          closePanel()
          closeChat()
          startTour()
        }}
      >
        Take the tour
      </button>
    )

  const stop = TOUR_STOPS[tour.stop]
  const label = tour.phase === 'ending' ? 'Thanks for visiting!' : `${tour.stop + 1} of ${TOUR_STOPS.length} · ${stop.title}`
  return (
    <div className="tour-bar" role="region" aria-label="Guided tour">
      <span className="tour-label">{label}</span>
      {tour.phase !== 'ending' && (
        <button className="hud-button" onClick={nextStep} disabled={tour.phase !== 'talking'}>
          {tour.phase === 'walking' ? 'Walking…' : 'Next'}
        </button>
      )}
      <button className="hud-button" onClick={endTour}>
        {tour.phase === 'ending' ? 'Close' : 'Skip'}
      </button>
    </div>
  )
}
