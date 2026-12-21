import { Loader } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { NeutralToneMapping } from 'three'
import { initialQuality, QUALITY, saveQuality, type QualityLevel } from './config/quality'
import { Experience } from './scene/Experience'
import { useMoodName } from './mood/store'
import { LampColourButton } from './ui/ColourWheel'
import { TimeOfDay } from './ui/TimeOfDay'

export function App() {
  const [level, setLevel] = useState<QualityLevel>(initialQuality)
  const quality = QUALITY[level]
  const [wheelOpen, setWheelOpen] = useState(false)
  const moodName = useMoodName()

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
        <Experience quality={quality} onLampClick={() => setWheelOpen(true)} />
      </Canvas>
      {moodName === 'night' && <LampColourButton open={wheelOpen} onToggle={setWheelOpen} />}
      <div className="hud">
        <TimeOfDay />
        <button className="hud-button" onClick={toggle} title="Lower settings for slower devices">
          Graphics: {level === 'high' ? 'High' : 'Low'}
        </button>
      </div>
      <Loader
        containerStyles={{ background: '#dcebef' }}
        barStyles={{ background: '#e98fb8', height: 6, borderRadius: 3 }}
        innerStyles={{ background: '#ffffff', width: 220, height: 6, borderRadius: 3 }}
        dataStyles={{ color: '#5b6b4a', fontFamily: 'inherit', fontSize: 14 }}
        dataInterpolation={(p) => `Growing the meadow… ${p.toFixed(0)}%`}
      />
    </>
  )
}
