import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import type { QualitySettings } from '../config/quality'
import { mood } from '../mood/store'
import { makeDrifts } from './drifts'
import { Fireflies } from './Fireflies'
import { Flora } from './Flora'
import { meadowUniforms } from './meadowShader'
import { Path } from './Path'
import { Plinth } from './Plinth'
import { Pond } from './Pond'
import { PondChair } from './PondChair'
import { Clouds, Moon, SkyDome, Stars } from './Sky'
import { Terrain } from './Terrain'

/** Ticks the shared wind / cloud-shadow clock. */
function MeadowClock() {
  useFrame((_, dt) => {
    meadowUniforms.uTime.value += Math.min(dt, 0.1)
    meadowUniforms.uCloudShadow.value = mood.current.cloudShadow
  })
  return null
}

/** Everything outside the room: ground, grass and flowers, pond, path, plinth, sky and clouds. */
export function Meadow({ quality }: { quality: QualitySettings }) {
  const drifts = useMemo(makeDrifts, [])
  return (
    <group name="Meadow">
      <MeadowClock />
      <SkyDome />
      <Stars />
      <Moon />
      <Clouds count={quality.clouds} />
      <Terrain drifts={drifts} />
      <Flora drifts={drifts} grassCount={quality.grassTufts} flowerCount={quality.flowers} />
      <Pond />
      <PondChair />
      <Path />
      <Plinth />
      <Fireflies count={quality.level === 'high' ? 140 : 60} />
    </group>
  )
}
