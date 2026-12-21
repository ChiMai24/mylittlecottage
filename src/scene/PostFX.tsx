// A light painterly finish: soft bloom, a gentle colour lift and a faint
// vignette, so the room and the meadow read as one illustration. Bloom grows
// at night so lamps, screens, fairy lights and fireflies glow.

import { useFrame } from '@react-three/fiber'
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type BloomEffect } from 'postprocessing'
import { useRef } from 'react'
import { mood } from '../mood/store'

export function PostFX() {
  const bloom = useRef<BloomEffect>(null)
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = mood.current.bloom
  })
  return (
    <EffectComposer multisampling={4}>
      <Bloom ref={bloom} mipmapBlur intensity={0.35} luminanceThreshold={0.82} luminanceSmoothing={0.2} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <HueSaturation saturation={0.06} />
      <BrightnessContrast brightness={0.02} contrast={0.06} />
      <Vignette offset={0.32} darkness={0.38} />
    </EffectComposer>
  )
}
