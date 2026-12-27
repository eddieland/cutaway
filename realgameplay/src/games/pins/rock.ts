// The oven, cut open: a level's cave as one thick front of masonry with a rounded lip around every room,
// walls that go back into the dark, and a brick wall at the end of them. It is made from the same grid of
// distances the rules bump into (field.ts), so what you see is what things land on.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { toyMaterial } from '../../kit/material.ts'
import { LACQUER, type Mat, MATTE, shade, SOFT, step, VINYL } from '../../kit/surface.ts'
import { clamp } from '../juice.ts'
import { CELL, contour, type Field, HALF, NX, NY, probe, type Spot, TALL } from './field.ts'
import type { PinDef } from './sim.ts'

/** Where the front of the rock is, where the rooms end, and where the pins lie, in metres towards us. */
export const FRONT = 0.55, BACK = -1.35, PINS = 0.1
/** How round the lip is, and how wide its trim. */
const LIP = 0.16, TRIM = 0.3
/** A pin lies in a slot of its own, and its ring in a hole a thumb fits in. */
const SLOT = 0.19, HOLE = 0.47

/** The kit's vinyl in the light of the lava: `glow` is what liquid.ts paints (red: how much lava is near). */
export function lit(glow: THREE.IUniform, key: string, frag = '', params: THREE.MeshPhysicalMaterialParameters = {}, uniforms: Record<string, THREE.IUniform> = {}, head = '', vert = ''): THREE.MeshPhysicalMaterial {
  return toyMaterial(params, {
    key: `lit-${key}`, uniforms: { uGlow: glow, ...uniforms },
    vertHead: 'varying vec3 vAt; ' + (vert && 'attribute float aDeep; varying float vDeep;'),
    vert: `{ vec4 at = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      at = instanceMatrix * at;
      #endif
      vAt = (modelMatrix * at).xyz; ${vert} }`,
    fragHead: 'varying vec3 vAt; uniform sampler2D uGlow; ' + head,
    fragColor: `${frag}
      { float hot = texture2D(uGlow, vec2(vAt.x / ${(HALF * 2).toFixed(2)} + 0.5, vAt.y / ${TALL.toFixed(2)})).r;
        totalEmissiveRadiance += (diffuseColor.rgb * 1.5 + 0.05) * vec3(1.0, 0.33, 0.08) * hot * 1.25; }`,
  })
}

const SAND = ['#ff9d5c', '#ffd9a0'], MORTAR = '#4a2f8f', STONES = ['#8f6fe0', '#7d5bd0', '#a07fee', '#7250c2', '#9672d6']
const DEEP = '#33208a', DARK = '#160b45'

/** At most this many pins to a level. */
const MOST = 5
/** The slots the pins lie in, cut pixel by pixel: the grid is too coarse for a clean edge. */
const MORTAR_AT = new THREE.Color(MORTAR)
const GROOVES = `{ // The trim ends on a clean line too.
  float w = fwidth(vDeep) + 0.004;
  if (vDeep < 5.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${MORTAR_AT.toArray().map((v) => v.toFixed(4)).join()}), smoothstep(${(TRIM + 0.015).toFixed(3)} - w, ${(TRIM + 0.015).toFixed(3)} + w, vDeep)); }
{ float d = 9.0, up = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    vec2 a = uPins[i].xy, e = uPins[i].zw - a, p = vAt.xy - a, o = p - e * clamp(dot(p, e) / dot(e, e), 0.0, 1.0);
    float s = min(length(o) - ${SLOT.toFixed(2)}, length(p) - ${HOLE.toFixed(2)});
    if (s < d) { d = s; up = (length(p) - ${HOLE.toFixed(2)} < length(o) - ${SLOT.toFixed(2)} ? p.y / ${HOLE.toFixed(2)} : o.y / ${SLOT.toFixed(2)}); }
  }
  if (vAt.z > -0.2) {
    float w = fwidth(d) + 0.004, inside = 1.0 - smoothstep(-w, w, d);
    // A rim that catches the light, then a hole in the shade, lighter at the bottom.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.2, 0.78), (1.0 - smoothstep(0.05 - w, 0.05 + w, d)) * 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.04, 0.26), vec3(0.02, 0.008, 0.09), smoothstep(-0.7, 0.6, up)), inside);
  } }`

class Build {
  private readonly p: number[] = []
  private readonly n: number[] = []
  private readonly c: number[] = []
  private readonly m: number[] = []
  private readonly s: number[] = []
  readonly index: number[] = []
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: THREE.Color, mat: Mat, deep = 9): number {
    this.p.push(x, y, z)
    this.n.push(nx, ny, nz)
    this.c.push(color.r, color.g, color.b)
    this.m.push(...mat)
    this.s.push(deep)
    return this.p.length / 3 - 1
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4))
    g.setAttribute('aDeep', new THREE.Float32BufferAttribute(this.s, 1))
    g.setIndex(this.index)
    return g
  }
}
const color = new THREE.Color(), other = new THREE.Color(), spot: Spot = { d: 0, nx: 0, ny: 1 }

/** How far a place on the front is from the nearest slot, below zero in one. */
function slots(pins: readonly PinDef[]): (x: number, y: number) => number {
  return (x, y) => {
    let d = 9
    for (const { ring: [ax, ay], tip: [bx, by] } of pins) {
      const ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)))
      d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t) - SLOT, Math.hypot(x - ax, y - ay) - HOLE)
    }
    return d
  }
}

function front(f: Field, slot: (x: number, y: number) => number): THREE.BufferGeometry {
  const b = new Build(), id = new Int32Array(NX * NY).fill(-1)
  const at = (i: number, j: number): number => {
    const k = j * NX + i
    if (id[k]! >= 0) return id[k]!
    let x = i * CELL - HALF, y = j * CELL
    const s = Math.max(0, -f.d[k]!)
    probe(f, x, y, spot)
    if (f.d[k]! > 0) {
      // The last row of the grid is pulled to the edge itself.
      x -= spot.nx * spot.d
      y -= spot.ny * spot.d
    }
    let z = s < LIP ? FRONT - LIP + Math.sqrt(LIP * LIP - (LIP - s) ** 2) : FRONT
    z -= 0.13 * step(TRIM, TRIM + 0.13, s)
    // How it leans, towards the room (the lip) or away from it (the edge of the trim): the grid is too coarse to tell.
    const u = clamp((s - TRIM) / 0.13, 0, 1), lean = s < LIP ? (LIP - s) / LIP : -4 * u * (1 - u)
    const g = slot(x, y), open = 1 - step(-0.05, 0.05, g)
    z += (PINS - 0.16 - z) * open
    color.set(SAND[0]!).lerp(other.set(SAND[1]!), step(0, 0.2, s))
    const nz = s < LIP ? Math.sqrt(Math.max(0.02, 1 - lean * lean)) : 1, l = Math.hypot(lean, nz)
    return (id[k] = b.add(x, y, z, (spot.nx * lean) / l, (spot.ny * lean) / l, nz / l, color, open > 0.5 ? MATTE : s < TRIM ? LACQUER : SOFT, s))
  }
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const k = j * NX + i
    if (f.d[k]! > 0 && f.d[k + 1]! > 0 && f.d[k + NX]! > 0 && f.d[k + NX + 1]! > 0) continue
    const p = at(i, j), q = at(i + 1, j), r = at(i + 1, j + 1), s = at(i, j + 1)
    // Fold along the lip, not across it, or a slope gets teeth.
    if (Math.abs(f.d[k]! - f.d[k + NX + 1]!) < Math.abs(f.d[k + 1]! - f.d[k + NX]!)) b.index.push(p, q, r, p, r, s)
    else b.index.push(p, q, s, q, r, s)
  }
  return b.done()
}

/** The walls of the rooms, from the lip into the dark. */
function sides(f: Field): THREE.BufferGeometry {
  const b = new Build(), rows = [FRONT - LIP + 0.01, 0.1, -0.55, BACK]
  contour(f.d, 0, (ax, ay, cx, cy) => {
    const ends = [[ax, ay], [cx, cy]].map(([i, j]) => {
      const x = i! * CELL - HALF, y = j! * CELL
      probe(f, x, y, spot)
      const { nx, ny } = spot
      return rows.map((z, r) => {
        // Floors catch the light, ceilings do not.
        color.set(SAND[0]!).lerp(other.set('#7a56d6'), Math.min(1, r * 0.75)).lerp(other.set(DEEP), r > 1 ? (r - 1) * 0.45 : 0)
        shade(color, (0.72 + 0.28 * ny) * (1 - 0.16 * r))
        return b.add(x, y, z, nx, ny, 0.05, color, r ? VINYL : LACQUER)
      })
    }) as [number[], number[]]
    // Whichever way the line runs, the wall faces the room.
    probe(f, (ax + cx) / 2 * CELL - HALF, (ay + cy) / 2 * CELL, spot)
    const turn = (cx - ax) * spot.ny - (cy - ay) * spot.nx > 0
    for (let r = 0; r < rows.length - 1; r++) {
      const [p, q, s, t] = [ends[0][r]!, ends[1][r]!, ends[1][r + 1]!, ends[0][r + 1]!]
      if (turn) b.index.push(p, q, s, p, s, t)
      else b.index.push(p, s, q, p, t, s)
    }
  })
  return b.done()
}

/** What closes the rooms at the back, darker towards their edges. */
function back(f: Field): THREE.BufferGeometry {
  const b = new Build(), id = new Map<number, number>(), S = 2
  const at = (i: number, j: number): number => {
    const k = j * NX + i
    let v = id.get(k)
    if (v !== undefined) return v
    const d = f.d[k]!, y = j * CELL
    color.set(DARK).lerp(other.set('#5a3cc0'), step(-0.1, 0.7, d) * (0.55 + 0.35 * step(0, TALL, y)))
    id.set(k, (v = b.add(i * CELL - HALF, y, BACK, 0, 0, 1, color, MATTE)))
    return v
  }
  for (let j = 0; j + S < NY; j += S) for (let i = 0; i + S < NX; i += S) {
    if (Math.max(f.d[j * NX + i]!, f.d[j * NX + i + S]!, f.d[(j + S) * NX + i]!, f.d[(j + S) * NX + i + S]!) < -0.12) continue
    b.index.push(at(i, j), at(i + S, j), at(i + S, j + S), at(i, j), at(i + S, j + S), at(i, j + S))
  }
  return b.done()
}
const BRICKS = `{ vec2 b = vAt.xy / vec2(0.78, 0.4); float row = floor(b.y); b.x += 0.5 * mod(row, 2.0) + 0.13 * sin(row * 5.1);
  vec2 e = abs(fract(b) - 0.5) * vec2(0.78, 0.4); float gap = min(0.39 - e.x, 0.2 - e.y);
  float one = fract(sin(dot(floor(b), vec2(12.99, 78.23))) * 43758.5);
  diffuseColor.rgb *= (0.8 + 0.4 * one) * mix(0.42, 1.0, smoothstep(0.012, 0.045, gap)) * (1.0 + 0.5 * smoothstep(0.1, 0.03, 0.2 - e.y) * smoothstep(0.03, 0.05, gap) * step(0.5, fract(b.y))); }`

/** Stones of four sizes, wherever one fits between the rooms and the slots. */
function masonry(f: Field, slot: (x: number, y: number) => number): THREE.BufferGeometry {
  const b = new Build(), G = 0.12, nx = Math.floor((HALF * 2) / G), ny = Math.floor(TALL / G)
  const used = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * G - HALF, y = (j + 0.5) * G
    if (probe(f, x, y, spot).d > -TRIM - 0.13 || slot(x, y) < 0.09) used[j * nx + i] = 1
  }
  const sizes = [[9, 5], [6, 5], [5, 3], [3, 3], [2, 2]] as const
  let n = 0
  for (const [w, h] of sizes) {
    const shape = mergeVertices(new RoundedBoxGeometry(w * G - 0.035, h * G - 0.035, 0.34, 2, 0.1).deleteAttribute('uv')), P = shape.getAttribute('position'), N = shape.getAttribute('normal'), I = shape.index!
    for (let j = 0; j + h <= ny; j++) for (let i = 0; i + w <= nx; i++) {
      let free = true
      for (let q = 0; free && q < h; q++) for (let p = 0; p < w; p++) if (used[(j + q) * nx + i + p]) { free = false; break }
      if (!free) continue
      for (let q = 0; q < h; q++) for (let p = 0; p < w; p++) used[(j + q) * nx + i + p] = 1
      const x = (i + w / 2) * G - HALF, y = (j + h / 2) * G, z = FRONT - 0.17 + 0.05 * ((n * 7) % 5) / 4
      other.set(STONES[(n * 13 + j) % STONES.length]!)
      n++
      const first = new Map<number, number>()
      const v = (k: number): number => {
        let at = first.get(k)
        if (at === undefined) {
          color.copy(other)
          shade(color, 0.74 + 0.26 * step(-h * G * 0.5, h * G * 0.4, P.getY(k)))
          first.set(k, (at = b.add(x + P.getX(k), y + P.getY(k), z + P.getZ(k), N.getX(k), N.getY(k), N.getZ(k), color, VINYL)))
        }
        return at
      }
      // Nobody sees the back of a stone.
      for (let k = 0; k < I.count; k += 3) if (P.getZ(I.getX(k)) + P.getZ(I.getX(k + 1)) + P.getZ(I.getX(k + 2)) > -0.2) b.index.push(v(I.getX(k)), v(I.getX(k + 1)), v(I.getX(k + 2)))
    }
    shape.dispose()
  }
  return b.done()
}

/** The oven for one level. */
export class Rock {
  readonly object = new THREE.Group()
  private readonly rock: THREE.Material
  private readonly grooves = { value: Array.from({ length: MOST }, () => new THREE.Vector4(99, 99, 99, 99)) }
  private readonly wall: THREE.Material
  constructor(glow: THREE.IUniform) {
    this.rock = lit(glow, 'rock', GROOVES, {}, { uPins: this.grooves }, `uniform vec4 uPins[${MOST}]; varying float vDeep;`, 'vDeep = aDeep;')
    this.wall = lit(glow, 'wall', BRICKS)
  }
  build(field: Field, pins: readonly PinDef[]): void {
    this.clear()
    const slot = slots(pins)
    for (const [i, v] of this.grooves.value.entries()) pins[i] ? v.set(...pins[i].ring, ...pins[i].tip) : v.set(99, 99, 99, 99)
    const add = (g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): void => {
      const o = new THREE.Mesh(g, m)
      o.receiveShadow = true
      o.castShadow = casts
      this.object.add(o)
    }
    add(front(field, slot), this.rock, false)
    add(masonry(field, slot), this.rock, false)
    add(sides(field), this.rock, true)
    add(back(field), this.wall, false)
  }
  private clear(): void {
    for (const o of [...this.object.children]) {
      ;(o as THREE.Mesh).geometry.dispose()
      o.removeFromParent()
    }
  }
}
