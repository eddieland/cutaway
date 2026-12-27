// Signed distance fields and a surface-nets mesher. Everything round in the kit is sculpted as
// smooth-blended fields and polygonised here, at build time, with colour, material and ambient
// occlusion baked into the vertices. Runs in Node only: nothing in bake/ reaches the page.

import * as THREE from 'three'

import { shade, VINYL, type Mat, type V3 } from '../surface.ts'

export * from '../surface.ts'

export type Sdf = (x: number, y: number, z: number) => number

const { abs, sqrt, max, min, hypot } = Math

export const ball = (c: V3, r: number): Sdf => (x, y, z) => hypot(x - c[0], y - c[1], z - c[2]) - r

/** Ellipsoid at `c` with radii `r`, optionally turned by Euler angles. */
export function egg(c: V3, r: V3, rot?: V3): Sdf {
  const [a, b, d] = r
  const m = min(a, b, d)
  const f: Sdf = (x, y, z) => {
    const px = x / a, py = y / b, pz = z / d
    const k0 = sqrt(px * px + py * py + pz * pz)
    if (k0 < 0.01) return -m
    const qx = px / a, qy = py / b, qz = pz / d
    return (k0 * (k0 - 1)) / sqrt(qx * qx + qy * qy + qz * qz)
  }
  return place(f, c, rot)
}

export function place(f: Sdf, c: V3, rot?: V3, scale = 1): Sdf {
  const [cx, cy, cz] = c
  if (!rot) return (x, y, z) => f((x - cx) / scale, (y - cy) / scale, (z - cz) / scale) * scale
  const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).transpose().elements
  const [a0, a1, a2, , b0, b1, b2, , c0, c1, c2] = e as unknown as number[] as [number, number, number, number, number, number, number, number, number, number, number]
  return (x, y, z) => {
    const px = (x - cx) / scale, py = (y - cy) / scale, pz = (z - cz) / scale
    return f(a0 * px + b0 * py + c0 * pz, a1 * px + b1 * py + c1 * pz, a2 * px + b2 * py + c2 * pz) * scale
  }
}

/** Capsule from a to b whose radius runs from ra to rb. */
export function limb(a: V3, b: V3, ra: number, rb = ra): Sdf {
  const [ax, ay, az] = a
  const bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az
  const l2 = bx * bx + by * by + bz * bz || 1e-9
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az
    const h = max(0, min(1, (px * bx + py * by + pz * bz) / l2))
    return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h)
  }
}

/** A lock of hair, a horn, a tail: a chain along a bezier with a radius profile. */
export function lock(pts: V3[], r: (u: number) => number, n = 9, flat = 1): Sdf {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const s: number[] = []
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n)
    s.push(p.x, p.y, p.z, r(i / n))
  }
  // Far away, the bounding ball will do.
  const bb = new THREE.Box3().setFromPoints(curve.getPoints(n)).getBoundingSphere(new THREE.Sphere())
  const B = bb.center, R = bb.radius + max(...s.filter((_, i) => i % 4 === 3))
  return (x, y, z) => {
    const far = hypot(x - B.x, y - B.y, z - B.z) - R
    if (far > 0.2 && flat === 1) return far
    let d = 1e9
    for (let i = 0; i < n; i++) {
      const o = i * 4
      const ax = s[o]!, ay = s[o + 1]!, az = s[o + 2]!, ra = s[o + 3]!
      const bx = s[o + 4]! - ax, by = s[o + 5]! - ay, bz = s[o + 6]! - az
      const px = x - ax, py = y - ay, pz = z - az
      const h = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9)))
      const e = hypot(px - bx * h, py - by * h, (pz - bz * h) * flat) - (ra + (s[o + 7]! - ra) * h)
      // Neighbouring links melt together, so a lock has no joints to catch the light.
      d = d > 1e8 ? e : smin(d, e, 0.045)
    }
    return d
  }
}

export function box(c: V3, h: V3, r: number, rot?: V3): Sdf {
  const [hx, hy, hz] = [h[0] - r, h[1] - r, h[2] - r]
  return place((x, y, z) => {
    const qx = abs(x) - hx, qy = abs(y) - hy, qz = abs(z) - hz
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r
  }, c, rot)
}

/** A ring around the y axis (turn it with `rot`), squashed by `sx`, `sz`. */
export function ring(c: V3, R: number, r: number, rot?: V3, sx = 1, sz = 1): Sdf {
  return place((x, y, z) => hypot(hypot(x / sx, z / sz) - R, y) - r, c, rot)
}

/** The smaller of two distances, melted together within `k`. */
export const smin = (a: number, b: number, k: number): number => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}

export function blend(k: number, ...f: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = f[0]!(x, y, z)
    for (let i = 1; i < f.length; i++) d = smin(d, f[i]!(x, y, z), k)
    return d
  }
}
export function union(...f: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = 1e9
    for (const g of f) d = min(d, g(x, y, z))
    return d
  }
}
export const carve = (k: number, a: Sdf, ...b: Sdf[]): Sdf => (x, y, z) => {
  let d = -a(x, y, z)
  for (const g of b) d = smin(d, g(x, y, z), k)
  return -d
}
export const both = (k: number, a: Sdf, b: Sdf): Sdf => (x, y, z) => -smin(-a(x, y, z), -b(x, y, z), k)
export const grow = (a: Sdf, r: number): Sdf => (x, y, z) => a(x, y, z) - r
export const shell = (a: Sdf, r: number): Sdf => (x, y, z) => abs(a(x, y, z)) - r
/** The same field on both sides of x = 0. */
export const mirror = (a: Sdf): Sdf => (x, y, z) => a(abs(x), y, z)

export type Paint = number | string | ((p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void)

const tmpC = new THREE.Color()
export function paintAt(paint: Paint, p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color): THREE.Color {
  if (typeof paint === 'function') paint(p, n, out)
  else out.set(paint)
  return out
}

/** Vertical gradient, with optional extra. */
export function fade(bottom: string, top: string, y0: number, y1: number, axis: 'x' | 'y' | 'z' = 'y'): Paint {
  const a = new THREE.Color(bottom), b = new THREE.Color(top)
  return (p, _n, out) => {
    const t = Math.max(0, Math.min(1, (p[axis] - y0) / (y1 - y0)))
    out.copy(a).lerp(b, t * t * (3 - 2 * t))
  }
}

export interface MeshOptions {
  cell: number
  paint: Paint
  mat?: Mat
  /** How far the baked occlusion looks, and how strong. */
  ao?: number
  aoField?: Sdf
  aoPower?: number
}

/** Polygonise a field inside a box. Throws if the surface touches the box: it would come out open. */
export function sculpt(f: Sdf, lo: V3, hi: V3, o: MeshOptions): THREE.BufferGeometry {
  const c = o.cell
  const nx = Math.ceil((hi[0] - lo[0]) / c) + 1, ny = Math.ceil((hi[1] - lo[1]) / c) + 1, nz = Math.ceil((hi[2] - lo[2]) / c) + 1
  const val = new Float32Array(nx * ny * nz)
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k)
  const B = 5
  const rad = (B * c * Math.sqrt(3)) / 2
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const h = ((B - 1) / 2) * c
    const d = f(lo[0] + i0 * c + h, lo[1] + j0 * c + h, lo[2] + k0 * c + h)
    const skip = abs(d) > rad * 1.9
    for (let k = k0; k < min(k0 + B, nz); k++) for (let j = j0; j < min(j0 + B, ny); j++) for (let i = i0; i < min(i0 + B, nx); i++)
      val[at(i, j, k)] = skip ? d : f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c)
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if ((i === 0 || j === 0 || k === 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) && val[at(i, j, k)]! < 0)
      throw new Error(`the sculpt runs out of its box at ${[lo[0] + i * c, lo[1] + j * c, lo[2] + k * c].map((q) => q.toFixed(2)).join(', ')}`)
  const id = new Int32Array(nx * ny * nz).fill(-1)
  const pos: number[] = []
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const
  const v = new Float64Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0
    for (let q = 0; q < 8; q++) {
      v[q] = val[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]!
      if (v[q]! < 0) mask |= 1 << q
    }
    if (mask === 0 || mask === 255) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of E) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue
      const t = v[a]! / (v[a]! - v[b]!)
      sx += (a & 1) + ((b & 1) - (a & 1)) * t
      sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
      sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t
      n++
    }
    id[at(i, j, k)] = pos.length / 3
    pos.push(lo[0] + (i + sx / n) * c, lo[1] + (j + sy / n) * c, lo[2] + (k + sz / n) * c)
  }
  const index: number[] = []
  const quad = (a: number, b: number, d: number, e: number, flip: boolean): void => {
    if (a < 0 || b < 0 || d < 0 || e < 0) return
    if (flip) index.push(a, d, b, a, e, d)
    else index.push(a, b, d, a, d, e)
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[at(i, j, k)]! < 0
    if (s !== val[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, id[at(i, j - 1, k)]!, !s)
    if (s !== val[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, id[at(i, j, k - 1)]!, !s)
    if (s !== val[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, id[at(i - 1, j, k)]!, !s)
  }
  const N = pos.length / 3
  const P = new Float32Array(pos), Nn = new Float32Array(N * 3), C = new Float32Array(N * 3), M = new Float32Array(N * 4)
  const mat = o.mat ?? VINYL
  const aoF = o.aoField ?? f
  const aoR = o.ao ?? 0.16
  const aoP = o.aoPower ?? 1
  const p = new THREE.Vector3(), g = new THREE.Vector3()
  const e = c * 0.12
  const grad = (): void => {
    const a = f(p.x + e, p.y - e, p.z - e), b = f(p.x - e, p.y - e, p.z + e), d = f(p.x - e, p.y + e, p.z - e), h = f(p.x + e, p.y + e, p.z + e)
    g.set(a - b - d + h, -a - b + d + h, -a + b - d + h).divideScalar(4 * e)
  }
  for (let i = 0; i < N; i++) {
    p.set(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!)
    for (let s = 0; s < 3; s++) {
      grad()
      const m = Math.max(g.lengthSq(), 0.05)
      const d = Math.max(-c, Math.min(c, f(p.x, p.y, p.z) / m))
      p.addScaledVector(g, -d * 0.9)
    }
    grad()
    g.normalize()
    let occ = 0
    for (let s = 1; s <= 4; s++) {
      const h = (aoR * s) / 4
      occ += Math.max(0, h - aoF(p.x + g.x * h, p.y + g.y * h, p.z + g.z * h)) / h / 4
    }
    shade(paintAt(o.paint, p, g, tmpC), 1 - min(1, occ * aoP))
    p.toArray(P, i * 3)
    g.toArray(Nn, i * 3)
    tmpC.toArray(C, i * 3)
    M.set(mat, i * 4)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3))
  geo.setAttribute('aMat', new THREE.BufferAttribute(M, 4))
  geo.setIndex(index)
  return geo
}
