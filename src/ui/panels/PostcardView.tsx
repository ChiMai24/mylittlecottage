// A postcard off the wall: it flies from its place on the wall to the middle
// of the screen, flips over to show Chi's words, and can become a jigsaw.
// Closing it sends it back to the wall.

import { playSound } from '../../audio/sfx'
import { useEffect, useRef, useState } from 'react'
import { PINS, POSTCARDS } from '../../content/objects'
import { askToOpen, closePanel, type OpenPanel } from '../../interaction/store'
import { load, save } from '../../play/store'
import { Jigsaw } from './Jigsaw'
import { ToWrite } from './Paper'

const FILE = 'content/postcards.md'
const SOLVED_KEY = 'chi-room:jigsaws'
const MOVE_MS = 520

export function PostcardView({ open }: { open: OpenPanel }) {
  const id = open.item ?? ''
  const text = POSTCARDS.find((p) => p.id === id)
  const [aspect, setAspect] = useState<number | null>(null)
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [playing, setPlaying] = useState(false)
  const [away, setAway] = useState(true) // on the wall: just opened, or closing
  const [solved, setSolved] = useState<string[]>(() => load<string[]>(SOLVED_KEY, [], Array.isArray))
  const card = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

  const turned = useRef(false)
  useEffect(() => {
    if (turned.current || side === 'back') playSound('page')
    turned.current = true
  }, [side])

  // the picture's shape decides the card's
  useEffect(() => {
    if (!open.picture) return setAspect(1.4)
    const img = new Image()
    img.onload = () => setAspect(img.width / img.height)
    img.src = open.picture
  }, [open.picture])

  // off the wall, then over to its back
  useEffect(() => {
    if (!aspect) return
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setAway(false)))
    const flip = setTimeout(() => !closing.current && setSide('back'), MOVE_MS + 900)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(flip)
    }
  }, [aspect])

  const close = () => {
    if (closing.current) return
    closing.current = true
    setPlaying(false)
    setSide('front')
    setAway(true)
    setTimeout(closePanel, MOVE_MS - 40)
  }
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation() // InfoPanel's Escape would close it without the flight home
      closeRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  if (!aspect) return null
  const phone = window.innerWidth < 700
  const room = { w: window.innerWidth * (phone ? 0.92 : 0.8), h: window.innerHeight * 0.7 }
  const width = Math.min(room.w, room.h * aspect, 760)
  const height = width / aspect
  const centre = { x: window.innerWidth / 2, y: window.innerHeight * 0.45 }
  const from = open.from
  const home = from
    ? `translate(${from.x + from.w / 2 - centre.x}px, ${from.y + from.h / 2 - centre.y}px) scale(${Math.max(from.w / width, from.h / height)})`
    : 'translate(0, 40px) scale(0.6)'
  const pin = text?.pin && PINS.find((p) => p.name.toLowerCase() === text.pin.toLowerCase())

  return (
    <div className={`postcard-stage${away ? ' is-away' : ''}`} role="dialog" aria-modal="true" aria-label={open.title}>
      <div className="postcard-backdrop" onClick={close} />
      {playing && open.picture ? (
        <div className="postcard-game">
          <Jigsaw
            picture={open.picture}
            aspect={aspect}
            onSolved={() => {
              if (solved.includes(id)) return
              const next = [...solved, id]
              setSolved(next)
              save(SOLVED_KEY, next)
            }}
          />
        </div>
      ) : (
        <div
          ref={card}
          className="postcard-place"
          style={{ left: centre.x - width / 2, top: centre.y - height / 2, width, height, transform: away ? home : 'none', opacity: away && !from ? 0 : 1, transitionDuration: `${MOVE_MS}ms` }}
        >
          <div className={`postcard-card is-${side}`} onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}>
            <div className="postcard-face postcard-front">{open.picture && <img src={open.picture} alt={open.title} draggable={false} />}</div>
            <div className={`postcard-face postcard-back${aspect < 1 ? ' is-tall' : ''}`} aria-hidden={side === 'front'}>
              <div className="postcard-story">
                {text?.story ? <p>{text.story}</p> : <ToWrite what="The story behind this card" file={FILE} />}
                {text?.funFact && (
                  <p className="postcard-fact">
                    <strong>Fun fact</strong> {text.funFact}
                  </p>
                )}
              </div>
              <div className="postcard-address">
                <span className="postcard-stamp" aria-hidden="true">
                  {open.picture && <img src={open.picture} alt="" />}
                </span>
                <p className={text?.place ? '' : 'is-empty'}>{text?.place || '[place]'}</p>
                <p className={text?.when ? '' : 'is-empty'}>{text?.when || '[when]'}</p>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="postcard-bar">
        {playing ? (
          <button className="hud-button" onClick={() => setPlaying(false)}>
            Back to the card
          </button>
        ) : (
          <>
            <button className="hud-button" onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}>
              Flip it
            </button>
            {open.picture && (
              <button className="hud-button" onClick={() => setPlaying(true)}>
                {solved.includes(id) ? 'Puzzle again (solved!)' : 'Make it a puzzle'}
              </button>
            )}
            {pin && (
              <button className="hud-button" onClick={() => askToOpen('magnets')}>
                On the map
              </button>
            )}
          </>
        )}
        <button className="hud-button" onClick={close}>
          {open.from ? 'Back on the wall' : 'Close'}
        </button>
      </div>
    </div>
  )
}
