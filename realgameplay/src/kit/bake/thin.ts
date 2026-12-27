// Fewer triangles for the same picture: flat vinyl needs hardly any, a curled lip needs many. The
// normals come from the sculpt, not from the triangles, so a thinned model still shades smooth.

import * as THREE from 'three'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])

const ATTRS = ['position', 'normal', 'color', 'aMat'] as const

function gather(g: THREE.BufferGeometry, keep: ArrayLike<number>, index: Uint32Array): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  for (const name of ATTRS) {
    const s = g.getAttribute(name), k = s.itemSize
    const a = new Float32Array(keep.length * k)
    for (let i = 0; i < keep.length; i++) for (let c = 0; c < k; c++) a[i * k + c] = s.getComponent(keep[i]!, c)
    out.setAttribute(name, new THREE.BufferAttribute(a, k))
  }
  out.setIndex(new THREE.BufferAttribute(index, 1))
  return out
}

/** One vertex for each place that has one look: lathes and boxes come with seams. */
export function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const src = ATTRS.map((n) => g.getAttribute(n))
  const fine = [2e4, 50, 200, 200]
  const n = src[0]!.count
  const seen = new Map<string, number>()
  const map = new Uint32Array(n)
  const keep: number[] = []
  for (let i = 0; i < n; i++) {
    let key = ''
    for (const [k, a] of src.entries()) for (let c = 0; c < a.itemSize; c++) key += `${Math.round(a.getComponent(i, c) * fine[k]!)},`
    let at = seen.get(key)
    if (at === undefined) {
      seen.set(key, (at = keep.length))
      keep.push(i)
    }
    map[i] = at
  }
  const idx: number[] = []
  const m = g.index ? g.index.count : n
  const at = (i: number): number => map[g.index ? g.index.getX(i) : i]!
  for (let i = 0; i < m; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2)
    if (a !== b && b !== c && c !== a) idx.push(a, b, c)
  }
  return gather(g, keep, new Uint32Array(idx))
}

/** Down to about `target` triangles, but never further from the sculpt than `error` (in its own
 *  units), with the vertices in the order the triangles use them, which is what `pack` wants. */
export function thin(geo: THREE.BufferGeometry, target = Infinity, error = 0.02): THREE.BufferGeometry {
  const g = weld(geo)
  let index = g.index!.array as Uint32Array
  const n = g.getAttribute('position').count
  if (index.length / 3 > target) {
    const [P, N, C, M] = ATTRS.map((a) => g.getAttribute(a).array as Float32Array) as [Float32Array, Float32Array, Float32Array, Float32Array]
    const A = new Float32Array(n * 8)
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        A[i * 8 + c] = N[i * 3 + c]!
        A[i * 8 + 3 + c] = Math.sqrt(Math.max(0, C[i * 3 + c]!))
      }
      A[i * 8 + 6] = M[i * 4]!
      A[i * 8 + 7] = M[i * 4 + 1]!
    }
    index = MeshoptSimplifier.simplifyWithAttributes(index, P, 3, A, 8, [0.3, 0.3, 0.3, 0.2, 0.2, 0.2, 0.3, 0.3], null, Math.floor(target) * 3, error, ['ErrorAbsolute'])[0]
  }
  // Reorders the triangles for the vertex cache and the vertices by first use, in place.
  const order = index.slice()
  const [remap, count] = MeshoptEncoder.reorderMesh(order, true, true)
  const keep = new Uint32Array(count)
  for (let i = 0; i < remap.length; i++) if (remap[i]! < count) keep[remap[i]!] = i
  return gather(g, keep, order)
}
