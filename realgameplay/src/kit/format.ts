// How a baked model travels: a small binary of quantised planes, packed at build time and opened
// in the page. Positions keep 14 bits over the model's box, colours a square root in 8, and an
// index is stored as its distance from the newest vertex, so deflate finds the repeats.

import { BufferAttribute, BufferGeometry } from 'three'

export type Model = Record<string, BufferGeometry>
/** Number grids that travel with a model (a head's height map). */
export type Grids = Record<string, Float32Array>
export interface Bundle {
  nodes: Model
  grids: Grids
}

interface NodeHead { name: string; nv: number; ni: number; lo: number[]; size: number }
interface GridHead { name: string; n: number; lo: number; size: number }

const BITS = 16383
const zig = (d: number): number => ((d << 1) ^ (d >> 31)) & 0xffff
const zag = (z: number): number => (z >>> 1) ^ -(z & 1)
/** Rounded so the same model always writes the same header. */
const tidy = (x: number): number => Math.round(x * 1e6) / 1e6

export function pack(nodes: Model, grids: Grids = {}): Uint8Array {
  const planes: Uint8Array[] = []
  const wide = (n: number, at: (i: number) => number, stride: number) => {
    const lo = new Uint8Array(n), hi = new Uint8Array(n)
    for (let s = 0, o = 0; s < stride; s++) for (let i = s, prev = 0; i < n; i += stride, o++) {
      const v = at(i), z = zig(v - prev)
      prev = v
      lo[o] = z & 255
      hi[o] = z >> 8
    }
    planes.push(lo, hi)
  }
  const thin = (n: number, at: (i: number) => number, stride: number) => {
    const out = new Uint8Array(n)
    for (let s = 0, o = 0; s < stride; s++) for (let i = s, prev = 0; i < n; i += stride, o++) {
      const v = at(i) & 255
      out[o] = (v - prev) & 255
      prev = v
    }
    planes.push(out)
  }
  const heads: NodeHead[] = Object.entries(nodes).map(([name, g]) => {
    const [P, N, C, M] = ['position', 'normal', 'color', 'aMat'].map((a) => g.getAttribute(a).array) as [Float32Array, Float32Array, Float32Array, Float32Array]
    const I = g.index!.array
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < P.length; i++) {
      if (!Number.isFinite(P[i]!)) throw new Error(`${name}: a vertex is not a number`)
      lo[i % 3] = Math.min(lo[i % 3]!, P[i]!)
      hi[i % 3] = Math.max(hi[i % 3]!, P[i]!)
    }
    if (![N, C, M].every((a) => a.every(Number.isFinite))) throw new Error(`${name}: a normal, a colour or a material is not a number`)
    const low = lo.map((x) => tidy(x - 1e-6))
    const size = tidy(Math.max(hi[0]! - low[0]!, hi[1]! - low[1]!, hi[2]! - low[2]!) + 2e-6)
    wide(P.length, (i) => Math.round(((P[i]! - low[i % 3]!) / size) * BITS), 3)
    thin(N.length, (i) => Math.round(Math.max(-1, Math.min(1, N[i]!)) * 127), 3)
    thin(C.length, (i) => Math.round(Math.sqrt(Math.max(0, Math.min(1, C[i]!))) * 255), 3)
    thin(M.length, (i) => Math.round(Math.max(0, Math.min(1, M[i]!)) * 255), 4)
    const three = [0, 8, 16].map(() => new Uint8Array(I.length))
    for (let i = 0, next = 0; i < I.length; i++) {
      const d = next - I[i]!
      if (d < 0) throw new Error(`${name}: vertices must come in the order the triangles use them`)
      if (d === 0) next++
      three.forEach((p, k) => (p[i] = (d >> (k * 8)) & 255))
    }
    planes.push(...three)
    return { name, nv: P.length / 3, ni: I.length, lo: low, size }
  })
  const flat: GridHead[] = Object.entries(grids).map(([name, a]) => {
    const lo = tidy(a.reduce((m, x) => Math.min(m, x), 1e9))
    const size = tidy(a.reduce((m, x) => Math.max(m, x), -1e9) - lo) || 1
    wide(a.length, (i) => Math.max(0, Math.round(((a[i]! - lo) / size) * BITS)), 1)
    return { name, n: a.length, lo, size }
  })
  const head = new TextEncoder().encode(JSON.stringify({ nodes: heads, grids: flat }))
  const out = new Uint8Array(4 + head.length + planes.reduce((n, p) => n + p.length, 0))
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  let o = 4 + head.length
  for (const p of planes) {
    out.set(p, o)
    o += p.length
  }
  return out
}

export function unpack(data: Uint8Array): Bundle {
  const n = new DataView(data.buffer, data.byteOffset).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + n))) as { nodes: NodeHead[]; grids: GridHead[] }
  let o = 4 + n
  const wide = (count: number, stride: number, put: (i: number, v: number) => void) => {
    for (let s = 0, k = o; s < stride; s++) for (let i = s, v = 0; i < count; i += stride, k++) put(i, (v += zag(data[k]! | (data[k + count]! << 8))))
    o += count * 2
  }
  const thin = (count: number, stride: number, put: (i: number, v: number) => void) => {
    for (let s = 0, k = o; s < stride; s++) for (let i = s, v = 0; i < count; i += stride, k++) put(i, (v = (v + data[k]!) & 255))
    o += count
  }
  const nodes: Model = {}
  for (const h of head.nodes) {
    const P = new Float32Array(h.nv * 3), N = new Int8Array(h.nv * 3), C = new Uint16Array(h.nv * 3), M = new Uint8Array(h.nv * 4)
    const I = h.nv > 65535 ? new Uint32Array(h.ni) : new Uint16Array(h.ni)
    wide(P.length, 3, (i, v) => (P[i] = h.lo[i % 3]! + (v / BITS) * h.size))
    thin(N.length, 3, (i, v) => (N[i] = v))
    thin(C.length, 3, (i, v) => (C[i] = Math.round((v / 255) ** 2 * 65535)))
    thin(M.length, 4, (i, v) => (M[i] = v))
    for (let i = 0, next = 0; i < h.ni; i++) {
      const d = data[o + i]! | (data[o + h.ni + i]! << 8) | (data[o + h.ni * 2 + i]! << 16)
      I[i] = next - d
      if (d === 0) next++
    }
    o += h.ni * 3
    const g = new BufferGeometry()
    g.name = h.name
    g.setAttribute('position', new BufferAttribute(P, 3))
    g.setAttribute('normal', new BufferAttribute(N, 3, true))
    g.setAttribute('color', new BufferAttribute(C, 3, true))
    g.setAttribute('aMat', new BufferAttribute(M, 4, true))
    g.setIndex(new BufferAttribute(I, 1))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    nodes[h.name] = g
  }
  const grids: Grids = {}
  for (const h of head.grids) {
    const a = new Float32Array(h.n)
    wide(h.n, 1, (i, v) => (a[i] = h.lo + (v / BITS) * h.size))
    grids[h.name] = a
  }
  return { nodes, grids }
}
