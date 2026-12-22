import { Canvas } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { NeutralToneMapping } from 'three'
import { initialQuality, QUALITY, saveQuality, type QualityLevel } from './config/quality'
import { Experience } from './scene/Experience'
import { useMoodName } from './mood/store'
import { closeChat, useChat } from './chat/store'
import { closePanel, useInteraction } from './interaction/store'
import { useTour } from './avatar/tour'
import { usePlay } from './play/store'
import { ChatPanel } from './ui/ChatPanel'
import { LampColourButton } from './ui/ColourWheel'
import { InfoPanel } from './ui/InfoPanel'
import { LoadingScreen } from './ui/LoadingScreen'
import { Mailbox } from './ui/Mailbox'
import { PhotoMode } from './ui/PhotoMode'
import { PlayHud } from './ui/PlayHud'
import { SoundButton } from './ui/SoundButton'
import { TimeOfDay } from './ui/TimeOfDay'
import { TourControls } from './ui/TourControls'

export function App() {
  const [level, setLevel] = useState<QualityLevel>(initialQuality)
  const quality = QUALITY[level]
  const [wheelOpen, setWheelOpen] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)
  const moodName = useMoodName()
  const { open: panel } = useInteraction()
  const { open: chat } = useChat()
  const { mode } = usePlay()
  const { active: touring } = useTour()
  // one pop-up at a time: an object's panel, the chat, the mailbox and the lamp wheel close each other
  useEffect(() => {
    if (panel) {
      setWheelOpen(false)
      setMailOpen(false)
      closeChat()
    }
  }, [panel])
  useEffect(() => {
    if (chat) {
      setWheelOpen(false)
      setMailOpen(false)
      closePanel()
    }
  }, [chat])
  useEffect(() => {
    if (!mode) return
    setWheelOpen(false)
    setMailOpen(false)
    closePanel()
    closeChat()
  }, [mode])
  const toggleWheel = (open: boolean) => {
    if (open) {
      closePanel()
      closeChat()
      setMailOpen(false)
    }
    setWheelOpen(open)
  }
  const toggleMail = (open: boolean) => {
    if (open) {
      closePanel()
      closeChat()
      setWheelOpen(false)
    }
    setMailOpen(open)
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
        // from the front-left: the cottage in the middle, Chi at its front door
        camera={{ position: [-8.6, 3.0, 10.2], fov: 40, near: 0.1, far: 2000 }}
      >
        <Experience quality={quality} onLampClick={() => toggleWheel(true)} />
      </Canvas>
      {mode === 'photo' ? (
        <PhotoMode />
      ) : (
        <>
          {moodName === 'night' && <LampColourButton open={wheelOpen} onToggle={toggleWheel} />}
          <Mailbox open={mailOpen} onToggle={toggleMail} besideLamp={moodName === 'night'} />
          <InfoPanel />
          <ChatPanel />
          {mode !== 'cozy' && <TourControls />}
          <PlayHud touring={touring} />
          <div className="hud">
            <SoundButton />
            <TimeOfDay />
            <button className="hud-button" onClick={toggle} title="Lower settings for slower devices">
              Graphics: {level === 'high' ? 'High' : 'Low'}
            </button>
          </div>
        </>
      )}
      <LoadingScreen />
    </>
  )
}
