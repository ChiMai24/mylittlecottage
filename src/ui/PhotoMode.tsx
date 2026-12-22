// Photo mode (the camera on the bookshelf): a viewfinder over the room, a
// shutter, and the picture comes out as a postcard with the room's stamp and
// the visitor's own message, ready to download. Nothing leaves their computer.

import { useEffect, useRef, useState } from 'react'
import { playSound } from '../audio/sfx'
import { STAMP } from '../content/objects'
import { takePhoto } from '../play/PhotoShot'
import { setMode } from '../play/store'

const PHOTO_WIDTH = 1500
const MAX_MESSAGE = 90

export function PhotoMode() {
  const frame = useRef<HTMLDivElement>(null)
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null)
  const [flash, setFlash] = useState(0)
  const leave = () => setMode(null)

  const snap = async () => {
    const r = frame.current!.getBoundingClientRect()
    const shot = await takePhoto({ x: r.left, y: r.top, w: r.width, h: r.height }, PHOTO_WIDTH)
    setFlash((n) => n + 1)
    playSound('shutter')
    setPhoto(shot)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return photo ? setPhoto(null) : leave()
      const onButton = e.target instanceof HTMLElement && /^(BUTTON|INPUT)$/.test(e.target.tagName)
      if (!photo && !onButton && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        void snap()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [photo]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="viewfinder" aria-hidden={!!photo}>
        <div className="viewfinder-frame" ref={frame}>
          {['tl', 'tr', 'bl', 'br'].map((c) => (
            <i key={c} className={`corner is-${c}`} />
          ))}
          <i className="viewfinder-cross" />
        </div>
      </div>
      {!photo && (
        <div className="photo-bar" role="region" aria-label="Photo mode">
          <span>Drag and zoom to frame your shot</span>
          <button className="shutter" data-quiet onClick={() => void snap()} aria-label="Take the picture" />
          <button className="hud-button" onClick={leave}>
            Done
          </button>
        </div>
      )}
      {flash > 0 && <div className="photo-flash" key={flash} />}
      {photo && <Developed photo={photo} onAgain={() => setPhoto(null)} onDone={leave} />}
    </>
  )
}

function Developed({ photo, onAgain, onDone }: { photo: HTMLCanvasElement; onAgain: () => void; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [message, setMessage] = useState(STAMP.message)
  useEffect(() => drawPostcard(canvas.current!, photo, message), [photo, message])

  const download = () =>
    canvas.current!.toBlob(
      (blob) => {
        if (!blob) return
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'postcard-from-the-meadow.jpg'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      },
      'image/jpeg',
      0.92,
    )

  return (
    <div className="developed" role="dialog" aria-modal="true" aria-label="Your postcard">
      <canvas ref={canvas} aria-label={`A postcard of the room. Message: ${message}`} role="img" />
      <div className="developed-bar">
        <input value={message} maxLength={MAX_MESSAGE} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()} placeholder="Write a message" aria-label="Your message on the postcard" />
        <button className="hud-button is-on" onClick={download}>
          Download
        </button>
        <button className="hud-button" onClick={onAgain}>
          Take another
        </button>
        <button className="hud-button" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  )
}

const INK = '#5a4a3a'
const HAND = "'Segoe Print', 'Bradley Hand', 'Chalkboard SE', 'Comic Sans MS', cursive"

/** Cream card, the photo, the message in handwriting, and the stamp with its postmark. */
function drawPostcard(canvas: HTMLCanvasElement, photo: HTMLCanvasElement, message: string) {
  const edge = 54
  const strip = 190
  const w = photo.width + edge * 2
  const h = photo.height + edge + strip
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fbf6ea'
  g.fillRect(0, 0, w, h)
  g.drawImage(photo, edge, edge)
  g.strokeStyle = 'rgba(90,74,58,0.18)'
  g.lineWidth = 2
  g.strokeRect(edge, edge, photo.width, photo.height)

  // message: one or two lines, shrunk to fit beside the stamp
  g.fillStyle = INK
  g.textBaseline = 'middle'
  const room = photo.width - 330
  let size = 62
  let lines: string[] = []
  for (; size > 26; size -= 3) {
    g.font = `${size}px ${HAND}`
    lines = []
    let line = ''
    for (const word of message.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (line && g.measureText(next).width > room) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
    if (lines.length * size * 1.3 <= strip - 36 && lines.every((l) => g.measureText(l).width <= room)) break
  }
  lines.forEach((l, i) => g.fillText(l, edge + 8, h - strip / 2 + (i - (lines.length - 1) / 2) * size * 1.3, room))

  drawStamp(g, w - edge - 232, h - 292, 212, 252)
}

function drawStamp(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.save()
  g.translate(x + w / 2, y + h / 2)
  g.rotate(0.045)
  g.translate(-w / 2, -h / 2)
  g.shadowColor = 'rgba(60,40,20,0.3)'
  g.shadowBlur = 14
  g.shadowOffsetY = 4
  // paper with a perforated edge: bites taken out all the way round
  const r = 7
  g.fillStyle = '#fffdf6'
  g.beginPath()
  g.rect(0, 0, w, h)
  for (const [len, at] of [
    [w, (t: number) => [t, 0]],
    [w, (t: number) => [t, h]],
    [h, (t: number) => [0, t]],
    [h, (t: number) => [w, t]],
  ] as [number, (t: number) => number[]][]) {
    const n = Math.round(len / (r * 3))
    for (let i = 0; i <= n; i++) {
      const [cx, cy] = at((i / n) * len)
      g.moveTo(cx + r, cy)
      g.arc(cx, cy, r, 0, Math.PI * 2, true)
    }
  }
  g.fill()
  g.shadowColor = 'transparent'

  // the picture: the cottage in its meadow
  const m = 20
  g.save()
  g.beginPath()
  g.rect(m, m, w - m * 2, h - m * 2)
  g.clip()
  const sky = g.createLinearGradient(0, m, 0, h)
  sky.addColorStop(0, '#8cc3ec')
  sky.addColorStop(1, '#f7dbe6')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#ffffff'
  for (const [cx, cy, cr] of [[58, 66, 13], [75, 60, 17], [94, 67, 12]]) {
    g.beginPath()
    g.arc(cx, cy, cr, 0, 7)
    g.fill()
  }
  g.fillStyle = '#8cc54c'
  g.beginPath()
  g.ellipse(w * 0.3, h - 32, w * 0.8, 62, 0, 0, 7)
  g.fill()
  g.fillStyle = '#62ae3c'
  g.beginPath()
  g.ellipse(w * 0.85, h - 20, w * 0.75, 56, 0, 0, 7)
  g.fill()
  const poly = (colour: string, ...p: number[]) => {
    g.fillStyle = colour
    g.beginPath()
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.fill()
  }
  poly('#8a7f78', 126, 86, 140, 86, 140, 118, 126, 118)
  poly('#e8d3ae', 72, 122, 142, 122, 142, 174, 72, 174)
  poly('#6f8a55', 60, 126, 82, 92, 132, 92, 154, 126)
  poly('#b0683f', 98, 146, 116, 146, 116, 174, 98, 174)
  poly('#fff0b8', 80, 136, 92, 136, 92, 149, 80, 149)
  poly('#fff0b8', 122, 136, 134, 136, 134, 149, 122, 149)
  ;[[40, 190], [58, 200], [84, 192], [128, 198], [152, 188], [168, 202]].forEach(([fx, fy], i) => {
    g.fillStyle = ['#f7a8c9', '#ffe066', '#ffffff'][i % 3]
    g.beginPath()
    g.arc(fx, fy, 4.5, 0, 7)
    g.fill()
  })
  g.fillStyle = 'rgba(255,253,246,0.94)'
  g.fillRect(m, h - m - 30, w, 30)
  g.restore()
  g.fillStyle = '#b0507f'
  g.textAlign = 'center'
  g.font = "700 21px 'Nunito', 'Segoe UI', sans-serif"
  g.fillText(STAMP.room, w / 2, h - m - 14, w - m * 2 - 8)
  g.restore()

  // postmark: rings with today's date, and wavy lines over the stamp's corner
  g.save()
  g.translate(x - 8, y + h * 0.56)
  g.rotate(-0.2)
  g.strokeStyle = g.fillStyle = 'rgba(70,60,80,0.62)'
  g.lineWidth = 3
  for (const ring of [62, 46]) {
    g.beginPath()
    g.arc(0, 0, ring, 0, 7)
    g.stroke()
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = "700 19px 'Nunito', 'Segoe UI', sans-serif"
  const today = new Date()
  g.fillText(today.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), 0, -10, 84)
  g.fillText(String(today.getFullYear()), 0, 14, 84)
  for (let k = -2; k <= 2; k++) {
    g.beginPath()
    for (let t = 0; t <= 110; t += 5) g.lineTo(66 + t, k * 15 + Math.sin(t / 9) * 4)
    g.stroke()
  }
  g.restore()
}
