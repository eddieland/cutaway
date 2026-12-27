// Lava and water. The rules have a few dozen small round bodies of each; here they melt together. Every
// frame they are dabbed, soft and round, onto a picture of the board the size of a stamp, and one pane
// of glass across the oven reads it: where there is enough of it there is liquid, as deep as the rooms
// are, with a top we look down on. A second, tinier picture is the light the lava throws on the rock.

import * as THREE from 'three'

import { HALF, TALL } from './field.ts'
import { BACK } from './rock.ts'
import { GONE, LAVA, type Run, WATER } from './sim.ts'

/** The pane: how near to us the liquid's face is. */
const FACE = 0.2
/** Pixels a metre: of the dabs, and of the light. */
const FINE = 26, COARSE = 4.5

const target = (perMetre: number): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(Math.round(HALF * 2 * perMetre), Math.round(TALL * perMetre), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })

const PANE = /* glsl */ `
  varying vec3 vAt;
  uniform sampler2D uField; uniform sampler2D uNear; uniform float uTime; uniform mat4 uView; uniform mat4 uProj;
  const float ENOUGH = 0.42;
  vec2 dab(vec2 p) { return texture2D(uField, vec2(p.x / ${(HALF * 2).toFixed(2)} + 0.5, p.y / ${TALL.toFixed(2)})).rg; }
  float most(vec2 p) { vec2 f = dab(p); return max(f.r, f.g); }
  // The deeper in, the more of it there has to be: a lone drop is a drop, and a room full goes to the back.
  float over(vec3 p) { return most(p.xy) - ENOUGH - 0.55 * max(0.0, ${FACE.toFixed(2)} - p.z); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    // Most of the pane is nowhere near any: one look at the small picture says so.
    vec2 near = texture2D(uNear, vec2(vAt.x / ${(HALF * 2).toFixed(2)} + 0.5, vAt.y / ${TALL.toFixed(2)})).rg;
    if (near.r + near.g < 0.012) discard;
    vec3 dir = normalize(vAt - cameraPosition), p = vAt;
    float d = most(p.xy);
    bool top = false;
    if (d < ENOUGH) {
      // Not here: then perhaps further in, where we look down on it.
      float far = (${(FACE - BACK - 0.02).toFixed(2)}) / -dir.z;
      vec3 was = p;
      for (int i = 1; i <= 12; i++) {
        p = vAt + dir * far * float(i) / 12.0;
        if (over(p) >= 0.0) { top = true; break; }
        was = p;
      }
      if (!top) discard;
      for (int i = 0; i < 4; i++) { vec3 m = (was + p) * 0.5; if (over(m) >= 0.0) p = m; else was = m; }
      d = ENOUGH;
    }
    vec2 f = dab(p.xy);
    const float e = 0.05;
    vec2 g = vec2(most(p.xy + vec2(e, 0)) - most(p.xy - vec2(e, 0)), most(p.xy + vec2(0, e)) - most(p.xy - vec2(0, e)));
    float in1 = smoothstep(ENOUGH, ENOUGH + 0.55, d);
    vec3 n = top ? normalize(vec3(-g * 3.0, 0.35)) : normalize(vec3(-g * 3.2 * (1.0 - in1), 0.55));
    vec3 h = normalize(vec3(-0.45, 0.8, 0.55) - dir);
    float shine = pow(max(0.0, dot(n, h)), 60.0), soft = pow(max(0.0, dot(n, h)), 7.0);
    vec3 c; float a = 1.0;
    if (f.r >= f.g) {
      float t = uTime * 0.55;
      vec2 q = p.xy * 2.3 + vec2(0.0, -t * 0.5) + (top ? p.z * vec2(0.8, 1.3) : vec2(0.0));
      float w = noise(q + 1.7 * noise(q * 1.3 + t * 0.7)), veins = smoothstep(0.12, 0.0, abs(w - 0.5));
      c = mix(vec3(0.86, 0.055, 0.0), vec3(1.0, 0.25, 0.008), smoothstep(0.2, 0.75, w));
      c = mix(c, vec3(1.0, 0.62, 0.05), veins * 0.8);
      // Brightest where it is thin and hot: along its edge, and all over the top.
      c = mix(c, vec3(1.0, 0.56, 0.03), (1.0 - in1) * 0.85);
      if (top) c = mix(vec3(1.0, 0.4, 0.015), vec3(1.0, 0.75, 0.16), smoothstep(0.3, 0.7, w)) * (1.0 - 0.45 * smoothstep(0.0, 1.3, ${FACE.toFixed(2)} - p.z));
      c += vec3(1.0, 0.8, 0.45) * (shine * 0.9 + soft * 0.1);
    } else {
      // Light on the bottom of a pool: two slow waves that bend each other, bright along the folds.
      vec2 q = p.xy * 3.4 + (top ? vec2(0.0, p.z * 3.0) : vec2(0.0));
      q += 0.55 * vec2(sin(q.y * 1.3 + uTime * 1.1), cos(q.x * 1.1 - uTime * 0.8));
      float w = 1.0 - abs(sin(q.x + 0.6 * sin(q.y * 1.7 + uTime * 0.7)) * cos(q.y * 0.9 - uTime * 0.5));
      c = mix(vec3(0.0, 0.3, 0.94), vec3(0.04, 0.56, 1.0), 0.35 + 0.65 * smoothstep(0.75, 1.0, w));
      c = mix(c, vec3(0.3, 0.88, 1.0), (1.0 - in1) * 0.8);
      a = mix(0.95, 0.74, in1);
      if (top) { c = mix(vec3(0.12, 0.7, 1.0), vec3(0.6, 0.98, 1.0), smoothstep(0.75, 1.0, w)); a = 0.9; }
      c += vec3(1.0) * (shine * 1.1 + soft * 0.1);
    }
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
    vec4 clip = uProj * uView * vec4(p, 1.0);
    gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
  }`

export class Liquid {
  /** The pane across the oven. */
  readonly object: THREE.Mesh
  /** How much lava is near, for whatever stands in its light. */
  readonly glow: THREE.IUniform
  /** Leave the pictures as they are: nobody looks (a screenshot, stepping to its moment). */
  blank = false
  private readonly field = target(FINE)
  private readonly light = target(COARSE)
  private readonly dabs: THREE.InstancedBufferGeometry
  private readonly at: THREE.InstancedBufferAttribute
  private readonly kind: THREE.InstancedBufferAttribute
  private readonly scene = new THREE.Scene()
  private readonly eye = new THREE.Camera()
  private readonly brush: THREE.ShaderMaterial
  private readonly pane: THREE.ShaderMaterial

  constructor(max = 400) {
    const quad = new THREE.PlaneGeometry(2, 2)
    this.dabs = new THREE.InstancedBufferGeometry()
    this.dabs.index = quad.index
    this.dabs.setAttribute('position', quad.getAttribute('position'))
    this.dabs.setAttribute('aAt', (this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4)))
    this.dabs.setAttribute('aKind', (this.kind = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2)))
    this.at.usage = this.kind.usage = THREE.DynamicDrawUsage
    this.brush = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uR: { value: 0.3 }, uK: { value: 1 } },
      // What falls fast is drawn out into a ribbon.
      vertexShader: `attribute vec4 aAt; attribute vec2 aKind; uniform float uR; varying vec2 vQ; varying vec2 vKind;
        void main() { vQ = position.xy; vKind = aKind; float v = length(aAt.zw), s = 1.0 + min(0.9, v * 0.085);
          vec2 d = v > 0.4 ? aAt.zw / v : vec2(0.0, 1.0);
          vec2 p = aAt.xy + (d * position.y * s + vec2(d.y, -d.x) * position.x / sqrt(s)) * uR;
          gl_Position = vec4(p.x / ${HALF.toFixed(2)}, p.y / ${(TALL / 2).toFixed(2)} - 1.0, 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vQ; varying vec2 vKind; uniform float uK;
        void main() { float w = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(vKind * w * w * uK, 0.0, 1.0); }`,
    })
    const mesh = new THREE.Mesh(this.dabs, this.brush)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.glow = { value: this.light.texture }
    this.pane = new THREE.ShaderMaterial({
      transparent: true, fog: false,
      uniforms: { uField: { value: this.field.texture }, uNear: { value: this.light.texture }, uTime: { value: 0 }, uView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() } },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: PANE,
    })
    // Taller than the board: what lies deep in a high room is seen through the pane above it.
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, TALL + 2).translate(0, TALL / 2, FACE), this.pane)
    this.object.renderOrder = 3
    this.object.onBeforeRender = (_r, _s, camera) => {
      this.pane.uniforms.uView!.value.copy(camera.matrixWorldInverse)
      this.pane.uniforms.uProj!.value.copy(camera.projectionMatrix)
      this.pane.uniformsNeedUpdate = true
    }
    this.object.frustumCulled = false
  }

  /** Paint what the rules have, `ahead` seconds after their last step. */
  update(run: Run, ahead: number, time: number, renderer: THREE.WebGLRenderer): void {
    if (this.blank) return
    let n = 0
    const at = this.at.array as Float32Array, kind = this.kind.array as Float32Array
    for (let i = 0; i < run.n; i++) {
      const k = run.kind[i]
      if (k === GONE || (k !== LAVA && k !== WATER) || n >= this.at.count) continue
      const vx = run.vx[i]!, vy = run.vy[i]!
      at.set([run.x[i]! + vx * ahead, run.y[i]! + vy * ahead, vx, vy], n * 4)
      kind.set(k === LAVA ? [1, 0] : [0, 1], n * 2)
      n++
    }
    this.dabs.instanceCount = n
    this.object.visible = n > 0
    this.at.needsUpdate = this.kind.needsUpdate = true
    const u = this.pane.uniforms, was = renderer.getRenderTarget()
    u.uTime!.value = time
    const paint = (to: THREE.WebGLRenderTarget, r: number, k: number): void => {
      this.brush.uniforms.uR!.value = r
      this.brush.uniforms.uK!.value = k
      renderer.setRenderTarget(to)
      renderer.setClearColor(0, 0)
      renderer.clear()
      if (n) renderer.render(this.scene, this.eye)
    }
    paint(this.field, 0.3, 1)
    paint(this.light, 1.35, 0.075)
    renderer.setRenderTarget(was)
  }
  dispose(): void {
    this.field.dispose()
    this.light.dispose()
    this.dabs.dispose()
    this.brush.dispose()
    this.pane.dispose()
    this.object.geometry.dispose()
    this.object.removeFromParent()
  }
}
