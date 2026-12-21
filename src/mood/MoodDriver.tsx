import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Color, Fog } from 'three'
import { moodForDate, moodFromUrl } from './moods'
import { mood, setMood, stepMood } from './store'

const CHECK_EVERY_MS = 30_000

/**
 * Picks the mood from the visitor's local time (re-checked every 30 s),
 * advances the cross-fade, and keeps fog and background in step.
 * Static shadow maps are redrawn while a fade is running.
 */
export function MoodDriver() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const pinned = moodFromUrl()
    setMood(pinned ?? moodForDate(new Date()), true)
    if (pinned) return
    const id = window.setInterval(() => setMood(moodForDate(new Date())), CHECK_EVERY_MS)
    return () => window.clearInterval(id)
  }, [])

  useFrame((_, dt) => {
    stepMood(Math.min(dt, 0.1))
    const p = mood.current
    if (scene.fog instanceof Fog) scene.fog.color.copy(p.fog)
    if (scene.background instanceof Color) scene.background.copy(p.fog)
    scene.environmentIntensity = p.envIntensity
    if (mood.changing) gl.shadowMap.needsUpdate = true
  }, -1) // before everything else reads mood.current

  return null
}
