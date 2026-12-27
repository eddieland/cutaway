// Any three.js geometry in the kit's vertex format (colour and material baked in), and the shapes
// that are quicker turned or swept than sculpted.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import { VINYL, type Mat } from '../surface.ts'
import { paintAt, type Paint } from './sdf.ts'

const c = new THREE.Color(), p = new THREE.Vector3(), n = new THREE.Vector3()

export function skin(g: THREE.BufferGeometry, paint: Paint, mat: Mat = VINYL): THREE.BufferGeometry {
  const P = g.getAttribute('position'), N = g.getAttribute('normal')
  const C = new Float32Array(P.count * 3), M = new Float32Array(P.count * 4)
  for (let i = 0; i < P.count; i++) {
    paintAt(paint, p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i), c).toArray(C, i * 3)
    M.set(mat, i * 4)
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3))
  g.setAttribute('aMat', new THREE.BufferAttribute(M, 4))
  g.deleteAttribute('uv')
  return g
}

export function merge(...list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let nv = 0, ni = 0
  for (const g of list) {
    nv += g.getAttribute('position').count
    ni += g.index ? g.index.count : g.getAttribute('position').count
  }
  const out = new THREE.BufferGeometry()
  const idx = new Uint32Array(ni)
  const bufs = { position: 3, normal: 3, color: 3, aMat: 4 }
  for (const [name, size] of Object.entries(bufs)) {
    const a = new Float32Array(nv * size)
    let o = 0
    for (const g of list) {
      const s = g.getAttribute(name)
      a.set(s.array as Float32Array, o)
      o += s.array.length
    }
    out.setAttribute(name, new THREE.BufferAttribute(a, size))
  }
  let vo = 0, io = 0
  for (const g of list) {
    const count = g.getAttribute('position').count
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo
    else for (let i = 0; i < count; i++) idx[io++] = i + vo
    vo += count
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

export type Place = { p?: readonly [number, number, number]; r?: readonly [number, number, number]; s?: number | readonly [number, number, number] }
export function put(g: THREE.BufferGeometry, o: Place): THREE.BufferGeometry {
  const s = o.s ?? 1
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...(o.p ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]))),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  )
  const c2 = g.clone().applyMatrix4(m)
  if (m.determinant() < 0 && c2.index) {
    const a = c2.index.array
    for (let i = 0; i < a.length; i += 3) { const t = a[i]!; a[i] = a[i + 1]!; a[i + 1] = t }
  }
  return c2
}

export const rbox = (w: number, h: number, d: number, r: number, paint: Paint, mat?: Mat, seg = 3): THREE.BufferGeometry =>
  skin(new RoundedBoxGeometry(w, h, d, seg, r), paint, mat)

/** A lathe through (radius, y) points, smoothed. */
export function turn(pts: readonly (readonly [number, number])[], paint: Paint, mat?: Mat, seg = 28, smooth = 3): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'catmullrom', 0.35)
  const out = smooth > 1 ? curve.getPoints((pts.length - 1) * smooth).map((q) => new THREE.Vector2(Math.max(0, q.x), q.y)) : pts.map(([r, y]) => new THREE.Vector2(r, y))
  return skin(new THREE.LatheGeometry(out, seg), paint, mat)
}

/** A swept tube with a radius profile and round ends. */
export function sweep(pts: readonly (readonly [number, number, number])[], r: (u: number) => number, paint: Paint, mat?: Mat, seg = 16, ringN = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)))
  const g = new THREE.TubeGeometry(curve, seg, 1, ringN)
  const P = g.getAttribute('position')
  const q = new THREE.Vector3()
  for (let i = 0; i <= seg; i++) {
    const u = i / seg
    curve.getPointAt(u, q)
    const rad = r(u)
    for (let j = 0; j <= ringN; j++) {
      const k = i * (ringN + 1) + j
      p.fromBufferAttribute(P, k).sub(q).multiplyScalar(rad).add(q)
      P.setXYZ(k, p.x, p.y, p.z)
    }
  }
  g.computeVertexNormals()
  return skin(g, paint, mat)
}
/** Stripes around a sweep of `ringN` sides, `per` rings each. Every stripe has edges of its own, so
 *  thinning cannot smear one into the next. */
export function bands(g: THREE.BufferGeometry, ringN: number, per: number, a: string, b: string): THREE.BufferGeometry {
  const I = g.index!, out = g.toNonIndexed(), C = out.getAttribute('color'), two = [new THREE.Color(a), new THREE.Color(b)]
  for (let i = 0; i < I.count; i += 3) {
    const row = Math.floor(Math.min(I.getX(i), I.getX(i + 1), I.getX(i + 2)) / (ringN + 1)), c = two[Math.floor(row / per) % 2]!
    for (let k = i; k < i + 3; k++) C.setXYZ(k, c.r, c.g, c.b)
  }
  out.setIndex(Array.from({ length: I.count }, (_, i) => i))
  return out
}
/** Radius profile with rounded ends. */
export const round = (r: number, end = 0.12) => (u: number): number => {
  const e = Math.min(u, 1 - u) / end
  return e >= 1 ? r : r * Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)))
}
export const taper = (a: number, b: number, end = 0.1) => (u: number): number => (a + (b - a) * u) * round(1, end)(u)

export const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3
