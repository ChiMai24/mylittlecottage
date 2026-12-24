// "Take the tour" and "Make Chi dance" buttons, and while touring: which stop, Next and Skip.

import { setDancing, useAvatar } from '../avatar/store'
import { endTour, nextStep, startTour, TOUR_STOPS, useTour } from '../avatar/tour'
import { closeChat } from '../chat/store'
import { closePanel } from '../interaction/store'

export function TourControls() {
  const tour = useTour()
  const { dancing } = useAvatar() // also re-renders as her state changes

  if (!tour.active)
    return (
      <div className="chi-buttons">
        <button
          className="hud-button"
          onClick={() => {
            closePanel()
            closeChat()
            startTour()
          }}
        >
          Take the tour
        </button>
        <button
          className={`hud-button${dancing ? ' is-on' : ''}`}
          aria-pressed={dancing}
          onClick={() => {
            closePanel()
            closeChat()
            setDancing(!dancing)
          }}
        >
          {dancing ? 'Stop dancing' : 'Make Chi dance'}
        </button>
      </div>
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
