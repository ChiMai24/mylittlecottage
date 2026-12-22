// The camera side of photo mode: glides to a good starting view, and copies
// the finished frame off the canvas when the visitor presses the shutter.

import { addAfterEffect, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Vector3 } from 'three'
import { TOUR_STOPS } from '../avatar/tour'
import { glideCamera } from '../interaction/cameraGlide'
import { usePlay } from './store'

type Crop = { x: number; y: number; w: number; h: number }
let shoot: ((crop: Crop, width: number) => Promise<HTMLCanvasElement>) | null = null
/** Take the picture: the part of the screen inside `crop` (px), `width` pixels wide. */
export const takePhoto = (crop: Crop, width: number) => shoot?.(crop, width) ?? Promise.reject(new Error('no camera'))

export function PhotoShot() {
  const gl = useThree((s) => s.gl)
  const framing = usePlay().mode === 'photo'

  useEffect(() => {
    // the canvas can only be read right after a frame is drawn, before the browser shows it
    shoot = (crop, width) =>
      new Promise((resolve) => {
        const off = addAfterEffect(() => {
          off()
          const el = gl.domElement
          const box = el.getBoundingClientRect()
          const k = el.width / box.width
          const out = document.createElement('canvas')
          out.width = width
          out.height = Math.round((width * crop.h) / crop.w)
          const ctx = out.getContext('2d')!
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(el, (crop.x - box.left) * k, (crop.y - box.top) * k, crop.w * k, crop.h * k, 0, 0, out.width, out.height)
          resolve(out)
        })
      })
    return () => {
      shoot = null
    }
  }, [gl])

  useEffect(() => {
    if (!framing) return
    const { camera, look } = TOUR_STOPS[0].view // the wide view of the whole room
    glideCamera(new Vector3(...camera), new Vector3(...look), 1.6)
  }, [framing])
  return null
}
