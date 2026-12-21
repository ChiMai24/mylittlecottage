import { Canvas } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { NeutralToneMapping } from 'three'
import { initialQuality, QUALITY, saveQuality, type QualityLevel } from './config/quality'
import { Experience } from './scene/Experience'
import { useMoodName } from './mood/store'
import { closePanel, useInteraction } from './interaction/store'
import { LampColourButton } from './ui/ColourWheel'
import { InfoPanel } from './ui/InfoPanel'
import { LoadingScreen } from './ui/LoadingScreen'
import { TimeOfDay } from './ui/TimeOfDay'

export function App() {
  const [level, setLevel] = useState<QualityLevel>(initialQuality)
  const quality = QUALITY[level]
  const [wheelOpen, setWheelOpen] = useState(false)
  const moodName = useMoodName()
  const { open: panel } = useInteraction()
  // one pop-up at a time: an object's panel closes the lamp wheel and vice versa
  useEffect(() => {
    if (panel) setWheelOpen(false)
  }, [panel])
  const toggleWheel = (open: boolean) => {
    if (open) closePanel()
    setWheelOpen(open)
  }

  const toggle = () => {
    const next = level === 'high' ? 'low' : 'high'
    saveQuality(next)
    setLevel(next)
  }

  return (
    <>
      <Canvas
        shadows="percentage"
        dpr={quality.dpr}
        gl={{ antialias: true, toneMapping: NeutralToneMapping }}
        camera={{ position: [6, 2.6, 13], fov: 40, near: 0.1, far: 2000 }}
      >
        <Experience quality={quality} onLampClick={() => toggleWheel(true)} />
      </Canvas>
      {moodName === 'night' && <LampColourButton open={wheelOpen} onToggle={toggleWheel} />}
      <InfoPanel />
      <div className="hud">
        <TimeOfDay />
        <button className="hud-button" onClick={toggle} title="Lower settings for slower devices">
          Graphics: {level === 'high' ? 'High' : 'Low'}
        </button>
      </div>
      <LoadingScreen />
    </>
  )
}
