// One glossy vinyl for everything: a clearcoat, a cool rim from the left and a warm one from the
// right, and the numbers (`Mat`) in the vertices, so one material and one program draw the world.

import * as THREE from 'three'

export const clock = { uTime: { value: 0 } }
export const rim = {
  uRimA: { value: new THREE.Color('#38d6ff') },
  uRimB: { value: new THREE.Color('#ff4fc0') },
  uRimK: { value: 1 },
}

// The materials that outlive a stage. Three hangs a listener on each for every renderer that drew it,
// and the listener holds the renderer.
const kept = new Set<THREE.Material>()
export function keep<T extends THREE.Material>(m: T): T {
  kept.add(m)
  return m
}
/** Make every renderer forget them. One that is still running just sets them up again. */
export function letGo(): void {
  for (const m of kept) m.dispose()
}

const VERT_HEAD = `attribute vec4 aMat; varying vec4 vMat;`
const FRAG_HEAD = `varying vec4 vMat; uniform vec3 uRimA; uniform vec3 uRimB; uniform float uRimK;`
const RIM = `
  {
    float ndv = saturate(dot(normal, normalize(vViewPosition)));
    float f = pow(1.0 - ndv, 2.6);
    float side = smoothstep(-0.45, 0.45, normal.x);
    float top = smoothstep(-0.9, 0.5, normal.y);
    vec3 rc = mix(uRimA, uRimB, side);
    outgoingLight += rc * f * top * vMat.z * uRimK * (0.35 + 0.65 * smoothstep(0.15, 0.7, abs(normal.x)));
  }
`

export interface ToyExtra {
  uniforms?: Record<string, THREE.IUniform>
  vertHead?: string
  vert?: string
  fragHead?: string
  /** Runs first in the fragment (discard here). */
  fragStart?: string
  /** After the vertex colour is applied. */
  fragColor?: string
  key?: string
}

export function toyMaterial(params: THREE.MeshPhysicalMaterialParameters = {}, x: ToyExtra = {}): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05, roughness: 0.3, ...params })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, rim, clock, x.uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}\nuniform float uTime;\n${x.vertHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat = aMat;\n${x.vert ?? ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}\nuniform float uTime;\n${x.fragHead ?? ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${x.fragStart ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${x.fragColor ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vMat.w + vMat.y * 0.32);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - smoothstep(0.5, 0.75, vMat.x);')
      .replace('#include <opaque_fragment>', `${RIM}\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `toy${x.key ?? ''}`
  return m
}
