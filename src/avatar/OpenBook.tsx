// The little open book she holds while she reads on the bean bag: a pink cover
// and two cream pages, resting between her hands in the cross-legged clip.

import { useMemo } from 'react'
import { BoxGeometry, MeshStandardMaterial } from 'three'
import { patchRoomMaterial } from '../scene/roomMaterials'

const PAGE = { w: 0.1, h: 0.14 }
/** Between her hands (the clip's left hand is at 0.12, 0.47, 0.17; the right at -0.04, 0.45, 0.18). */
const AT = [0.04, 0.55, 0.27] as const

export function OpenBook() {
  const { cover, pages, pink, cream } = useMemo(() => {
    const make = (color: string) => {
      const m = new MeshStandardMaterial({ color, roughness: 0.9 })
      patchRoomMaterial(m)
      return m
    }
    return {
      cover: new BoxGeometry(PAGE.w + 0.006, 0.004, PAGE.h + 0.01),
      pages: new BoxGeometry(PAGE.w, 0.009, PAGE.h),
      pink: make('#d9628f'),
      cream: make('#fff6e3'),
    }
  }, [])
  return (
    <group position={AT} rotation-x={0.75} raycast={() => {}}>
      {[-1, 1].map((side) => (
        <group key={side} rotation-z={side * 0.22}>
          <mesh geometry={cover} material={pink} position={[(side * PAGE.w) / 2, -0.006, 0]} />
          <mesh geometry={pages} material={cream} position={[(side * PAGE.w) / 2, 0, 0]} />
        </group>
      ))}
    </group>
  )
}
