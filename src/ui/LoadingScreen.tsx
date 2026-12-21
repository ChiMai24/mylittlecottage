// Loading screen: petals drift down and a little butterfly flutters across a
// soft meadow sky while the models load, with a progress bar. It fades out
// once everything is in.

import { useProgress } from '@react-three/drei'
import { useEffect, useRef, useState } from 'react'
import { useSceneReady } from './sceneReady'

const PETALS = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: (i * 0.73) % 6,
  duration: 6 + ((i * 1.9) % 4),
  size: 9 + ((i * 5) % 8),
  hue: ['#f6b8cf', '#fbd3e1', '#f9e3b0', '#e8d2f4'][i % 4],
}))

export function LoadingScreen() {
  const { active, progress: raw } = useProgress()
  // new files join the queue as others finish, so the raw figure can dip; never show it going backwards
  const best = useRef(0)
  best.current = Math.max(best.current, raw)
  const progress = best.current
  const ready = useSceneReady()
  const done = !active && raw >= 100 && ready
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 900)
    return () => clearTimeout(t)
  }, [done])

  if (gone) return null
  return (
    <div className={`loading${done ? ' is-done' : ''}`} aria-live="polite">
      <div className="loading-petals" aria-hidden="true">
        {PETALS.map((p, i) => (
          <span
            key={i}
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.72,
              background: p.hue,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
            }}
          />
        ))}
      </div>
      <div className="loading-card">
        <svg className="loading-butterfly" viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">
          <g className="wing wing-left">
            <path d="M31 24 C 22 4, 4 2, 6 16 C 8 26, 20 28, 31 24 Z" fill="#f4a9c8" />
            <path d="M31 25 C 20 28, 10 38, 18 44 C 25 48, 30 36, 31 25 Z" fill="#f9cfe0" />
          </g>
          <g className="wing wing-right">
            <path d="M33 24 C 42 4, 60 2, 58 16 C 56 26, 44 28, 33 24 Z" fill="#f4a9c8" />
            <path d="M33 25 C 44 28, 54 38, 46 44 C 39 48, 34 36, 33 25 Z" fill="#f9cfe0" />
          </g>
          <rect x="30.5" y="16" width="3" height="18" rx="1.5" fill="#7a5a48" />
        </svg>
        <p className="loading-text">Growing the meadow…</p>
        <div className="loading-bar" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="loading-percent">{Math.round(progress)}%</p>
      </div>
    </div>
  )
}
