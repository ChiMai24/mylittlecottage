// The height of whatever the avatar stands on at (x, z): the room floor, the
// step outside the fake door, the stone ledge round the cottage, its stone
// base, or the faceted meadow (surfaceY, the ground actually drawn).

import { BASE, inFootprint } from '../meadow/field'
import { surfaceY } from '../meadow/terrainGrid'

/** Inside the walls (x ±1.35, z ±2.25). */
export const ROOM = { x: 1.35, z: 2.25 }
/** The cottage's outer wall faces. */
export const COTTAGE = { x: 1.47, zBack: -2.37, zFront: 2.37 }
/** The stone step outside the fake door (Wall_Left_Step). */
const DOOR_STEP = { x0: -1.81, x1: -1.47, z0: 0.51, z1: 1.59, y: 0.01 }
/** Top of the room's own plinth (Floor_Plinth), just round the walls. */
const PLINTH = { x: 1.59, zBack: -2.49, zFront: 2.4, y: -0.13 }

export const insideRoom = (x: number, z: number) => Math.abs(x) <= ROOM.x && Math.abs(z) <= ROOM.z

export function avatarGroundY(x: number, z: number) {
  if (insideRoom(x, z)) return 0
  if (x >= DOOR_STEP.x0 && x <= DOOR_STEP.x1 && z >= DOOR_STEP.z0 && z <= DOOR_STEP.z1) return DOOR_STEP.y
  if (Math.abs(x) <= PLINTH.x && z >= PLINTH.zBack && z <= PLINTH.zFront) return PLINTH.y
  if (inFootprint(x, z)) return BASE.top
  return surfaceY(x, z)
}
