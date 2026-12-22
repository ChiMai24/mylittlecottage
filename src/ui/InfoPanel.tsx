// Shows the right panel for the object that's open. The panels live in
// src/ui/panels/ and share one look (Paper.tsx): cream paper with a hand-drawn
// edge, a side panel on wide screens and a bottom sheet on phones. The work
// page isn't here: it's on the monitor itself (MonitorPage.tsx).

import { useEffect } from 'react'
import { closePanel, useInteraction } from '../interaction/store'
import { BooksPanel } from './panels/BooksPanel'
import { LadybugNote, LaterPanel, LinkPanel, QuotePanel, VasePanel } from './panels/SmallPanels'
import { PostcardView } from './panels/PostcardView'
import { SudokuPanel } from './panels/SudokuPanel'
import { TravelMap } from './panels/TravelMap'
import './panels/panels.css'

export function InfoPanel() {
  const { open } = useInteraction()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closePanel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null
  switch (open.interaction.action) {
    case 'postcard':
      return <PostcardView open={open} key={open.item} />
    case 'killerSudoku':
      return <SudokuPanel />
    case 'bookReviews':
      return <BooksPanel open={open} key={open.item ?? 'all'} />
    case 'travelMap':
      return <TravelMap />
    case 'quoteOfTheDay':
      return <QuotePanel />
    case 'vase':
      return <VasePanel />
    case 'ladybug':
      return <LadybugNote />
    case 'openProfileLink':
      return <LinkPanel open={open} />
    case 'workPage':
      return null
    default:
      return <LaterPanel open={open} />
  }
}
