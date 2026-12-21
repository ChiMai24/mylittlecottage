import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import type { QualitySettings } from '../config/quality'
import { makeDrifts } from './drifts'
import { Flora } from './Flora'
import { meadowUniforms } from './meadowShader'
import { Path } from './Path'
import { Plinth } from './Plinth'
import { Pond } from './Pond'
import { Clouds, SkyDome } from './Sky'
import { Terrain } from './Terrain'

/** Ticks the shared wind / cloud-shadow clock. */
function MeadowClock() {
  useFrame((_, dt) => {
    meadowUniforms.uTime.value += Math.min(dt, 0.1)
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
      <Clouds count={quality.clouds} />
      <Terrain drifts={drifts} />
      <Flora drifts={drifts} grassCount={quality.grassTufts} flowerCount={quality.flowers} />
      <Pond />
      <Path />
      <Plinth />
    </group>
  )
}
