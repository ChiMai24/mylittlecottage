// The small panels: the growth poster's line, the picked bouquet, the ladybug
// note, a social cube whose link is still missing, and "coming later".

import { ACTION_PLACEHOLDER } from '../../config/interactions'
import { LADYBUG_NOTE } from '../../content/objects'
import { closePanel, type OpenPanel } from '../../interaction/store'
import { liftBrain, useQuote } from '../../play/GrowthPoster'
import { emptyVase, hideLadybugsAgain, usePlay } from '../../play/store'
import { Paper, Petals, ToWrite } from './Paper'

export function QuotePanel() {
  const quote = useQuote()
  return (
    <Paper title="Struggle is part of growth" className="quote-panel">
      {quote ? (
        <p className="quote-line" key={quote} aria-live="polite">
          {quote}
        </p>
      ) : (
        <ToWrite what="A list of encouraging lines" file="content/quotes.md" />
      )}
      <div className="info-panel-actions">
        <button className="hud-button" onClick={liftBrain}>
          One more lift
        </button>
      </div>
    </Paper>
  )
}

export function VasePanel() {
  const { bouquet } = usePlay()
  const n = bouquet.length
  return (
    <Paper title="Your bouquet">
      <p className="info-panel-text">
        {n ? `${n} ${n === 1 ? 'flower' : 'flowers'}, picked by you from the meadow.` : 'The vase is empty. There are plenty of flowers outside!'}
      </p>
      <div className="bouquet-colours" aria-hidden="true">
        {bouquet.map((c, i) => (
          <span key={i} style={{ background: c }} />
        ))}
      </div>
      {n > 0 && (
        <div className="info-panel-actions">
          <button
            className="hud-button"
            onClick={() => {
              emptyVase()
              closePanel()
            }}
          >
            Empty the vase
          </button>
        </div>
      )}
    </Paper>
  )
}

export function LadybugNote() {
  return (
    <Paper title="You found all five ladybugs!" className="ladybug-panel">
      <Petals />
      {LADYBUG_NOTE ? (
        <div className="ladybug-note">
          {LADYBUG_NOTE.split(/\n\s*\n/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <ToWrite what="Chi's secret note" file="content/ladybug-note.md" />
      )}
      <div className="info-panel-actions">
        <button
          className="hud-button"
          onClick={() => {
            hideLadybugsAgain()
            closePanel()
          }}
        >
          Hide them again
        </button>
      </div>
    </Paper>
  )
}

export function LinkPanel({ open }: { open: OpenPanel }) {
  return (
    <Paper title={open.title}>
      <ToWrite what={`The link to Chi's ${open.title}`} file="content/links.json" />
    </Paper>
  )
}

export function LaterPanel({ open }: { open: OpenPanel }) {
  return (
    <Paper title={open.title}>
      <p className="info-panel-text">{ACTION_PLACEHOLDER[open.interaction.action]}</p>
      <p className="info-panel-text">Coming later.</p>
    </Paper>
  )
}
