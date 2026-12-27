// A face that acts: eyelids, brows, lips, a mouth with depth, teeth and tongue, tears. Everything
// but the eyeballs is one mesh rebuilt each frame from some thirty numbers (`Expr`), sliding on the
// sculpted head, whose front the bake left as a height map.

import * as THREE from 'three'

import { clock, keep, toyMaterial } from './material.ts'
import { smooth } from './smooth.ts'
import { step, type Mat } from './surface.ts'

export interface Expr {
  /** Upper lid 0 shut .. 1 wide; lower lid 0 down .. 1 up. `slant` > 0 is angry, < 0 worried. */
  lid: number; low: number; slant: number; wink: number
  /** Gaze, -1..1, and the size of iris and pupil. `cross` pulls the eyes together. */
  gx: number; gy: number; iris: number; pupil: number; cross: number
  /** Brows: height, angle (> 0 angry), arch, and how much one is raised over the other. */
  brow: number; angle: number; arch: number; cock: number
  /** Mouth: half width, opening up and down, smile, skew (smirk), squareness, sideways. */
  w: number; up: number; dn: number; smile: number; skew: number; sq: number; mx: number; my: number
  /** Teeth rows and tongue, 0..1; how far the jaw drops and the cheeks rise. */
  tu: number; td: number; tongue: number; jaw: number; cheek: number
  tears: number
  /** One lid heavier than the other, -1..1. Lips that tremble, 0..1. */
  lop: number; wob: number
  /** 0 normal, 1 dizzy spirals, 2 star-struck. */
  mode: number
}

export const NEUTRAL: Expr = {
  lid: 0.78, low: 0.12, slant: 0, wink: 0, gx: 0, gy: 0, iris: 1, pupil: 1, cross: 0,
  brow: 0, angle: 0, arch: 0.4, cock: 0,
  w: 0.6, up: 0, dn: 0, smile: 0.35, skew: 0, sq: 0.75, mx: 0, my: 0,
  tu: 0, td: 0, tongue: 0, jaw: 0, cheek: 0, tears: 0, lop: 0, wob: 0, mode: 0,
}
export const expr = (e: Partial<Expr>): Expr => ({ ...NEUTRAL, ...e })
export function mixExpr(a: Expr, b: Expr, t: number): Expr {
  const o = { ...a }
  for (const k of Object.keys(a) as (keyof Expr)[]) o[k] = k === 'mode' ? (t < 0.5 ? a[k] : b[k]) : a[k] + (b[k] - a[k]) * t
  return o
}

/** The acting range, shared by the whole cast. Bigger than life: it has to read at 200 pixels. */
export const FEEL = {
  calm: NEUTRAL,
  joy: expr({ lid: 0.82, low: 0.45, brow: 0.75, arch: 0.9, angle: -0.15, w: 1.12, up: 0.1, dn: 1, smile: 0.62, tu: 0.75, tongue: 0.85, jaw: 0.9, cheek: 1, iris: 1.14, pupil: 1.18 }),
  want: expr({ lid: 1, low: 0.2, brow: 0.9, arch: 0.8, w: 0.85, up: 0.1, dn: 0.75, smile: 0.5, tu: 0.7, tongue: 0.9, jaw: 0.7, cheek: 0.7, iris: 1.3, pupil: 1.3, mode: 2 }),
  panic: expr({ lid: 1.06, low: -0.12, slant: -0.28, brow: 1.2, angle: -0.95, arch: 0.3, w: 1, up: 0.45, dn: 0.68, smile: -0.25, sq: 0.5, tu: 1, td: 1, jaw: 0.7, iris: 0.6, pupil: 0.52, lop: -0.12, wob: 0.6 }),
  scream: expr({ lid: 1.1, low: -0.18, slant: -0.3, brow: 1.35, angle: -0.95, arch: 0.2, w: 0.84, up: 0.55, dn: 1.6, smile: -0.12, sq: 0.8, tu: 0.45, td: 0.25, tongue: 0.9, jaw: 1.6, iris: 0.52, pupil: 0.48, wob: 0.35 }),
  smug: expr({ lid: 0.56, low: 0.3, slant: 0.05, brow: 0.35, angle: 0.2, cock: 0.95, arch: 0.7, w: 0.95, up: 0.05, dn: 0.36, smile: 0.45, skew: 0.42, mx: 0.12, tu: 1, cheek: 0.8, gx: -0.35, gy: 0.05, lop: 0.1 }),
  heartbreak: expr({ lid: 0.7, low: 0.32, slant: -0.8, brow: 0.55, angle: -1.25, arch: 0.1, w: 0.72, up: 0.12, dn: 0.34, smile: -0.75, tu: 0.35, tongue: 0.4, jaw: 0.35, tears: 1, iris: 1.35, pupil: 1.35, gy: 0.18, wob: 0.4 }),
  rage: expr({ lid: 0.6, low: 0.3, slant: 0.85, brow: -0.25, angle: 1.1, arch: 0.1, w: 1.12, up: 0.3, dn: 0.62, smile: -0.18, sq: 0.55, tu: 1, td: 1, jaw: 0.7, iris: 0.7, pupil: 0.66 }),
  grit: expr({ lid: 0.62, low: 0.35, slant: 0.55, brow: 0, angle: 0.8, w: 0.85, up: 0.12, dn: 0.2, smile: 0.05, skew: 0.12, sq: 0.55, tu: 1, td: 1, iris: 0.95 }),
  evil: expr({ lid: 0.52, low: 0.4, slant: 0.6, brow: 0.1, angle: 0.9, cock: 0.35, arch: 0.4, w: 1.1, up: 0.2, dn: 0.66, smile: 0.55, sq: 0.7, tu: 1, td: 0.85, jaw: 0.6, cheek: 1, iris: 0.95, pupil: 0.9 }),
  dizzy: expr({ lid: 0.92, low: 0.05, brow: 0.7, angle: -0.6, cock: 0.4, w: 0.78, up: 0.08, dn: 0.45, smile: -0.35, skew: 0.25, tongue: 1.1, tu: 0.5, jaw: 0.4, wob: 0.5, mode: 1 }),
} satisfies Record<string, Expr>
export type Feeling = keyof typeof FEEL

export interface FaceSpec {
  eye: { x: number; y: number; z: number; r: readonly [number, number, number] }
  iris: string; irisDeep: string; irisR: number; pupilR: number
  lid: string; lash: string
  /** How far wide-open lids go back; a sleepy or heavy character opens less. */
  lidMax?: number
  brow: { color: string; w: number; h: number; y: number; deep?: number }
  mouth: { y: number; w: number; h: number; lip: string; lipR: number; teeth: string; teethH: number; nTeeth: number; jag?: number; tongue: string }
  jaw: number
  cheek: { x: number; y: number; z: number; r: number; k: number }
}

const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x))
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** The height map's side, and how far from the middle of the head it reaches. */
export const GRID = 72
export const SPAN = 1.3

const res = (q: number) => {
  const n = (v: number, least: number): number => Math.max(least, Math.round(v * q))
  return { LIDU: n(16, 8), LIDV: 6, BU: n(12, 6), BV: n(10, 5), LU: n(48, 20), LV: n(7, 4), BR: n(7, 4), TU: n(32, 13), TV: n(7, 5), GU: n(14, 7), GV: n(8, 5), DU: n(12, 4), DV: n(7, 3) }
}

export class Face {
  readonly spec: FaceSpec
  readonly geo = new THREE.BufferGeometry()
  readonly mesh: THREE.Mesh
  readonly eyes: THREE.Mesh
  /** Shared with the head material: opens the mouth hole, drops the jaw, lifts the cheeks. */
  readonly u = {
    uHole: { value: new THREE.Vector4(0, 0, 1, 1) }, uHole2: { value: new THREE.Vector4(0, 0, 0, 1) },
    uJaw: { value: new THREE.Vector2() }, uCheek: { value: new THREE.Vector4() }, uCheekK: { value: 0 }, uCheekR: { value: 0.1 },
  }
  private readonly eu = {
    uGaze: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uLid: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uIrisA: { value: new THREE.Color() }, uIrisB: { value: new THREE.Color() }, uMode: { value: 0 }, uR: { value: new THREE.Vector2() },
  }
  private readonly z: Float32Array
  private readonly P: Float32Array
  private readonly C: Float32Array
  private readonly M: Float32Array
  private n = 0
  private jaw = 0
  private cheekK = 0

  private readonly n1: ReturnType<typeof res>
  /** For crowds: the mouth is laid on the skin, not cut into it, so the body needs no hole. */
  private readonly laid: boolean
  /** `heights` is the head's front as a map, from the bake (`GRID` squared, `SPAN` either way). */
  constructor(spec: FaceSpec, heights: Float32Array, quality = 1, laid = false) {
    this.spec = spec
    this.z = heights
    this.laid = laid
    this.n1 = res(quality)
    const { LIDU, LIDV, BU, BV, LU, LV, BR, TU, TV, GU, GV, DU, DV } = this.n1
    const idx: number[] = []
    let base = 0
    const sheet = (cols: number, rows: number, flip = false, wrap = false): void => {
      for (let r = 0; r < rows - 1; r++) for (let q = 0; q < (wrap ? cols : cols - 1); q++) {
        const a = base + r * cols + q, b = base + r * cols + ((q + 1) % cols), d = a + cols, e = b + cols
        if (flip) idx.push(a, d, b, b, d, e)
        else idx.push(a, b, d, b, e, d)
      }
      base += cols * rows
    }
    for (let s = 0; s < 2; s++) { sheet(LIDU, LIDV, true); sheet(LIDU, LIDV) }
    for (let s = 0; s < 2; s++) sheet(BV, BU, false, true)
    sheet(LV, LU + 1, true, true)
    sheet(LU, BR, true, true)
    sheet(TU, TV); sheet(TU, TV, true)
    sheet(GU, GV, false)
    for (let s = 0; s < 2; s++) sheet(DV, DU, false, true)
    this.P = new Float32Array(base * 3)
    this.C = new Float32Array(base * 3)
    this.M = new Float32Array(base * 4)
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.P, 3))
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.C, 3))
    this.geo.setAttribute('aMat', new THREE.BufferAttribute(this.M, 4))
    this.geo.setIndex(idx)
    this.mesh = new THREE.Mesh(this.geo, faceMat())
    this.mesh.frustumCulled = false
    this.eyes = this.makeEyes()
    this.mesh.add(this.eyes)
  }

  private makeEyes(): THREE.Mesh {
    const { eye } = this.spec
    const src = new THREE.SphereGeometry(1, 36, 24)
    const S = src.getAttribute('position')
    const n = S.count
    const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), unit = new Float32Array(n * 6), side = new Float32Array(n * 2)
    const index: number[] = []
    const v = new THREE.Vector3()
    for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(S, i)
      const o = (s * n + i) * 3
      v.toArray(unit, o)
      pos[o] = v.x * eye.r[0] + (s ? eye.x : -eye.x); pos[o + 1] = v.y * eye.r[1] + eye.y; pos[o + 2] = v.z * eye.r[2] + eye.z
      v.set(v.x / eye.r[0], v.y / eye.r[1], v.z / eye.r[2]).normalize().toArray(nor, o)
      side[s * n + i] = s
    }
    for (let s = 0; s < 2; s++) for (let i = 0; i < src.index!.count; i++) index.push(src.index!.getX(i) + s * n)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('aUnit', new THREE.BufferAttribute(unit, 3))
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6).fill(1), 3))
    const m = new Float32Array(n * 8)
    for (let i = 0; i < n * 2; i++) m.set([0.12, 0, 0.15, 0], i * 4)
    g.setAttribute('aMat', new THREE.BufferAttribute(m, 4))
    g.setIndex(index)
    this.eu.uR.value.set(eye.r[0], eye.r[1])
    this.eu.uIrisA.value.set(this.spec.iris)
    this.eu.uIrisB.value.set(this.spec.irisDeep)
    const mat = toyMaterial({ envMapIntensity: 0.55 }, {
      key: 'eye', uniforms: this.eu,
      vertHead: 'attribute vec3 aUnit; attribute float aSide; varying vec3 vUnit; varying float vSide;',
      vert: 'vUnit = aUnit; vSide = aSide;',
      fragHead: `varying vec3 vUnit; varying float vSide; uniform vec4 uGaze[2]; uniform vec4 uLid[2]; uniform vec3 uIrisA; uniform vec3 uIrisB; uniform float uMode; uniform vec2 uR;
        float eyeGlow;
        float starD(vec2 p, float r){ float a = atan(p.x, p.y); float k = 6.2831853/5.0; a = mod(a + k*0.5, k) - k*0.5; vec2 q = length(p)*vec2(cos(a), abs(sin(a)));
          vec2 A = vec2(r,0.0); vec2 B = r*0.52*vec2(cos(k*0.5), sin(k*0.5)); vec2 e = B-A; vec2 w = q-A; return (e.y*w.x-e.x*w.y)/length(e); }`,
      fragColor: `
        {
          int si = vSide > 0.5 ? 1 : 0;
          vec4 gz = uGaze[si]; vec4 ld = uLid[si];
          vec2 p = vUnit.xy * uR;
          vec2 q = p - gz.xy;
          float d = length(q);
          float px = fwidth(d) * 1.2 + 1e-4;
          float ir = gz.z, pr = gz.w;
          vec3 white = mix(vec3(0.62,0.70,0.95), vec3(1.0), smoothstep(-0.2, 0.75, vUnit.z));
          vec3 c = white;
          if (uMode < 0.5 || uMode > 1.5) {
            float a = atan(q.y, q.x);
            vec3 iris = mix(uIrisB, uIrisA, smoothstep(0.55*ir, -0.85*ir, q.y));
            iris *= 0.88 + 0.12 * sin(a * 22.0) * smoothstep(pr, ir, d);
            iris = mix(iris, uIrisB * 0.32, smoothstep(ir*0.80, ir*0.98, d));
            c = mix(c, c * vec3(0.55,0.5,0.75), (1.0 - smoothstep(ir, ir*1.18, d)) * 0.6);
            c = mix(c, iris, 1.0 - smoothstep(ir - px, ir + px, d));
            float pd = uMode > 1.5 ? starD(q, pr * 1.9) : d - pr;
            vec3 pc = uMode > 1.5 ? vec3(1.0,0.86,0.16) : vec3(0.012,0.006,0.03);
            float inside = 1.0 - smoothstep(-px, px, pd);
            c = mix(c, pc, inside); eyeGlow = uMode > 1.5 ? inside * 0.8 : 0.0;
          } else {
            float a = atan(q.y, q.x) + uTime * 7.0 * (si == 1 ? -1.0 : 1.0);
            float w = abs(fract(d / 0.052 - a / 6.2831853) - 0.5) * 2.0;
            c = mix(vec3(0.10,0.03,0.25), white, smoothstep(0.38, 0.62, w));
          }
          // Shade under the upper lid, then the catchlights: painted, so the eye is never dead.
          float edge = ld.x + ld.z * vUnit.x;
          float ph = atan(vUnit.y, max(vUnit.z, 0.001));
          c *= mix(vec3(0.42,0.36,0.62), vec3(1.0), smoothstep(0.0, 0.5, edge - ph));
          vec2 h1 = p - gz.xy*0.75 - vec2(-0.36, 0.42) * ir * 1.0;
          vec2 h2 = p - gz.xy*0.75 - vec2(0.40, -0.40) * ir;
          float k = uMode > 0.5 && uMode < 1.5 ? 0.0 : 1.0;
          float hl = k * max(1.0 - smoothstep(ir*0.27 - px, ir*0.27 + px, length(h1*vec2(1.0,0.86))), 0.85*(1.0 - smoothstep(ir*0.13 - px, ir*0.13 + px, length(h2))));
          c = mix(c, vec3(1.0), hl); eyeGlow = max(eyeGlow, hl);
          diffuseColor.rgb = c;
        }`,
    })
    const patch = mat.onBeforeCompile
    mat.onBeforeCompile = (s, r) => {
      patch.call(mat, s, r)
      s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance += diffuseColor.rgb * (vMat.w + vMat.y * 0.32);', 'totalEmissiveRadiance += diffuseColor.rgb * eyeGlow;')
    }
    const mesh = new THREE.Mesh(g, mat)
    mesh.frustumCulled = false
    return mesh
  }

  private jawW(y: number, z: number): number {
    const my = this.spec.mouth.y
    return (1 - step(my - this.spec.mouth.h * 0.9, my + this.spec.mouth.h * 0.15, y)) * step(-0.25, 0.2, z)
  }

  /** The front of the deformed head at (x, y). */
  surf(x: number, y: number): number {
    const y0 = y + this.jaw * this.jawW(y + this.jaw * 0.5, 0.3)
    const u = clamp(((x / SPAN + 1) / 2) * (GRID - 1), 0, GRID - 1.001), v = clamp(((y0 / SPAN + 1) / 2) * (GRID - 1), 0, GRID - 1.001)
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
    const Z = this.z
    const z = lerp(lerp(Z[j * GRID + i]!, Z[j * GRID + i + 1]!, a), lerp(Z[(j + 1) * GRID + i]!, Z[(j + 1) * GRID + i + 1]!, a), b)
    const c = this.spec.cheek
    const dx = Math.abs(x) - c.x, dy = y - c.y
    return z + this.cheekK * 0.8 * Math.exp(-(dx * dx + dy * dy) / (c.r * c.r))
  }

  private eyeZ(x: number, y: number): number {
    const e = this.spec.eye
    let best = -9
    for (const s of [-1, 1]) {
      const a = (x - s * e.x) / (e.r[0] * 1.1), b = (y - e.y) / (e.r[1] * 1.1)
      const q = 1 - a * a - b * b
      if (q > 0) best = Math.max(best, e.z + e.r[2] * 1.1 * Math.sqrt(q))
    }
    return best
  }

  private v(x: number, y: number, z: number, c: THREE.Color, m: Mat, k = 1): void {
    const o = this.n++
    this.P[o * 3] = x; this.P[o * 3 + 1] = y; this.P[o * 3 + 2] = z
    this.C[o * 3] = c.r * k; this.C[o * 3 + 1] = c.g * k; this.C[o * 3 + 2] = c.b * k
    this.M.set(m, o * 4)
  }

  update(e: Expr): void {
    const { LU, LV, BR, TU, TV, GU, GV, DU, DV } = this.n1
    const s = this.spec
    const { eye, mouth } = s
    this.n = 0
    this.jaw = clamp(e.jaw, 0, 1.6) * s.jaw
    this.cheekK = e.cheek * s.cheek.k
    // Eyes.
    const lidMax = s.lidMax ?? 1.32
    for (let k = 0; k < 2; k++) {
      const sg = k ? 1 : -1
      const wink = k ? e.wink : 0
      const eU = lerp(lerp(-0.45, lidMax, e.lid - e.lop * sg * 0.45), -0.4, wink), eL = lerp(lerp(-1.4, 0.15, e.low), -0.5, wink)
      const g = this.eu.uGaze.value[k]!
      g.set((e.gx * 0.42) * eye.r[0] - sg * e.cross * eye.r[0] * 0.5, e.gy * 0.42 * eye.r[1], s.irisR * e.iris, s.irisR * e.iris * s.pupilR * e.pupil)
      this.eu.uLid.value[k]!.set(eU, eL, e.slant * 0.55 * sg, 0)
      this.lid(k, sg, eU, e.slant * 0.55 * sg, true)
      this.lid(k, sg, eL, e.slant * 0.12 * sg, false)
    }
    this.eu.uMode.value = e.mode
    // Brows.
    for (let k = 0; k < 2; k++) this.brow(k ? 1 : -1, e)
    // Mouth.
    const w = mouth.w * e.w, up = Math.max(0.0, mouth.h * e.up), dn = Math.max(0.0, mouth.h * e.dn)
    const mx = e.mx * mouth.w, my = mouth.y + e.my * mouth.h
    const sm = e.smile * mouth.h, sk = e.skew * mouth.h
    const bend = (dx: number): number => sm * dx * dx + sk * dx
    const out = (th: number, r: number): [number, number] => {
      const c = Math.cos(th), si = Math.sin(th)
      const dx = Math.sign(c) * Math.abs(c) ** e.sq
      const dy = Math.sign(si) * Math.abs(si) ** e.sq
      const wob = e.wob ? e.wob * mouth.h * 0.09 * Math.sin(dx * 9 + clock.uTime.value * 23) * (1 - dx * dx) : 0
      return [mx + dx * w * r, my + bend(dx * r) + dy * (si > 0 ? up : dn) * r + wob]
    }
    this.u.uHole.value.set(mx, my, w, e.sq)
    this.u.uHole2.value.set(up, dn, sm, sk)
    this.u.uJaw.value.set(this.jaw, mouth.y)
    this.u.uCheek.value.set(s.cheek.x, s.cheek.y, s.cheek.z, 0)
    this.u.uCheekK.value = this.cheekK
    this.u.uCheekR.value = s.cheek.r
    const open = clamp((up + dn) / (mouth.h * 0.25))
    // Lips: a rounded tube on the outline.
    const lip = this.col.set(mouth.lip)
    for (let i = 0; i <= LU; i++) {
      const th = (i / LU) * Math.PI * 2
      const [x, y] = out(th, 1)
      const [xa, ya] = out(th - 0.05, 1), [xb, yb] = out(th + 0.05, 1)
      let tx = xb - xa, ty = yb - ya
      const l = Math.hypot(tx, ty) || 1
      tx /= l; ty /= l
      const z = Math.min(this.surf(x, y), this.surf(x, my) + 0.035)
      const thick = mouth.lipR * (0.85 + 0.35 * Math.abs(Math.sin(th))) * (0.8 + 0.2 * open)
      for (let j = 0; j < LV; j++) {
        const a = (j / LV) * Math.PI * 2
        const o = Math.cos(a) * thick
        this.v(x + ty * o, y - tx * o, z + Math.sin(a) * thick * 0.8 + 0.002, lip, [0.25, 0, 0.3, 0])
      }
    }
    // The inside: a bowl, dark at the back.
    const dark = this.colB.set('#2a0218'), warm = this.colC.set('#a3123a')
    const depth = this.laid ? -0.012 : Math.min(0.3, (up + dn) * 1.1 + 0.03)
    const lift = this.laid ? 0.05 : 0
    for (let r = 0; r < BR; r++) {
      const f = 1 - r / (BR - 1)
      const ff = Math.sqrt(Math.max(0, 1 - (1 - f) * (1 - f)))
      const back = r / (BR - 1)
      this.colD.copy(warm).lerp(dark, Math.min(1, back * 1.7))
      for (let i = 0; i < LU; i++) {
        const th = (i / LU) * Math.PI * 2
        const [x, y] = out(th, 1), [ix, iy] = out(th, ff)
        this.v(ix, iy, Math.min(this.surf(x, y), this.surf(x, my) + 0.03) - depth * Math.sin(back * Math.PI * 0.5) - 0.004 + lift * 0.3, this.colD, [0.9, 0, 0, 0.12])
      }
    }
    // Teeth: two gum-shields with grooves, following the lips.
    for (const top of [true, false]) {
      const amt = top ? e.tu : e.td
      const tooth = this.col.set(mouth.teeth)
      const W = 0.93
      for (let r = 0; r < TV; r++) for (let i = 0; i < TU; i++) {
        const dx = lerp(-W, W, i / (TU - 1))
        const s1 = (1 - Math.abs(dx) ** (2 / e.sq)) ** (e.sq / 2)
        const mid = bend(dx)
        const yU = up * s1 + mid, yL = -dn * s1 + mid
        const gap = yU - yL
        const both = e.tu > 0.05 && e.td > 0.05
        // No two teeth the same length: a smile straight out of a mould has nobody behind it.
        const which = Math.floor((dx * 0.5 + 0.5) * mouth.nTeeth) + (top ? 0 : 5)
        const long = 1 + (mouth.jag ?? 0.12) * Math.sin(which * 12.9 + 1.7) * 1.6
        const th = Math.min(mouth.teethH * mouth.h * amt * long, gap * (both ? 0.5 : 0.62))
        const f = r / (TV - 1)
        // Down the front, round the biting edge, up the back.
        const prof = f < 0.72 ? [f / 0.72 * 0.86, 0.02 * Math.sin((f / 0.72) * Math.PI)] : [0.86 + 0.14 * Math.sin(((f - 0.72) / 0.28) * Math.PI * 0.5), -0.03 * (f - 0.72) / 0.28]
        const y = my + (top ? yU - th * prof[0]! + 0.006 : yL + th * prof[0]! - 0.006)
        const x = mx + dx * w
        const groove = Math.abs(Math.cos((dx * 0.5 + 0.5) * Math.PI * mouth.nTeeth)) ** 14
        const z = this.surf(x, my) + lift * 1.3 - 0.03 * (mouth.w / 0.25) + prof[1]! * (mouth.w / 0.25) - groove * 0.012 * (mouth.w / 0.25) - 0.25 * mouth.w * dx * dx
        this.v(x, y, amt > 0.02 ? z : z - 0.2, tooth, [0.15, 0, 0, 0.12], 1 - groove * 0.42 - (1 - Math.min(1, f * 5)) * 0.25)
      }
    }
    // Tongue.
    const tg = this.col.set(mouth.tongue)
    for (let r = 0; r < GV; r++) for (let i = 0; i < GU; i++) {
      const a = lerp(-1, 1, i / (GU - 1)), f = r / (GV - 1)
      const h = dn * 0.62 * e.tongue
      const rr = Math.sqrt(Math.max(0, 1 - a * a))
      const x = mx + a * w * 0.62
      const y = my - dn + bend(a * 0.62) * 0.8 + h * rr * Math.sin(f * Math.PI * 0.75) * (1 - 0.12 * Math.exp(-a * a * 40))
      const z = Math.min(this.surf(x, my - dn), this.surf(x, my)) - 0.02 - depth * 0.55 * f + 0.05 * Math.sin(f * Math.PI) * rr - 0.04 + lift * 1.6
      this.v(x, y, e.tongue > 0.02 ? z : z - 0.25, tg, [0.2, 0, 0.2, 0.05], 0.75 + 0.35 * (1 - f))
    }
    // Tears: two rivers down the cheeks.
    const tear = this.col.set('#59c8ff')
    for (const sg of [-1, 1]) for (let r = 0; r < DU; r++) {
      const f = r / (DU - 1)
      const x0 = sg * (eye.x + eye.r[0] * 0.25), y0 = eye.y - eye.r[1] * 0.55
      const x = x0 + sg * 0.05 * Math.sin(f * 3), y = y0 - f * 0.42 * clamp(e.tears) * (1 + this.jaw)
      const rad = e.tears > 0.02 ? eye.r[0] * (0.16 + 0.16 * f * f + 0.03 * Math.sin(f * 14 - clock.uTime.value * 12)) * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 8)) : 0
      const z = Math.max(this.surf(x, y), this.eyeZ(x, y) - 0.01)
      for (let j = 0; j < DV; j++) {
        const a = (j / DV) * Math.PI * 2
        this.v(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad * 0.7 - (rad ? 0 : 0.1), tear, [0.08, 0, 1, 0.35])
      }
    }
    for (const a of ['position', 'color', 'aMat']) this.geo.getAttribute(a).needsUpdate = true
    smooth(this.geo)
  }

  private readonly col = new THREE.Color()
  private readonly colB = new THREE.Color()
  private readonly colC = new THREE.Color()
  private readonly colD = new THREE.Color()

  private lid(_k: number, sg: number, edge: number, slant: number, upper: boolean): void {
    const { LIDU, LIDV } = this.n1
    const { eye, lid, lash } = this.spec
    const skin = this.col.set(lid), line = this.colB.set(lash)
    const back = upper ? 2.5 : -2.5
    for (let r = 0; r < LIDV; r++) for (let i = 0; i < LIDU; i++) {
      const s = (i / (LIDU - 1)) * Math.PI
      const ph0 = edge + slant * Math.cos(s)
      // Rows: under the rim, the rim, just behind it, then the shell to the back of the head.
      const row = [0, 0, 0.07, 0.17, 0.5, 1][r]!
      const rad = [0.99, 1.075, 1.125, 1.09, 1.075, 1.05][r]!
      const ph = ph0 + (back - ph0) * row
      const x = Math.cos(s) * rad, q = Math.sin(s) * rad
      const c = r < 2 ? (upper ? line : skin) : skin
      this.v(x * eye.r[0] + sg * eye.x, q * Math.sin(ph) * eye.r[1] + eye.y, q * Math.cos(ph) * eye.r[2] + eye.z, c, [0.35, 0, 0.6, 0], r < 2 && !upper ? 0.7 : 1)
    }
  }

  private brow(sg: number, e: Expr): void {
    const { BU, BV } = this.n1
    const { eye, brow } = this.spec
    const c = this.col.set(brow.color)
    const lift = (e.brow + (sg > 0 ? e.cock : -e.cock * 0.4)) * brow.h * 1.3
    for (let i = 0; i < BU; i++) {
      const u = i / (BU - 1), t = u * 2 - 1
      const x = sg * (eye.x + t * brow.w * (e.angle > 0 ? 1 : 0.96) - (e.angle > 0 ? e.angle * brow.w * 0.12 : 0))
      const y = eye.y + brow.y + lift + e.angle * t * brow.w * 0.52 - e.arch * t * t * brow.w * 0.42
      const rad = brow.h * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 5)) * lerp(1.12, 0.6, u)
      const z = Math.max(this.surf(x, y), this.eyeZ(x, y)) + brow.h * 0.3
      const slope = (e.angle * brow.w * 0.52 - 2 * e.arch * t * brow.w * 0.42) / brow.w
      const l = Math.hypot(1, slope)
      for (let j = 0; j < BV; j++) {
        const a = (sg > 0 ? 1 : -1) * (j / BV) * Math.PI * 2
        const o = Math.sin(a) * rad
        this.v(x - (sg * slope / l) * o, y + o / l, z + Math.cos(a) * rad * (brow.deep ?? 0.75), c, [0.28, 0, 1, 0], 0.85 + 0.25 * Math.sin(a))
      }
    }
  }
}

let shared: THREE.MeshPhysicalMaterial | undefined
const faceMat = (): THREE.MeshPhysicalMaterial => (shared ??= keep(toyMaterial({ side: THREE.DoubleSide, clearcoat: 0.8 }, { key: 'face' })))

/** Skin for a head with a Face: cuts the mouth and moves jaw and cheeks. */
export function headMaterial(face: Face): THREE.MeshPhysicalMaterial {
  return toyMaterial({}, {
    key: `head${face.spec.mouth.h}`, uniforms: face.u,
    vertHead: 'uniform vec2 uJaw; uniform vec4 uCheek; uniform float uCheekK; uniform float uCheekR; varying vec3 vHead;',
    vert: `{
      float jw = (1.0 - smoothstep(uJaw.y - ${face.spec.mouth.h.toFixed(3)} * 0.9, uJaw.y + ${face.spec.mouth.h.toFixed(3)} * 0.15, position.y)) * smoothstep(-0.25, 0.2, position.z);
      transformed.y -= uJaw.x * jw;
      vec3 cp = vec3(abs(position.x), position.yz) - uCheek.xyz;
      transformed += normal * uCheekK * exp(-dot(cp, cp) / (uCheekR * uCheekR));
      vHead = transformed; }`,
    fragHead: 'varying vec3 vHead; uniform vec4 uHole; uniform vec4 uHole2;',
    fragStart: `{
      float dx = (vHead.x - uHole.x) / uHole.z;
      if (vHead.z > 0.0 && abs(dx) < 1.0 && uHole2.x + uHole2.y > 0.012) {
        float s1 = pow(1.0 - pow(abs(dx), 2.0 / uHole.w), uHole.w * 0.5);
        float yy = vHead.y - uHole.y - uHole2.z * dx * dx - uHole2.w * dx;
        if (yy < uHole2.x * s1 && yy > -uHole2.y * s1) discard;
      } }`,
  })
}
