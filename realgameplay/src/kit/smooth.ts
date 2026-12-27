import * as THREE from 'three'

/** `computeVertexNormals` for an indexed shape that moves every frame: the same answer straight from the
 *  arrays. Three.js reads each corner through an accessor, and faces and limbs were a third of a frame. */
export function smooth(g: THREE.BufferGeometry): void {
  const P = g.getAttribute('position').array, I = g.index!.array
  let normal = g.getAttribute('normal') as THREE.BufferAttribute | undefined
  if (!normal) g.setAttribute('normal', (normal = new THREE.BufferAttribute(new Float32Array(P.length), 3)))
  const N = normal.array as Float32Array
  N.fill(0)
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t]! * 3, b = I[t + 1]! * 3, c = I[t + 2]! * 3
    const bx = P[b]!, by = P[b + 1]!, bz = P[b + 2]!
    const ux = P[c]! - bx, uy = P[c + 1]! - by, uz = P[c + 2]! - bz, vx = P[a]! - bx, vy = P[a + 1]! - by, vz = P[a + 2]! - bz
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    N[a]! += x
    N[a + 1]! += y
    N[a + 2]! += z
    N[b]! += x
    N[b + 1]! += y
    N[b + 2]! += z
    N[c]! += x
    N[c + 1]! += y
    N[c + 2]! += z
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.sqrt(N[i]! * N[i]! + N[i + 1]! * N[i + 1]! + N[i + 2]! * N[i + 2]!) || 1
    N[i]! /= l
    N[i + 1]! /= l
    N[i + 2]! /= l
  }
  normal.needsUpdate = true
}
