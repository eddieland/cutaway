// Where it is all photographed: softboxes for the clearcoat to reflect, and the sky.

import * as THREE from 'three'

import { LOOKS, type Look } from './world.ts'

/** Softboxes around a coloured cyclorama: what the clearcoat reflects. */
export function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene()
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; void main(){
        float y = d.y;
        vec3 c = mix(vec3(0.42,0.18,0.55), vec3(0.75,0.42,0.72), smoothstep(-1.0,-0.05,y));
        c = mix(c, vec3(0.45,0.72,1.1), smoothstep(-0.05,0.35,y));
        c = mix(c, vec3(0.75,0.95,1.35), smoothstep(0.35,1.0,y));
        gl_FragColor = vec4(c * 0.7, 1.0); }`,
    }),
  )
  s.add(dome)
  const panel = (w: number, h: number, at: [number, number, number], color: string, k: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }))
    m.position.set(...at)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  // Key windows (front and back, because the camera sees both sides), strips, a warm kicker.
  panel(5, 5.5, [-7, 9, 8], '#fff6e6', 11)
  panel(5, 5.5, [-7, 9, -8], '#fff6e6', 11)
  panel(1.6, 9, [11, 3, 5], '#ff9ad8', 6)
  panel(1.6, 9, [-12, 2, -1], '#7fe4ff', 7)
  panel(1.6, 9, [11, 3, -6], '#ff9ad8', 6)
  panel(9, 3, [2, 12, 0], '#ffffff', 4)
  const pm = new THREE.PMREMGenerator(renderer)
  const t = pm.fromScene(s, 0.01).texture
  pm.dispose()
  s.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    ;(o.material as THREE.Material).dispose()
  })
  return t
}

/** The set's own colours from the horizon up, broad rays from behind whatever is at the end of the lane.
 *  It turns with the camera but is never any nearer, however far down the lane that is. */
export function sky(look: Look = LOOKS.bills): THREE.Mesh {
  const [low, near, up, top] = look.sky.map((c) => ({ value: new THREE.Color(c) }))
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { low: low!, near: near!, up: up!, top: top! },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 low; uniform vec3 near; uniform vec3 up; uniform vec3 top;
        void main(){
          float y = d.y;
          vec3 c = mix(low, near, smoothstep(-0.02,0.07,y));
          c = mix(c, up, smoothstep(0.05,0.26,y));
          c = mix(c, top, smoothstep(0.2,0.75,y));
          // Broad sun rays from behind the far castle.
          float a = atan(d.x, d.y + 0.02);
          float ray = smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(a * 18.0));
          c += vec3(1.0,0.85,0.7) * ray * 0.07 * smoothstep(0.62,0.02,y) * smoothstep(0.0,0.05,y) * step(d.z,0.0);
          float g = max(0.0, dot(d, normalize(vec3(0.1,0.1,-1.0))));
          c += vec3(1.0,0.75,0.45) * pow(g, 14.0) * 0.2;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = -10
  return m
}
