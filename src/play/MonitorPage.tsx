// Chi's work on her monitor: the camera glides right up to the screen and a
// real, scrollable web page (WorkPage.tsx) opens on it. "Full screen" lifts the
// page off the monitor. Phones go straight to full screen: the monitor would
// be too small to read there.

import { Html } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { glideCamera, holdControls } from '../interaction/cameraGlide'
import { closePanel, useInteraction } from '../interaction/store'
import { WorkPage } from '../ui/panels/WorkPage'

/** The screen: its centre, size, and the way it faces (measured from Monitor_MonitorScreen). */
const CENTRE = new Vector3(1.1665, 0.934, -1.6205)
const SIZE = { w: 0.5256, h: 0.3 }
const OUT = new Vector3(-0.9989, 0, -0.0476).normalize()
/** The page is laid out this wide and shrunk to fit the screen. */
const PAGE = { w: 1100, h: Math.round((1100 * SIZE.h) / SIZE.w) }
const FULL_SCREEN_BELOW = 700

export function MonitorPage() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const { open } = useInteraction()
  const on = open?.interaction.action === 'workPage'
  const [arrived, setArrived] = useState(false)
  const [full, setFull] = useState(false)

  useEffect(() => {
    if (!on) return
    let live = true
    setFull(window.innerWidth < FULL_SCREEN_BELOW)
    holdControls(true) // the page scrolls with the wheel, not the camera
    // fill the view with the screen, with a little of the room round it
    const half = Math.tan((camera.fov * Math.PI) / 360)
    const d = Math.max(SIZE.h / (2 * half * 0.86), SIZE.w / (2 * half * camera.aspect * 0.86))
    glideCamera(CENTRE.clone().addScaledVector(OUT, d), CENTRE.clone(), 1.3, () => live && setArrived(true))
    return () => {
      live = false
      setArrived(false)
      holdControls(false)
      // step back from the desk, so the visitor isn't left with their nose on the screen
      const back = CENTRE.clone().add(new Vector3(-1.15, 0.62, 0.25))
      glideCamera(back, CENTRE.clone())
    }
  }, [on, camera])

  const quaternion = useMemo(() => {
    const y = new Vector3(0, 1, 0)
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, OUT), y, OUT))
  }, [])

  if (!on || !arrived) return null
  if (full)
    return (
      <Html calculatePosition={() => [0, 0]}>
        {createPortal(<WorkPage full onToggleFull={window.innerWidth < FULL_SCREEN_BELOW ? undefined : () => setFull(false)} onClose={closePanel} />, document.body)}
      </Html>
    )
  return (
    <group position={CENTRE.clone().addScaledVector(OUT, 0.002)} quaternion={quaternion}>
      <Html transform distanceFactor={(SIZE.w / PAGE.w) * 400} zIndexRange={[24, 0]} style={{ width: PAGE.w, height: PAGE.h }}>
        <WorkPage onToggleFull={() => setFull(true)} onClose={closePanel} />
      </Html>
    </group>
  )
}
