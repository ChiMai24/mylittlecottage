// Lives in the scene: keeps the music on the piece for the moment (time of
// day, or reading in cozy mode) and the outdoor sounds in step with the camera.

import { useFrame } from '@react-three/fiber'
import { mood } from '../mood/store'
import { playState } from '../play/store'
import { stepAmbience } from './ambience'
import { playMusic } from './music'

export function SoundScape() {
  useFrame(({ camera }, dt) => {
    if (playState().mode === 'cozy') playMusic('reading', mood.name === 'night' ? 0.8 : 1)
    else playMusic(mood.name)
    stepAmbience(camera, dt)
  })
  return null
}
