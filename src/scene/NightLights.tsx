// Night lighting: every lamp switches on by itself after dark, in warm pools of
// light. Only the green table lamp and the floor lamp's uplight cast shadows.
// The three colour-changing heads open the colour wheel when clicked.

import { createPortal, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Color, Object3D, PointLight, RectAreaLight, SpotLight } from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { mood, useMoodName } from '../mood/store'
import { cottageGlowUniforms } from './cottageGlow'
import { LAMP_POS, lampBrightness, READING_TARGET, SHADE_GLOW, useLampColours, type LampId } from './lamps'

/** Light strengths at full night (candela / nits, three.js physical units). */
const POWER = { floorUp: 2.4, floorReading: 5, green: 1.8, tulip: 0.3, wallLight: 9, lantern: 1.4 }
/** How bright each shade glows (emissive), relative to its light colour. */
const SHADE = { floorUp: 1.6, floorReading: 1.8, green: 1.4, tulip: 0.6 }
const TULIP = new Color('#ffcf8a')
const WALL_LIGHT = '#fff0d8'
/** Warm ambient glow around the outside of the cottage at night (see cottageGlow.ts). */
const COTTAGE_GLOW = { colour: '#ffc78a', strength: 0.85, roof: 1 }

/** The lantern beside the fake front door, outside the left wall (scene-manifest → lights.doorLantern). */
const LANTERN = { pos: [-1.655, 1.82, 1.77] as const, colour: '#ffb45c' }

export type LampClick = { id: LampId; x: number; y: number }

export function NightLights({ shadows, onLampClick }: { shadows: boolean; onLampClick: (c: LampClick) => void }) {
  const name = useMoodName()
  const colours = useLampColours()
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const [wallLeft, setWallLeft] = useState<Object3D | null>(null)

  const floorUp = useRef<PointLight>(null)
  const reading = useRef<SpotLight>(null)
  const green = useRef<PointLight>(null)
  const tulip = useRef<PointLight>(null)
  const wall = useRef<RectAreaLight>(null)
  const lantern = useRef<PointLight>(null)

  useMemo(() => RectAreaLightUniformsLib.init(), [])

  // the wall light hangs on the left wall, so it slides with it (Phase 3)
  useFrame(() => {
    if (!wallLeft) {
      const w = scene.getObjectByName('Wall_Left')
      if (w) setWallLeft(w)
    }
  })

  // the reading head is aimed at the butterfly poster
  useLayoutEffect(() => {
    if (reading.current) {
      reading.current.target.position.copy(READING_TARGET)
      reading.current.target.updateMatrixWorld()
    }
  })

  // colour changes and lamps switching on or off redraw the (static) shadow maps
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
  }, [colours, name, gl])

  const tmp = useMemo(() => new Color(), [])
  useFrame(() => {
    const on = mood.current.lamps
    const set = (l: PointLight | SpotLight | RectAreaLight | null, hex: string | Color, power: number) => {
      if (!l) return
      l.color.set(hex)
      l.intensity = power * on
      l.visible = on > 0.01
    }
    const k = lampBrightness() // the colour wheel's brightness slider
    set(floorUp.current, colours.floorUp, POWER.floorUp * k)
    set(reading.current, colours.floorReading, POWER.floorReading * k)
    set(green.current, colours.green, POWER.green * k)
    set(tulip.current, TULIP, POWER.tulip)
    set(wall.current, WALL_LIGHT, POWER.wallLight)
    set(lantern.current, LANTERN.colour, POWER.lantern)
    cottageGlowUniforms.uCottageGlow.value.set(COTTAGE_GLOW.colour).multiplyScalar(COTTAGE_GLOW.strength * on)
    cottageGlowUniforms.uCottageRoofGlow.value.set(COTTAGE_GLOW.colour).multiplyScalar(COTTAGE_GLOW.roof * on)
    // lamp shades glow in their light's colour
    // shades follow the slider more gently, so they still read as lit when dimmed
    const shade = on * Math.sqrt(k)
    SHADE_GLOW.floorUp.color.value.copy(tmp.set(colours.floorUp)).multiplyScalar(SHADE.floorUp * shade)
    SHADE_GLOW.floorReading.color.value.copy(tmp.set(colours.floorReading)).multiplyScalar(SHADE.floorReading * shade)
    SHADE_GLOW.green.color.value.copy(tmp.set(colours.green)).multiplyScalar(SHADE.green * shade)
    SHADE_GLOW.tulip.color.value.copy(TULIP).multiplyScalar(SHADE.tulip * on)
  })

  const castShadow = shadows
  return (
    <group name="NightLights">
      <pointLight
        ref={floorUp}
        position={LAMP_POS.floorUp}
        distance={7}
        decay={2}
        castShadow={castShadow}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.002}
        shadow-camera-near={0.05}
      />
      <spotLight ref={reading} position={LAMP_POS.floorReading} angle={0.8} penumbra={1} distance={6} decay={2} />
      <pointLight
        ref={green}
        position={LAMP_POS.green}
        distance={6}
        decay={2}
        castShadow={castShadow}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.002}
        shadow-camera-near={0.05}
      />
      <pointLight ref={tulip} position={LAMP_POS.tulip} distance={2.5} decay={2} />
      {wallLeft &&
        createPortal(
          <>
            {/* a tube light along the wall, shining into the room (+X) */}
            <rectAreaLight
              ref={wall}
              position={[LAMP_POS.wallLight.x + 0.04, LAMP_POS.wallLight.y, LAMP_POS.wallLight.z]}
              rotation={[0, Math.PI / 2, 0]}
              width={0.72}
              height={0.07}
            />
            {/* the door lantern outside: a small warm pool on the stone and the step */}
            <pointLight ref={lantern} position={LANTERN.pos} distance={2.2} decay={2} />
          </>,
          wallLeft,
        )}
      {name === 'night' && <LampHitAreas onLampClick={onLampClick} />}
    </group>
  )
}

/**
 * Invisible click targets around the three colour-changing heads, so the
 * pointer only has to test a few simple shapes rather than the whole room.
 */
function LampHitAreas({ onLampClick }: { onLampClick: (c: LampClick) => void }) {
  const click = (id: LampId) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return // that was a drag to orbit
    e.stopPropagation()
    onLampClick({ id, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY })
  }
  const hover = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      document.body.style.cursor = ''
    },
  }
  return (
    <group name="LampHitAreas">
      <mesh position={[LAMP_POS.floorUp.x, 1.82, LAMP_POS.floorUp.z]} onClick={click('floorUp')} {...hover}>
        <cylinderGeometry args={[0.3, 0.2, 0.22, 10]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <mesh position={[LAMP_POS.floorReading.x, 1.56, LAMP_POS.floorReading.z]} onClick={click('floorReading')} {...hover}>
        <sphereGeometry args={[0.22, 10, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <mesh position={[-0.085, 0.98, -2.031]} onClick={click('green')} {...hover}>
        <cylinderGeometry args={[0.17, 0.17, 0.52, 10]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}
