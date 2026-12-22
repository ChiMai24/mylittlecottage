// The speaker button by the time-of-day switch: sound on or off, and separate
// volumes for the music and the room's sounds.

import { useEffect, useRef, useState } from 'react'
import { playSound } from '../audio/sfx'
import { setSound, useSound } from '../audio/settings'

export function SoundButton() {
  const { on, music, sounds } = useSound()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const silent = !on || (music === 0 && sounds === 0)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div className="sound" ref={box}>
      {open && (
        <div className="sound-panel" role="dialog" aria-label="Sound">
          <button className={`hud-button${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setSound({ on: !on })}>
            {on ? 'Sound on' : 'Sound off'}
          </button>
          <Volume label="Music" value={music} disabled={!on} onChange={(v) => setSound({ music: v })} />
          <Volume label="Sounds" value={sounds} disabled={!on} onChange={(v) => setSound({ sounds: v })} onDone={() => playSound('pop')} />
        </div>
      )}
      <button className="hud-button sound-button" aria-expanded={open} aria-label={silent ? 'Sound (off)' : 'Sound'} title="Music and sound" onClick={() => setOpen((o) => !o)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5z" fill="currentColor" />
          {silent ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11" />}
        </svg>
      </button>
    </div>
  )
}

function Volume({ label, value, disabled, onChange, onDone }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void; onDone?: () => void }) {
  return (
    <label className="sound-volume">
      <span>{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={value} disabled={disabled} onChange={(e) => onChange(+e.target.value)} onPointerUp={onDone} />
    </label>
  )
}
