import * as THREE from 'three'
import type { Display, Quat, Vec3 } from './types'

const tmpEuler = new THREE.Euler()
const tmpQuat = new THREE.Quaternion()
const tmpQuatB = new THREE.Quaternion()
const tmpVec = new THREE.Vector3()

/** Convert a stored quaternion to Euler degrees using Minecraft's YXZ order. */
export function quatToEulerDeg(q: Quat): Vec3 {
  tmpQuat.set(q[0], q[1], q[2], q[3]).normalize()
  tmpEuler.setFromQuaternion(tmpQuat, 'YXZ')
  return [
    THREE.MathUtils.radToDeg(tmpEuler.x),
    THREE.MathUtils.radToDeg(tmpEuler.y),
    THREE.MathUtils.radToDeg(tmpEuler.z),
  ]
}

/** Convert Euler degrees (YXZ order) to a normalized quaternion. */
export function eulerDegToQuat(v: Vec3): Quat {
  tmpEuler.set(
    THREE.MathUtils.degToRad(v[0]),
    THREE.MathUtils.degToRad(v[1]),
    THREE.MathUtils.degToRad(v[2]),
    'YXZ',
  )
  tmpQuat.setFromEuler(tmpEuler).normalize()
  return [tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w]
}

export function normalizeQuat(q: Quat): Quat {
  tmpQuat.set(q[0], q[1], q[2], q[3])
  if (tmpQuat.lengthSq() === 0) return [0, 0, 0, 1]
  tmpQuat.normalize()
  return [tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w]
}

/** Rotate a vector by a quaternion. */
export function rotateVec3(q: Quat, v: Vec3): Vec3 {
  tmpQuat.set(q[0], q[1], q[2], q[3]).normalize()
  tmpVec.set(v[0], v[1], v[2]).applyQuaternion(tmpQuat)
  return [tmpVec.x, tmpVec.y, tmpVec.z]
}

export function conjugateQuat(q: Quat): Quat {
  return [-q[0], -q[1], -q[2], q[3]]
}

/** next * previous⁻¹, the world-space delta between two rotations. */
export function quatDelta(next: Quat, previous: Quat): Quat {
  tmpQuat.set(next[0], next[1], next[2], next[3]).normalize()
  tmpQuatB.set(previous[0], previous[1], previous[2], previous[3]).normalize().invert()
  tmpQuat.multiply(tmpQuatB)
  return [tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w]
}

export function rotateAroundPivot(point: Vec3, pivot: Vec3, delta: Quat): Vec3 {
  const rotated = rotateVec3(delta, [
    point[0] - pivot[0],
    point[1] - pivot[1],
    point[2] - pivot[2],
  ])
  return [pivot[0] + rotated[0], pivot[1] + rotated[1], pivot[2] + rotated[2]]
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function scaleVec3(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}

export function multiplyVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
}

export function clampVec3(v: Vec3, min: number): Vec3 {
  return [Math.max(min, v[0]), Math.max(min, v[1]), Math.max(min, v[2])]
}

export function cleanNumber(n: number): number {
  return Object.is(n, -0) ? 0 : n
}

/** The world-space point rotation and scaling happen around. */
export function displayPivot(display: Display): Vec3 {
  return display.pivot ?? display.position
}
