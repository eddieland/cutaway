import type { Vector2, Vector3 } from 'three'
import {
    AdditiveBlending,
    BufferAttribute,
    Color,
    DoubleSide,
    Group,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    Mesh,
    NormalBlending,
    ShaderMaterial,
    Vector3 as V3,
} from 'three'

import { Rng, clamp01, lerp, smoothstep } from '../core/rng.ts'
import { look } from '../look/look.ts'
import type { Lamp } from './kit.ts'
import type { Sky } from './sky.ts'
import { BOWL, SITE, edgeAt, heightAt } from './terrain.ts'

/** What falls, drifts, glows and flutters. Everything but the butterflies is moved by the graphics card alone. */
export interface Air {
    group: Group
    setLamps: (lamps: readonly Lamp[], smoke: readonly (readonly [number, number, number, number])[]) => void
    /** A little steam over the bowl. */
    setSteam: (on: boolean) => void
    /** Something walked here: whatever has wings leaves. */
    startle: (x: number, z: number) => void
    /** The butterfly nearest to a point, into `out`. False when none flies within `mostM`. */
    nearest: (x: number, z: number, mostM: number, out: Vector3) => boolean
    update: (dtS: number, camera: Vector3, sky: Sky['now']) => void
    dispose: () => void
}

const quad = (count: number, attributes: Record<string, [Float32Array, number]>): InstancedBufferGeometry => {
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    )
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    for (const [name, [data, size]] of Object.entries(attributes)) {
        geometry.setAttribute(name, new InstancedBufferAttribute(data, size))
    }
    geometry.instanceCount = count
    return geometry
}
const seeds = (rng: Rng, count: number): Float32Array => Float32Array.from({ length: count * 4 }, () => rng.next())

const COMMON = `
uniform float uTimeS;
uniform vec2 uWind;
uniform vec2 uBlown;
uniform vec3 uEye;
uniform vec3 uLight;
vec3 wrap(vec3 p, vec3 box) { return mod(p - uEye + box * 0.5, box) - box * 0.5 + uEye; }
`

const RAIN_VERTEX = `
${COMMON}
attribute vec4 iSeed;
varying float vAlong; varying float vNear;
void main() {
    vec3 fall = vec3(uWind.x * 1.3, -9.5 - iSeed.w * 2.5, uWind.y * 1.3);
    vec3 box = vec3(17.0, 10.0, 17.0);
    vec3 p = wrap(iSeed.xyz * box + vec3(uBlown.x * 1.3, fall.y * uTimeS, uBlown.y * 1.3), box);
    vec3 dir = normalize(fall);
    vec3 view = normalize(p - cameraPosition);
    vec3 side = normalize(cross(dir, view));
    p += dir * position.y * (0.14 + iSeed.w * 0.16) + side * position.x * 0.0055;
    vAlong = position.y * 0.5 + 0.5;
    vNear = smoothstep(1.5, 5.0, distance(p, cameraPosition));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const RAIN_FRAGMENT = `
uniform float uRain; uniform vec3 uLight;
varying float vAlong; varying float vNear;
void main() { gl_FragColor = vec4(uLight * vec3(0.86, 0.93, 1.0), uRain * 0.5 * vNear * (1.0 - vAlong * 0.7)); }`

const SPLASH_VERTEX = `
${COMMON}
attribute vec4 iSeed;
varying vec2 vUv2; varying float vAge;
void main() {
    float t = uTimeS * 1.9 + iSeed.w * 13.0;
    vAge = fract(t);
    vUv2 = position.xy;
    vec3 p = iSeed.xyz + vec3(position.x, 0.03, position.y) * (0.03 + 0.13 * vAge);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const SPLASH_FRAGMENT = `
uniform float uRain; uniform vec3 uLight;
varying vec2 vUv2; varying float vAge;
void main() {
    float d = length(vUv2);
    float ring = smoothstep(0.62, 0.82, d) * smoothstep(1.0, 0.86, d);
    gl_FragColor = vec4(uLight, ring * (1.0 - vAge) * uRain * 0.55);
}`

/** Snow, petals and leaves in one draw. iKind: 0 snow, 1 petal, 2 leaf. */
const FLAKE_VERTEX = `
${COMMON}
attribute vec4 iSeed; attribute float iKind;
uniform vec3 uFalling; uniform vec3 uPetalInk; uniform vec3 uLeafInk; uniform vec3 uLeafInk2;
varying vec2 vUv2; varying vec4 vInk; varying float vSnow;
void main() {
    float weight = iKind < 0.5 ? uFalling.x : iKind < 1.5 ? uFalling.y : uFalling.z;
    float shown = step(fract(iSeed.w * 7.31), weight);
    vec3 box = vec3(18.0, 9.5, 18.0);
    float slow = iKind < 0.5 ? 0.85 + iSeed.w * 0.5 : iKind < 1.5 ? 0.42 + iSeed.w * 0.25 : 0.55 + iSeed.w * 0.4;
    float t = uTimeS;
    vec3 p = iSeed.xyz * box + vec3(uBlown.x * (0.75 + iSeed.w), -slow * t, uBlown.y * (0.75 + iSeed.w));
    float swing = iSeed.w * 40.0 + t * (1.0 + iSeed.x);
    p += vec3(sin(swing), 0.22 * sin(swing * 2.0), cos(swing * 0.8)) * (iKind < 0.5 ? 0.22 : 0.4);
    p = wrap(p, box);
    float near = smoothstep(1.4, 4.2, distance(p, cameraPosition));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vec2 q = position.xy;
    vSnow = iKind < 0.5 ? 1.0 : 0.0;
    if (iKind < 0.5) {
        mv.xy += q * (0.016 + iSeed.w * 0.02) * shown * near;
    } else {
        float a = t * (1.6 + iSeed.y * 2.4) + iSeed.x * 20.0;
        float b = t * (1.1 + iSeed.z * 1.8) + iSeed.y * 20.0;
        float size = (iKind < 1.5 ? 0.045 : 0.072) * (0.7 + iSeed.w * 0.6) * shown * near;
        vec3 l = vec3(q.x * cos(a) - q.y * sin(a) * 0.4, q.y * cos(b), q.x * sin(a) + q.y * sin(b));
        mv.xyz += l * size;
    }
    vUv2 = q;
    vec3 ink = iKind < 0.5 ? vec3(1.0) : iKind < 1.5 ? uPetalInk * (0.86 + 0.2 * iSeed.y)
        : mix(uLeafInk, uLeafInk2, step(0.5, iSeed.y));
    vInk = vec4(ink * uLight * (iKind < 0.5 ? 1.0 : 0.82 + 0.22 * sin(t * 3.0 + iSeed.x * 20.0)), near);
    gl_Position = projectionMatrix * mv;
}`
const FLAKE_FRAGMENT = `
varying vec2 vUv2; varying vec4 vInk; varying float vSnow;
void main() {
    float d = length(vUv2);
    float leaf = length(vec2(vUv2.x * (1.35 + vUv2.y * 0.5), vUv2.y));
    float a = vSnow > 0.5 ? smoothstep(1.0, 0.35, d) : 1.0 - smoothstep(0.88, 0.98, leaf);
    if (a < 0.03) discard;
    gl_FragColor = vec4(vInk.rgb, a * vInk.a);
}`

/** Lamp halos, fireflies and the dust in the sun. iKind: 0 halo, 1 firefly, 2 mote. */
const GLINT_VERTEX = `
${COMMON}
attribute vec4 iAt; attribute vec4 iSeed; attribute float iKind;
uniform float uNight, uFireflies, uMotes;
varying vec2 vUv2; varying vec4 vInk;
void main() {
    float t = uTimeS;
    vec3 p = iAt.xyz;
    float size = iAt.w;
    vec4 ink = vec4(1.0, 0.60, 0.25, 0.0);
    if (iKind < 0.5) {
        ink.a = uNight * (0.40 + 0.05 * sin(t * 6.0 + iSeed.x * 30.0) + 0.04 * sin(t * 2.3 + iSeed.y * 9.0));
    } else {
        float s = t * (iKind < 1.5 ? 0.42 : 0.16);
        p += vec3(sin(s * 1.3 + iSeed.x * 40.0) + 0.5 * sin(s * 2.9 + iSeed.y * 20.0), 0.45 * sin(s * 1.9 + iSeed.z * 30.0),
            cos(s * 1.1 + iSeed.y * 40.0) + 0.5 * cos(s * 2.3 + iSeed.z * 20.0)) * 0.9;
        if (iKind < 1.5) {
            float blink = pow(0.5 + 0.5 * sin(t * (0.9 + iSeed.w) + iSeed.x * 50.0), 3.0);
            ink = vec4(0.86, 1.0, 0.38, blink * step(iSeed.y, uFireflies));
        } else {
            p.xz += uWind * 0.35 * sin(t * 0.2 + iSeed.x * 9.0);
            ink = vec4(1.0, 0.93, 0.72, uMotes * (0.25 + 0.3 * sin(t * 0.9 + iSeed.w * 60.0)));
        }
    }
    vUv2 = position.xy;
    vInk = ink;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xy += position.xy * size * step(0.004, ink.a);
    if (iKind < 0.5) mv.z += 0.16;
    gl_Position = projectionMatrix * mv;
}`
const GLINT_FRAGMENT = `
varying vec2 vUv2; varying vec4 vInk;
void main() {
    float d = length(vUv2);
    float glow = pow(max(0.0, 1.0 - d), 2.2) + 0.9 * smoothstep(0.24, 0.0, d);
    gl_FragColor = vec4(vInk.rgb * glow * vInk.a, 1.0);
}`

/** Smoke, steam and drifting mist. iSource: x, y, z, kind (0 smoke, 1 steam, 2 mist). */
const PUFF_VERTEX = `
${COMMON}
attribute vec4 iSource; attribute vec4 iSeed;
uniform float uMistiness;
uniform vec3 uMistInk;
varying vec2 vUv2; varying vec4 vInk; varying float vTurn;
void main() {
    float t = uTimeS;
    vec3 p = iSource.xyz;
    float size; float alpha; vec3 ink; vec2 shape = vec2(1.0);
    if (iSource.w < 1.5) {
        bool steam = iSource.w > 0.5;
        float age = fract(t * (steam ? 0.22 : 0.115) + iSeed.x);
        float little = iSource.w > 1.1 ? 0.42 : 1.0;
        float rise = steam ? 1.1 * little : 2.7;
        p.y += rise * (age + 0.25 * age * age);
        p.xz += uWind * age * age * (steam ? 0.7 * little : 1.7);
        p.x += (0.05 + age * 0.22) * sin(age * 7.0 + iSeed.y * 20.0);
        p.z += (steam ? 0.35 * little : 0.0) * (iSeed.z - 0.5) + age * 0.2 * cos(age * 6.0 + iSeed.z * 20.0);
        if (steam) p.x += 0.6 * little * (iSeed.y - 0.5);
        size = mix(0.09, steam ? 0.42 : 0.62, pow(age, 0.75)) * (0.8 + iSeed.w * 0.4) * mix(1.0, little, 0.9);
        alpha = smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.4) * (steam ? 0.42 : 0.62);
        ink = (steam ? vec3(0.97, 0.99, 1.0) : mix(vec3(0.80, 0.74, 0.82), vec3(0.95, 0.92, 0.93), age)) * uLight;
    } else {
        float drift = t * 0.06 * (0.4 + iSeed.x) + iSeed.y * 6.28;
        p.x += 2.2 * sin(drift); p.z += 2.2 * cos(drift * 0.8);
        size = iSeed.z * 1.6 + 2.6;
        shape = vec2(1.55, 0.42);
        float close = smoothstep(2.5, 8.0, distance(p, cameraPosition));
        alpha = uMistiness * (0.4 + 0.25 * sin(drift * 3.0)) * close * (iSeed.w * 0.5 + 0.5);
        ink = mix(uMistInk, vec3(1.0), 0.18);
    }
    vUv2 = position.xy;
    vTurn = iSeed.w * 20.0 + t * 0.05;
    vInk = vec4(ink, alpha);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xy += position.xy * size * shape * step(0.004, alpha);
    gl_Position = projectionMatrix * mv;
}`
const PUFF_FRAGMENT = `
varying vec2 vUv2; varying vec4 vInk; varying float vTurn;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 x) {
    vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
    float n = n2(vUv2 * 2.4 + vTurn) * 0.65 + n2(vUv2 * 5.1 - vTurn) * 0.35;
    float d = length(vUv2) + (n - 0.5) * 0.55;
    float a = smoothstep(0.95, 0.25, d);
    if (a < 0.01) discard;
    vec3 ink = vInk.rgb * (0.88 + 0.16 * smoothstep(-0.6, 0.7, vUv2.y + vUv2.x * 0.3) + 0.05 * n);
    gl_FragColor = vec4(ink, a * vInk.a);
}`

const WING_VERTEX = `
${COMMON}
attribute vec4 iAt; attribute vec4 iPose; attribute vec3 iInk;
varying vec3 vInk; varying vec2 vUv2;
void main() {
    // Two wings share the quad: x is out from the body, y along it.
    float flap = iPose.x;
    float side = sign(position.x);
    float out1 = abs(position.x);
    vec3 l = vec3(side * out1 * cos(flap), out1 * sin(flap), position.y * (iPose.z > 0.5 ? 0.34 : 0.8) * (1.0 - 0.3 * out1));
    float c = cos(iPose.y), s = sin(iPose.y);
    vec3 p = iAt.xyz + vec3(l.x * c + l.z * s, l.y, -l.x * s + l.z * c) * iAt.w;
    vInk = iInk * uLight;
    vUv2 = position.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const WING_FRAGMENT = `
varying vec3 vInk; varying vec2 vUv2;
void main() {
    float o = abs(vUv2.x);
    // A broad fore wing and a round hind wing, with a notch between them.
    float edge = min(length(vec2((o - 0.52) * 2.0, (vUv2.y - 0.36) * 1.65 - (o - 0.5) * 0.7)),
        length(vec2((o - 0.36) * 2.7, (vUv2.y + 0.45) * 2.0)));
    if (edge > 1.0 && o > 0.12) discard;
    float dark = 0.6 * smoothstep(0.78, 0.95, edge) + smoothstep(0.12, 0.06, o);
    float spot = smoothstep(0.2, 0.14, distance(vec2(o, vUv2.y), vec2(0.6, 0.3)));
    gl_FragColor = vec4(mix(mix(vInk, vec3(1.0, 0.95, 0.8) * max(vInk.r, 0.3), spot), vInk * 0.25, clamp(dark, 0.0, 1.0)), 1.0);
}`

/** A wing that is a sheet of four corners on each side of the body. */
function wingGeometry(count: number): InstancedBufferGeometry {
    const geometry = new InstancedBufferGeometry()
    const position: number[] = []
    for (const side of [-1, 1]) {
        position.push(0, -1, 0, side, -1, 0, side, 1, 0, 0, 1, 0)
    }
    // A hair off the middle keeps the sign of x for the shader.
    position[0] = -1e-4
    position[9] = -1e-4
    position[12] = 1e-4
    position[21] = 1e-4
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    geometry.setAttribute('iAt', new InstancedBufferAttribute(new Float32Array(count * 4), 4))
    geometry.setAttribute('iPose', new InstancedBufferAttribute(new Float32Array(count * 4), 4))
    geometry.setAttribute('iInk', new InstancedBufferAttribute(new Float32Array(count * 3), 3))
    geometry.instanceCount = count
    return geometry
}

interface Flutter {
    x: number
    y: number
    z: number
    goalX: number
    goalY: number
    goalZ: number
    heading: number
    /** Seconds until it wants to be somewhere else. */
    patience: number
    hurry: number
    phase: number
}

export function createAir(
    detail: number,
    inks: { petal: Color; leaf: Color; leafOther: Color; mist: Color; blown: { value: Vector2 } },
): Air {
    const rng = new Rng('air')
    const group = new Group()
    group.name = 'air'
    const few = detail < 1 ? 0.6 : 1
    const shared = {
        uTimeS: look.uTimeS,
        uWind: look.uWind,
        uBlown: inks.blown,
        uEye: { value: new V3() },
        uLight: { value: new Color(1, 1, 1) },
        uRain: { value: 0 },
        uFalling: { value: new V3() },
        uPetalInk: { value: new Color() },
        uLeafInk: { value: new Color() },
        uLeafInk2: { value: new Color() },
        uNight: { value: 0 },
        uFireflies: { value: 0 },
        uMotes: { value: 0 },
        uMistiness: { value: 0 },
        uMistInk: { value: inks.mist },
    }
    const add = (
        name: string,
        geometry: InstancedBufferGeometry,
        vertexShader: string,
        fragmentShader: string,
        glow = false,
    ): Mesh => {
        const mesh = new Mesh(
            geometry,
            new ShaderMaterial({
                uniforms: shared,
                vertexShader,
                fragmentShader,
                transparent: true,
                depthWrite: false,
                side: DoubleSide,
                blending: glow ? AdditiveBlending : NormalBlending,
            }),
        )
        mesh.name = name
        mesh.frustumCulled = false
        mesh.renderOrder = 10
        group.add(mesh)
        return mesh
    }

    const rainCount = Math.round(850 * few)
    const rain = add('rain', quad(rainCount, { iSeed: [seeds(rng, rainCount), 4] }), RAIN_VERTEX, RAIN_FRAGMENT)
    const splashCount = Math.round(190 * few)
    const splashAt = new Float32Array(splashCount * 4)
    for (let i = 0; i < splashCount; i++) {
        const a = rng.next() * 6.28
        const r = Math.sqrt(rng.next()) * 12
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        splashAt.set([x, Math.max(-0.06, heightAt(x, z)), z, rng.next()], i * 4)
    }
    const splash = add('rain-splash', quad(splashCount, { iSeed: [splashAt, 4] }), SPLASH_VERTEX, SPLASH_FRAGMENT)

    const snow = Math.round(620 * few)
    const petals = Math.round(170 * few)
    const leaves = Math.round(110 * few)
    const flakeCount = snow + petals + leaves
    const flakeKind = new Float32Array(flakeCount)
    flakeKind.fill(1, snow, snow + petals)
    flakeKind.fill(2, snow + petals)
    const flakes = add(
        'flakes',
        quad(flakeCount, { iSeed: [seeds(rng, flakeCount), 4], iKind: [flakeKind, 1] }),
        FLAKE_VERTEX,
        FLAKE_FRAGMENT,
    )

    const glints = add('glints', quad(0, {}), GLINT_VERTEX, GLINT_FRAGMENT, true)
    const puffs = add('puffs', quad(0, {}), PUFF_VERTEX, PUFF_FRAGMENT)

    const steamCount = 7
    const steamAt = new Float32Array(steamCount * 4)
    const steamSeeds = seeds(rng, steamCount)
    for (let i = 0; i < steamCount; i++) {
        steamAt.set([BOWL.x, heightAt(BOWL.x, BOWL.z) + 0.36, BOWL.z, 1.25], i * 4)
        steamSeeds[i * 4] = i / steamCount
    }
    const steam = add(
        'meal-steam',
        quad(steamCount, { iSource: [steamAt, 4], iSeed: [steamSeeds, 4] }),
        PUFF_VERTEX,
        PUFF_FRAGMENT,
    )
    steam.visible = false

    const setLamps: Air['setLamps'] = (lamps, smoke) => {
        const local = new Rng('glints')
        const flies = Math.round(70 * few)
        const motes = Math.round(60 * few)
        const at: number[] = []
        const kind: number[] = []
        for (const lamp of lamps) {
            at.push(lamp.x, lamp.y, lamp.z, lamp.haloM)
            kind.push(0)
        }
        for (let i = 0; i < flies + motes; i++) {
            const isFly = i < flies
            const a = local.next() * 6.28
            const r = isFly ? 5 + local.next() * 9.5 : Math.sqrt(local.next()) * 10
            const x = Math.cos(a) * r
            const z = Math.sin(a) * r
            at.push(x, heightAt(x, z) + (isFly ? local.range(0.5, 1.7) : local.range(0.5, 3.4)), z, isFly ? 0.1 : 0.03)
            kind.push(isFly ? 1 : 2)
        }
        glints.geometry.dispose()
        glints.geometry = quad(kind.length, {
            iAt: [new Float32Array(at), 4],
            iKind: [new Float32Array(kind), 1],
            iSeed: [seeds(local, kind.length), 4],
        })
        const source: number[] = []
        for (const [x, y, z, which] of smoke) {
            for (let i = 0; i < 13; i++) {
                source.push(x, y, z, which)
            }
        }
        for (let i = 0; i < 22; i++) {
            const a = (i / 22) * 6.28 + local.bell() * 0.2
            const r = i % 3 === 0 ? 11 : 18 + local.next() * 5
            source.push(Math.cos(a) * r, i % 3 === 0 ? 0.7 : -0.6 - local.next() * 1.6, Math.sin(a) * r, 2)
        }
        const count = source.length / 4
        const puffSeeds = seeds(local, count)
        for (let i = 0; i < smoke.length * 13; i++) {
            puffSeeds[i * 4] = (i % 13) / 13
        }
        puffs.geometry.dispose()
        puffs.geometry = quad(count, { iSource: [new Float32Array(source), 4], iSeed: [puffSeeds, 4] })
    }

    // Butterflies over the meadow, and far birds over the hills.
    const flutterCount = 9
    const birdCount = 7
    const wingCount = flutterCount + birdCount
    const wings = add('wings', wingGeometry(wingCount), WING_VERTEX, WING_FRAGMENT)
    const wingMaterial = wings.material as ShaderMaterial
    wingMaterial.transparent = false
    wingMaterial.depthWrite = true
    const wingAt = wings.geometry.getAttribute('iAt')
    const wingPose = wings.geometry.getAttribute('iPose')
    const wingInk = wings.geometry.getAttribute('iInk')
    const bright = ['#ffb63d', '#f2f0ff', '#6fb8f0', '#ff8f6b', '#ffe36e']
    const c = new Color()
    const flutters: Flutter[] = []
    for (let i = 0; i < wingCount; i++) {
        const a = rng.next() * 6.28
        const r = rng.range(3, 9)
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        flutters.push({
            x,
            y: 1,
            z,
            goalX: x,
            goalY: 1,
            goalZ: z,
            heading: a,
            patience: rng.next() * 4,
            hurry: 0,
            phase: rng.next() * 6,
        })
        c.set(i < flutterCount ? bright[i % bright.length] : '#4a4560').convertLinearToSRGB()
        wingInk.setXYZ(i, c.r, c.g, c.b)
    }

    let clock = 0
    const choose = (f: Flutter): void => {
        for (let k = 0; k < 6; k++) {
            const a = rng.next() * 6.28
            const r = rng.range(2.5, 11)
            f.goalX = Math.cos(a) * r
            f.goalZ = Math.sin(a) * r
            if (Math.hypot(f.goalX - f.x, f.goalZ - f.z) < 6 && edgeAt(f.goalX, f.goalZ) < -1) {
                break
            }
        }
        f.goalY = Math.max(0, heightAt(f.goalX, f.goalZ)) + rng.range(0.35, 1.5)
        f.patience = rng.range(2, 6)
    }
    const flyAll = (dtS: number, alive: number, day: number): void => {
        clock += dtS
        for (let i = 0; i < flutterCount; i++) {
            const f = flutters[i]
            f.patience -= dtS
            f.hurry = Math.max(0, f.hurry - dtS * 0.7)
            const dx = f.goalX - f.x
            const dz = f.goalZ - f.z
            const d = Math.hypot(dx, dz)
            if (f.patience < 0) {
                choose(f)
            }
            const speed = Math.min(1.1 + f.hurry * 2.4, d * 1.5) * dtS
            const veer = Math.sin(clock * 2.7 + f.phase * 3) * 0.8
            const want = Math.atan2(dx, dz) + veer
            let turn = (want - f.heading) % 6.28318
            turn = turn > Math.PI ? turn - 6.28318 : turn < -Math.PI ? turn + 6.28318 : turn
            f.heading += turn * Math.min(1, dtS * 3.5)
            f.x += Math.sin(f.heading) * speed
            f.z += Math.cos(f.heading) * speed
            f.y += (f.goalY - f.y) * Math.min(1, dtS * (0.9 + f.hurry * 2)) + Math.sin(clock * 7 + f.phase) * 0.12 * dtS
            const size = (i / flutterCount < alive ? 1 : 0) * 0.075 * (0.85 + (i % 3) * 0.14)
            const rest = d < 0.25 && f.hurry <= 0
            wingAt.setXYZW(i, f.x, f.y, f.z, size)
            wingPose.setXYZW(
                i,
                rest ? 1.1 + 0.25 * Math.sin(clock * 1.6 + f.phase) : 0.35 + Math.sin(clock * 21 + f.phase) * 0.95,
                f.heading,
                0,
                0,
            )
        }
        for (let i = 0; i < birdCount; i++) {
            const a = clock * 0.055 + 3.6 + i * 0.055 + 0.03 * Math.sin(i * 7)
            const r = 30 + (i % 3) * 1.6
            const wingIndex = flutterCount + i
            const glide = smoothstep(-0.2, 0.5, Math.sin(clock * 0.5 + i * 0.3))
            wingAt.setXYZW(
                wingIndex,
                Math.cos(a) * r,
                7.5 + Math.sin(clock * 0.3 + i) * 0.5 + (i % 4) * 0.35,
                Math.sin(a) * r,
                day > 0.4 ? 0.5 : 0,
            )
            wingPose.setXYZW(wingIndex, 0.22 + Math.sin(clock * 6.5 + i * 1.7) * 0.5 * glide, -a, 1, 0)
        }
        wingAt.needsUpdate = true
        wingPose.needsUpdate = true
    }

    return {
        group,
        setLamps,
        setSteam: (on) => {
            steam.visible = on
        },
        nearest(x, z, mostM, out) {
            let best = mostM
            for (let i = 0; i < flutterCount; i++) {
                const f = flutters[i]
                const d = wingAt.getW(i) > 0 ? Math.hypot(f.x - x, f.z - z) : Infinity
                if (d < best) {
                    best = d
                    out.set(f.x, f.y, f.z)
                }
            }
            return best < mostM
        },
        startle(x, z) {
            for (let i = 0; i < flutterCount; i++) {
                const f = flutters[i]
                const dx = f.x - x
                const dz = f.z - z
                const d = Math.hypot(dx, dz)
                if (d < 1.7 && f.hurry < 0.3) {
                    f.hurry = 1
                    f.patience = 1.6
                    f.goalX = f.x + (dx / (d || 1)) * 2.6
                    f.goalZ = f.z + (dz / (d || 1)) * 2.6
                    f.goalY = f.y + 1.3
                }
            }
        },
        update(dtS, camera, now) {
            const ring =
                Math.hypot(camera.x - SITE.ring.x, camera.z - SITE.ring.z) < Math.hypot(camera.x, camera.z) * 0.95
            const aimX = ring ? SITE.ring.x : 0
            const aimZ = ring ? SITE.ring.z : 0
            const d = Math.hypot(aimX - camera.x, aimZ - camera.z) || 1
            const ahead = Math.min(6, d) / d
            shared.uEye.value.set(
                camera.x + (aimX - camera.x) * ahead,
                Math.min(camera.y, 4.4),
                camera.z + (aimZ - camera.z) * ahead,
            )
            const day = now.dayLight
            shared.uLight.value
                .setRGB(lerp(0.42, 1, day), lerp(0.5, 0.99, day), lerp(0.8, 0.97, day))
                .multiplyScalar(1 - now.dark * 0.3)
            shared.uRain.value = now.rain
            rain.visible = now.rain > 0.01
            splash.visible = rain.visible
            const s = now.season
            const autumn = smoothstep(0.75, 0.1, Math.abs(s - 2.25))
            const spring = smoothstep(0.55, 0, Math.min(s, 4 - s))
            const dry = 1 - now.rain
            shared.uFalling.value.set(
                now.snow,
                clamp01(Math.max(now.petals, spring * 0.12 * Math.min(2, now.wind))) * dry,
                clamp01(autumn * (0.22 + Math.max(0, now.wind - 0.8) * 0.5)) * dry,
            )
            flakes.visible = shared.uFalling.value.lengthSq() > 1e-4
            shared.uPetalInk.value.copy(inks.petal).convertLinearToSRGB()
            shared.uLeafInk.value.copy(inks.leaf).convertLinearToSRGB()
            shared.uLeafInk2.value.copy(inks.leafOther).convertLinearToSRGB()
            shared.uNight.value = now.night
            const warm = smoothstep(1.4, 0.3, Math.abs(s - 1.1))
            shared.uFireflies.value = smoothstep(0.75, 1, now.night) * (1 - day) * warm * dry * (1 - now.snow)
            shared.uMotes.value = day * now.sun * 0.65 * (1 - now.lying)
            const dawn = smoothstep(1.7, 0.2, Math.abs(now.hour - 6.6)) * 0.35
            shared.uMistiness.value = Math.max(now.haze * 0.62, dawn, 0.12)
            flyAll(dtS, day * dry * clamp01(warm * 1.3) * (1 - now.lying) * (now.wind > 2 ? 0.2 : 1), day * dry)
        },
        dispose() {
            for (const mesh of [rain, splash, flakes, glints, puffs, steam, wings]) {
                mesh.geometry.dispose()
                ;(mesh.material as ShaderMaterial).dispose()
            }
        },
    }
}
