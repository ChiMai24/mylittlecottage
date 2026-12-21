// The lamp colour control: a round button with a light-bulb icon in the top
// right corner opens a colour wheel that recolours all three lamps at once
// (the floor lamp's two heads and the green table lamp). Pick a hue and
// strength on the wheel, or go back to the default warm white. A five-step
// slider brightens or dims the lamps and the room's night fill together. The lamps only
// shine at night, so the button shows only then.

import { useEffect, useRef } from 'react'
import { BRIGHTNESS_STEPS, lampColour, setAllLampColours, setLampBrightness, useLampBrightness, useLampColours, WARM_WHITE } from '../scene/lamps'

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

/** A simple light-bulb outline with a few rays. */
function BulbIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 17.5h6M10 20.5h4" />
      <path d="M12 5.5a5 5 0 0 0-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 0 0-3-9z" />
      <path d="M12 1.5v1.2M4.6 4.6l.9.9M19.4 4.6l-.9.9M2.5 11h1.2M20.3 11h1.2" />
    </svg>
  )
}

export function LampColourButton({ open, onToggle }: { open: boolean; onToggle: (open: boolean) => void }) {
  const colours = useLampColours()
  return (
    <div className="lamp-colour">
      <button
        className={`lamp-colour-button${open ? ' is-open' : ''}`}
        onClick={() => onToggle(!open)}
        aria-label="Lamp colour"
        aria-expanded={open}
        title="Lamp colour"
        style={{ color: colours.floorUp === WARM_WHITE ? undefined : colours.floorUp }}
      >
        <BulbIcon />
      </button>
      {open && <ColourWheel onClose={() => onToggle(false)} />}
    </div>
  )
}

function ColourWheel({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const dragging = useRef(false)
  const colours = useLampColours()
  const brightness = useLampBrightness()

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
    setAllLampColours(hsvToHex(hue, d, 1))
  }

  return (
    <div className="paper-panel colour-wheel" role="dialog" aria-label="Lamp colour">
      <div className="paper-panel-head">
        <span>Lamp colour</span>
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
        <span className="swatch" style={{ background: colours.floorUp ?? lampColour('floorUp') }} />
        <button className="hud-button" onClick={() => setAllLampColours(WARM_WHITE)}>
          Warm white
        </button>
      </div>
      <label className="brightness">
        <span className="brightness-label">
          <span>Dim</span>
          <span>Brightness</span>
          <span>Bright</span>
        </span>
        <input
          type="range"
          min={0}
          max={BRIGHTNESS_STEPS.length - 1}
          step={1}
          value={brightness}
          onChange={(e) => setLampBrightness(Number(e.target.value))}
          aria-valuetext={`${brightness + 1} of ${BRIGHTNESS_STEPS.length}`}
        />
        <span className="brightness-ticks" aria-hidden="true">
          {BRIGHTNESS_STEPS.map((_, i) => (
            <span key={i} className={i <= brightness ? 'is-on' : ''} />
          ))}
        </span>
      </label>
    </div>
  )
}
