// A small colour wheel for recolouring a lamp at night: pick a hue and
// strength on the wheel, or go back to the default warm white.

import { useEffect, useRef } from 'react'
import { LAMP_LABELS, lampColour, setLampColour, WARM_WHITE, type LampId } from '../scene/lamps'

const SIZE = 168

function hsvToHex(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0')
  return `#${to(f(5))}${to(f(3))}${to(f(1))}`
}

function drawWheel(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1
  canvas.width = SIZE * dpr
  canvas.height = SIZE * dpr
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(canvas.width, canvas.height)
  const r = canvas.width / 2
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const dx = x - r
      const dy = y - r
      const d = Math.hypot(dx, dy) / r
      const i = (y * canvas.width + x) * 4
      if (d > 1) continue
      const hex = hsvToHex(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, d, 1)
      img.data[i] = parseInt(hex.slice(1, 3), 16)
      img.data[i + 1] = parseInt(hex.slice(3, 5), 16)
      img.data[i + 2] = parseInt(hex.slice(5, 7), 16)
      img.data[i + 3] = d > 0.985 ? Math.round((1 - d) / 0.015 * 255) : 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

export function ColourWheel({ lamp, x, y, onClose }: { lamp: LampId; x: number; y: number; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const dragging = useRef(false)

  useEffect(() => {
    if (canvas.current) drawWheel(canvas.current)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const pick = (e: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect()
    const dx = e.clientX - rect.left - rect.width / 2
    const dy = e.clientY - rect.top - rect.height / 2
    const d = Math.min(1, Math.hypot(dx, dy) / (rect.width / 2))
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
    setLampColour(lamp, hsvToHex(hue, d, 1))
  }

  // keep the panel on screen
  const left = Math.min(Math.max(12, x + 16), window.innerWidth - SIZE - 44)
  const top = Math.min(Math.max(12, y - 120), window.innerHeight - SIZE - 120)

  return (
    <div className="paper-panel colour-wheel" style={{ left, top }} role="dialog" aria-label={`Colour for ${LAMP_LABELS[lamp]}`}>
      <div className="paper-panel-head">
        <span>{LAMP_LABELS[lamp]}</span>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <canvas
        ref={canvas}
        style={{ width: SIZE, height: SIZE }}
        onPointerDown={(e) => {
          dragging.current = true
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
          pick(e)
        }}
        onPointerMove={(e) => dragging.current && pick(e)}
        onPointerUp={() => (dragging.current = false)}
      />
      <div className="colour-wheel-row">
        <span className="swatch" style={{ background: lampColour(lamp) }} />
        <button className="hud-button" onClick={() => setLampColour(lamp, WARM_WHITE)}>
          Warm white
        </button>
      </div>
    </div>
  )
}
