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
  const label =
    tour.phase === 'entering' ? 'Come on in!' : `${tour.stop + 1} of ${TOUR_STOPS.length} · ${stop.title}`
  return (
    <div className="tour-bar" role="region" aria-label="Guided tour">
      <span className="tour-label">{label}</span>
      <button className="hud-button" onClick={nextStep} disabled={tour.phase !== 'talking'}>
        {tour.phase === 'walking' || tour.phase === 'entering' ? 'Walking…' : 'Next'}
      </button>
      <button className="hud-button" onClick={endTour}>
        Skip
      </button>
    </div>
  )
}
