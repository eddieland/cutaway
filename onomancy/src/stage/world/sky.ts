import {
    BackSide,
    BufferAttribute,
    BufferGeometry,
    Color,
    DirectionalLight,
    DoubleSide,
    Fog,
    Group,
    HemisphereLight,
    LinearSRGBColorSpace,
    Mesh,
    SRGBColorSpace,
    ShaderMaterial,
    SphereGeometry,
    Vector3,
} from 'three'

import { clamp01, damp, lerp, smoothstep } from '../core/rng.ts'
import { look } from '../look/look.ts'
import type { WorldUniforms } from './materials.ts'
import { noise2, noise3 } from './mold.ts'
import { SITE } from './terrain.ts'

export const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'mist', 'windy', 'petals'] as const
export type Weather = (typeof WEATHERS)[number]

export interface SkyOrder {
    /** 0 to 24. */
    hour?: number
    /** 0 spring, 1 summer, 2 autumn, 3 winter, back to 4 = spring. Fractions blend. */
    season?: number
    weather?: Weather
    /** Seconds to get there. 0 is at once. */
    blendS?: number
}

/** A color as written, in screen values: the sky is painted, not lit. */
const paint = (hex: string): Color => new Color().setStyle(hex, LinearSRGBColorSpace)

interface Hour {
    at: number
    top: Color
    mid: Color
    low: Color
    cloud: Color
    cloudShade: Color
    sun: Color
    sunPower: number
    over: Color
    under: Color
    fill: number
    rim: Color
    rimPower: number
}
const hour = (
    at: number,
    sky: string,
    clouds: string,
    sun: string,
    sunPower: number,
    fill: string,
    power: number,
    rim: string,
    rimPower: number,
): Hour => {
    const [top, mid, low] = sky.split(' ')
    const [cloud, cloudShade] = clouds.split(' ')
    const [over, under] = fill.split(' ')
    return {
        at,
        top: paint(top),
        mid: paint(mid),
        low: paint(low),
        cloud: paint(cloud),
        cloudShade: paint(cloudShade),
        sun: new Color(sun),
        sunPower,
        over: new Color(over),
        under: new Color(under),
        fill: power,
        rim: new Color(rim),
        rimPower,
    }
}
/** The day, in the order of a paint box: sky top to horizon, clouds, sun, light from above and from the ground, rim. */
const HOURS: readonly Hour[] = [
    hour(0, '#0f1a48 #22356f #41588f', '#54689e #24305f', '#a9c0ff', 1.5, '#6f8ad8 #3f3364', 1.75, '#b4ccff', 0.55),
    hour(4.6, '#1c2560 #46488a #8f7fae', '#8a80b4 #383a72', '#b0b8ff', 0.9, '#8088cf #493a66', 1.7, '#c4c4ff', 0.5),
    hour(5.9, '#5273b4 #d9a0ae #ffce9e', '#ffd0b0 #9a7cae', '#ffa878', 1.7, '#b0a2d8 #7d5066', 1.6, '#ffc9a0', 0.6),
    hour(7.4, '#64a3da #b8d6e6 #ffe7c0', '#fff2da #b7b2d6', '#ffcf94', 3, '#b6c6ee #97684f', 1.55, '#ffdcae', 0.45),
    hour(10, '#4796dd #97cdee #f3f0d8', '#fffaf0 #b4c6e4', '#ffe9c2', 3.5, '#b8d6f6 #9a7850', 1.55, '#ffeccb', 0.35),
    hour(13.5, '#4597dc #98d2ec #e6f1dd', '#ffffff #b4cae8', '#fff1d4', 3.6, '#bcd9f8 #9d8152', 1.6, '#fff0d4', 0.32),
    hour(16.4, '#5b9ed2 #cfd9c4 #ffe0a0', '#fff0cf #b9a9c8', '#ffd08a', 3.6, '#b8bce8 #a3694a', 1.5, '#ffd9a0', 0.5),
    hour(18.6, '#53609f #ec9670 #ffc574', '#ffc08c #8d5c8e', '#ff974e', 2.9, '#a690d2 #8c4a52', 1.65, '#ffb070', 0.7),
    hour(20, '#2b3576 #8a5f9c #e8908a', '#d08a9c #4a3d7a', '#d58aa0', 1.2, '#8f86d6 #6a4570', 2.05, '#d0a4dc', 0.6),
    hour(21.6, '#131f52 #2b3c78 #566697', '#5a6aa2 #29346a', '#a4baff', 1.35, '#6f86d6 #41335f', 1.75, '#b0c6ff', 0.55),
    hour(24, '#0f1a48 #22356f #41588f', '#54689e #24305f', '#a9c0ff', 1.5, '#6f8ad8 #3f3364', 1.75, '#b4ccff', 0.55),
]

interface Climate {
    cloud: number
    /** How much of the sun gets through. */
    sun: number
    /** How much of the sky's color is lost to cloud. */
    veil: number
    /** How dark the cloud is. */
    dark: number
    haze: number
    rain: number
    snow: number
    wind: number
    petals: number
    wet: number
}
const CLIMATES: Record<Weather, Climate> = {
    clear: { cloud: 0.36, sun: 1, veil: 0, dark: 0, haze: 0.1, rain: 0, snow: 0, wind: 0.6, petals: 0, wet: 0 },
    cloudy: {
        cloud: 0.72,
        sun: 0.42,
        veil: 0.6,
        dark: 0.12,
        haze: 0.22,
        rain: 0,
        snow: 0,
        wind: 0.9,
        petals: 0,
        wet: 0,
    },
    rain: {
        cloud: 0.95,
        sun: 0.2,
        veil: 0.85,
        dark: 0.32,
        haze: 0.42,
        rain: 0.7,
        snow: 0,
        wind: 1.1,
        petals: 0,
        wet: 1,
    },
    storm: { cloud: 1, sun: 0.1, veil: 0.95, dark: 0.62, haze: 0.5, rain: 1, snow: 0, wind: 2.9, petals: 0, wet: 1 },
    snow: { cloud: 0.9, sun: 0.4, veil: 0.75, dark: 0.02, haze: 0.45, rain: 0, snow: 1, wind: 0.5, petals: 0, wet: 0 },
    mist: { cloud: 0.6, sun: 0.4, veil: 0.7, dark: 0, haze: 1, rain: 0, snow: 0, wind: 0.25, petals: 0, wet: 0.25 },
    windy: { cloud: 0.5, sun: 0.95, veil: 0.08, dark: 0, haze: 0.1, rain: 0, snow: 0, wind: 2.5, petals: 0.12, wet: 0 },
    petals: { cloud: 0.34, sun: 1, veil: 0, dark: 0, haze: 0.14, rain: 0, snow: 0, wind: 0.85, petals: 1, wet: 0 },
}
const CLIMATE_KEYS = ['cloud', 'sun', 'veil', 'dark', 'haze', 'rain', 'snow', 'wind', 'petals', 'wet'] as const

const four = (...hexes: [string, string, string, string]): Color[] => hexes.map((hex) => new Color(hex))
const fourRaw = (...hexes: [string, string, string, string]): Color[] => hexes.map((hex) => paint(hex))
/** Spring, summer, autumn, winter. */
const SEASONS = {
    uGrassDeep: four('#4c8a38', '#3a7a36', '#7a7632', '#6a7650'),
    uGrassLight: four('#8dc048', '#77ad3c', '#b59c40', '#979d70'),
    uGrassTip: four('#cfe06c', '#b9d055', '#e3bb5c', '#c4bd92'),
    uDirt: four('#b98c5c', '#c49a66', '#a97a4e', '#a08468'),
    uDirtDark: four('#7e5638', '#8a5f3c', '#6e452e', '#665044'),
    uLeafLow: four('#3f7d38', '#23603a', '#a83c22', '#7a5a34'),
    uLeafHigh: four('#a4d058', '#6cab3e', '#f08a2c', '#a88450'),
    uLeafOther: four('#d2dc6a', '#a2bf46', '#f6bd3c', '#b89660'),
    uBlossom: four('#ffc3cf', '#ffd0d6', '#ffe0c8', '#fff0f4'),
}
const SEASON_KEYS = Object.keys(SEASONS) as (keyof typeof SEASONS)[]
const HILL_NEAR = fourRaw('#7fae62', '#5f9a5a', '#c08a4c', '#c3cfdc')
const HILL_FAR = fourRaw('#8fb4c0', '#83abc4', '#b59aa8', '#c2cfe4')

/** 1 when the season is `at`, 0 when it is `width` seasons away or more. */
const near = (season: number, at: number, width: number): number => {
    const d = Math.abs(((season - at + 6) % 4) - 2)
    return smoothstep(width, 0, d)
}

const DOME_VERTEX = `
varying vec3 vDir;
void main() {
    vDir = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = p.xyww;
}`
const SKY_NOISE = `
float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1); p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z);
}`
const DOME_FRAGMENT = `
varying vec3 vDir;
uniform vec3 uTop, uMid, uLow, uMistInk, uCloudLit, uCloudShade, uSunInk, uSunAt, uMoonAt;
uniform float uTimeS, uCloud, uStars, uSunShow, uMoonShow, uDrift, uFlash;
${SKY_NOISE}
float puff(vec3 q) {
    float n = noise(q) * 0.52 + noise(q * 2.1 + 3.1) * 0.27 + noise(q * 4.3 + 1.7) * 0.14 + noise(q * 8.9) * 0.07;
    return n;
}
void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    float brush = noise(vec3(dir.x * 5.0, dir.y * 26.0, dir.z * 5.0)) - 0.5;
    float hb = h + brush * 0.035;
    vec3 sky = mix(uLow, uMid, smoothstep(-0.02, 0.26, hb));
    sky = mix(sky, uTop, smoothstep(0.16, 0.85, hb));
    float sunward = max(dot(dir, uSunAt), 0.0);
    sky += uSunInk * (pow(sunward, 5.0) * 0.16 + pow(sunward, 40.0) * 0.28) * uSunShow;
    float disc = dot(dir, uSunAt) + brush * 0.0006;
    sky = mix(sky, vec3(1.0, 0.97, 0.86), smoothstep(0.99885, 0.99915, disc) * uSunShow);
    // Stars, each with its own patience.
    vec3 cellAt = dir * 74.0;
    vec3 id = floor(cellAt);
    float roll = hash(id);
    float star = step(0.965, roll) * smoothstep(0.32, 0.0, length(fract(cellAt) - 0.5 - (vec3(hash(id + 3.0), hash(id + 5.0), hash(id + 9.0)) - 0.5) * 0.3));
    sky += vec3(0.95, 0.93, 1.0) * star * uStars * smoothstep(0.0, 0.2, h) * (0.55 + 0.45 * sin(uTimeS * (1.0 + roll * 3.0) + roll * 90.0));
    // A moon with a bite out of it.
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonAt));
    vec3 my = cross(uMoonAt, mx);
    vec2 mp = vec2(dot(dir, mx), dot(dir, my)) / 0.062;
    float front = step(0.0, dot(dir, uMoonAt));
    float full = smoothstep(1.0, 0.94, length(mp)) * front;
    float bite = smoothstep(0.92, 1.0, length(mp - vec2(0.46, 0.22)));
    float seas = noise(vec3(mp * 2.3, 4.0));
    float glowing = exp(-dot(mp, mp) * 0.10) * 0.30 * front;
    sky += vec3(0.62, 0.72, 1.0) * glowing * uMoonShow;
    sky = mix(sky, vec3(1.0, 0.97, 0.88) * (0.84 + 0.2 * seas), full * mix(0.10, 1.0, bite) * uMoonShow);
    // Clouds with fat tops and flat feet, lit from the sun's side.
    vec3 q = vec3(dir.x, dir.y * 2.5, dir.z) * 2.7;
    q.xz += vec2(uDrift, uDrift * 0.25);
    q += (noise(q * 1.4) - 0.5) * 0.7;
    float d = puff(q);
    float lit = puff(q + vec3(uSunAt.x, 0.9, uSunAt.z) * 0.32);
    float cover = mix(0.66, 0.30, uCloud) + abs(h - 0.22) * mix(0.42, 0.05, uCloud);
    float body = smoothstep(cover, cover + 0.075, d);
    float bright = saturate(0.5 + (d - lit) * 3.4 + (d - cover) * 0.5);
    bright = mix(floor(bright * 5.0 + 0.5) / 5.0, bright, 0.55);
    vec3 cloud = mix(uCloudShade, uCloudLit, bright) + uSunInk * pow(sunward, 6.0) * 0.18 * uSunShow;
    sky = mix(sky, cloud, body * smoothstep(-0.02, 0.10, h) * mix(0.88, 1.0, uCloud));
    sky += uFlash * vec3(0.5, 0.52, 0.7) * (0.4 + d);
    sky = mix(uMistInk, sky, smoothstep(-0.03, 0.075, hb));
    gl_FragColor = vec4(sky + (hash(dir * 900.0) - 0.5) / 255.0, 1.0);
}`

const HILL_VERTEX = `
attribute vec3 aHill;
varying vec3 vHill;
varying vec3 vAt;
void main() {
    vHill = aHill;
    vAt = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const HILL_FRAGMENT = `
varying vec3 vHill;
varying vec3 vAt;
uniform vec3 uHillNear, uHillFar, uMistInk;
uniform float uHaze, uSnowy;
${SKY_NOISE}
void main() {
    // vHill: layer 0 to 1, meters below the ridge, how wooded.
    float below = vHill.y;
    vec2 p = vec2(atan(vAt.z, vAt.x) * 30.0, below);
    float dab = noise(vec3(p.x * 1.1, p.y * 2.6 + p.x * 0.3, vHill.x * 9.0));
    float field = noise(vec3(p.x * 0.42, p.y * 0.35, vHill.x * 5.0));
    vec3 c = mix(uHillNear, uHillFar, smoothstep(0.0, 0.95, vHill.x));
    c *= 0.90 + 0.12 * floor(dab * 4.0) / 3.0 + 0.10 * field;
    float wood = smoothstep(1.7, 0.3, below + (dab - 0.5) * 1.8) * vHill.z;
    c = mix(c, c * vec3(0.66, 0.76, 0.84), wood * (1.0 - uSnowy * 0.4));
    c += 0.06 * smoothstep(0.7, 0.0, below) * (1.0 - vHill.z * 0.6);
    float sink = 3.2 + vHill.x * 9.0;
    float mist = smoothstep(0.0, sink, below + (noise(vec3(p.x * 0.8, p.y * 0.5, 3.0)) - 0.5) * sink * 0.5);
    mist = max(mist, 0.10 + vHill.x * 0.34);
    c = mix(c, uMistInk, saturate(mist + uHaze * (0.62 + vHill.x * 0.7)));
    gl_FragColor = vec4(c, 1.0);
}`

/** Ridges round the ranch, one behind the other, with woods along them. */
function hillGeometry(detail: number): BufferGeometry {
    const layers = [
        { r: 33, top: -3.4, rise: 2.6, wood: 1.1 },
        { r: 45, top: -1.2, rise: 3.4, wood: 1.2 },
        { r: 62, top: 2, rise: 4.6, wood: 1.3 },
        { r: 88, top: 5.6, rise: 7.5, wood: 1.2 },
        { r: 125, top: 9.5, rise: 15, wood: 0 },
    ]
    const n = detail < 1 ? 200 : 340
    const position: number[] = []
    const hill: number[] = []
    const index: number[] = []
    layers.forEach((layer, k) => {
        const base = position.length / 3
        for (let i = 0; i <= n; i++) {
            const a = ((i % n) / n) * Math.PI * 2
            const x = Math.cos(a)
            const z = Math.sin(a)
            const big = noise3(x * 1.9 + k * 7, z * 1.9, k * 3.3)
            const small = noise3(x * 7 + k * 5, z * 7, k)
            let top = layer.top + layer.rise * (big * 1.5 - 0.62 + (small - 0.5) * 0.28)
            // The last range is mountains.
            if (k === 4) {
                top += Math.abs(noise3(x * 5, z * 5, 9) - 0.5) * -9 + small * 3
            }
            const wooded = smoothstep(0.42, 0.62, noise3(x * 4 + k * 3, z * 4, 5)) * (layer.wood > 0 ? 1 : 0)
            // Round crowns side by side, seven steps to each.
            const crown = i / 7 + noise2(i * 0.11, k + 2) * 0.6
            const crowns = Math.sqrt(Math.sin((crown % 1) * Math.PI)) * (0.45 + noise2(Math.floor(crown) * 3.7, k + 4))
            top += wooded * layer.wood * (0.45 + crowns * 0.75)
            position.push(x * layer.r, top, z * layer.r, x * layer.r, top - 24, z * layer.r)
            hill.push(k / 4, 0, wooded, k / 4, 24, wooded)
            if (i < n) {
                const o = base + i * 2
                index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
            }
        }
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('aHill', new BufferAttribute(new Float32Array(hill), 3))
    geometry.setIndex(index)
    return geometry
}

export interface Sky {
    group: Group
    fog: Fog
    sun: DirectionalLight
    /** The weather as it is now, for whatever falls, drifts or glows. */
    now: Climate & { hour: number; season: number; night: number; dayLight: number; lying: number }
    order: (order: SkyOrder) => void
    update: (dtS: number, camera: Vector3) => void
    dispose: () => void
}

export function createSky(world: WorldUniforms, detail: number): Sky {
    const group = new Group()
    group.name = 'sky'
    const uniforms = {
        uTimeS: look.uTimeS,
        uTop: { value: new Color() },
        uMid: { value: new Color() },
        uLow: { value: new Color() },
        uMistInk: { value: world.uMist.value },
        uCloudLit: { value: new Color() },
        uCloudShade: { value: new Color() },
        uSunInk: { value: new Color() },
        uSunAt: { value: new Vector3(0, 1, 0) },
        uMoonAt: { value: new Vector3(0.34, 0.27, -0.9).normalize() },
        uCloud: { value: 0 },
        uStars: { value: 0 },
        uSunShow: { value: 1 },
        uMoonShow: { value: 0 },
        uDrift: { value: 0 },
        uFlash: { value: 0 },
        uHillNear: { value: new Color() },
        uHillFar: { value: new Color() },
        uHaze: { value: 0 },
        uSnowy: { value: 0 },
    }
    const dome = new Mesh(
        new SphereGeometry(1, 24, 14),
        new ShaderMaterial({
            uniforms,
            vertexShader: DOME_VERTEX,
            fragmentShader: DOME_FRAGMENT.replaceAll('saturate(', 'clamp01('),
            side: BackSide,
            depthWrite: false,
        }),
    )
    dome.material.fragmentShader = `float clamp01(float x) { return clamp(x, 0.0, 1.0); }\n${dome.material.fragmentShader}`
    dome.name = 'sky-dome'
    dome.frustumCulled = false
    // Drawn after everything solid, so that covered sky costs nothing.
    dome.renderOrder = 5
    const hills = new Mesh(
        hillGeometry(detail),
        new ShaderMaterial({
            uniforms,
            vertexShader: HILL_VERTEX,
            fragmentShader: `float clamp01(float x) { return clamp(x, 0.0, 1.0); }\n${HILL_FRAGMENT.replaceAll('saturate(', 'clamp01(')}`,
            side: DoubleSide,
        }),
    )
    hills.name = 'far-hills'
    hills.frustumCulled = false
    hills.renderOrder = 4
    const hemi = new HemisphereLight('#ffffff', '#ffffff', 1)
    hemi.name = 'sky-light'
    const sun = new DirectionalLight('#ffffff', 1)
    sun.name = 'sun'
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(detail < 1 ? 1536 : 2048)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 70
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.035
    sun.shadow.radius = 2.4
    sun.target.name = 'sun-target'
    group.add(dome, hills, hemi, sun, sun.target)
    const fog = new Fog('#ffffff', 20, 120)

    const start = CLIMATES.clear
    const now: Sky['now'] = { ...start, hour: 9, season: 0.3, night: 0, dayLight: 1, lying: 0 }
    const from: Climate = { ...start }
    let to: Climate = { ...start }
    let fromHour = 9
    let hourGo = 0
    let fromSeason = 0.3
    let seasonGo = 0
    let blend = 1
    let blendS = 0
    let gustS = 0
    let flashS = -1
    let nextFlashS = 3
    let strikes = 0
    let atRing = false
    let fill = 1
    const wind = look.uWind.value
    const a = new Color()
    const veil = new Color()
    const mixed = { top: new Color(), mid: new Color(), low: new Color(), hill: new Color() }

    const order = (wish: SkyOrder): void => {
        for (const key of CLIMATE_KEYS) {
            from[key] = now[key]
        }
        to = wish.weather ? CLIMATES[wish.weather] : to
        fromHour = now.hour
        fromSeason = now.season
        hourGo = wish.hour === undefined ? 0 : ((((wish.hour - now.hour) % 24) + 36) % 24) - 12
        seasonGo = wish.season === undefined ? 0 : ((((wish.season - now.season) % 4) + 6) % 4) - 2
        blendS = wish.blendS ?? 2
        blend = blendS <= 0 ? 1 : 0
        if (blend === 1) {
            settle()
        }
    }

    const settle = (): void => {
        const k = blend * blend * (3 - 2 * blend)
        for (const key of CLIMATE_KEYS) {
            now[key] = lerp(from[key], to[key], k)
        }
        now.hour = (fromHour + hourGo * k + 24) % 24
        now.season = (fromSeason + seasonGo * k + 4) % 4
        paintAll()
    }

    /** Turns hour, season and climate into light and color. */
    const paintAll = (): void => {
        const { season } = now
        let i = 0
        while (HOURS[i + 1].at < now.hour) {
            i++
        }
        const h0 = HOURS[i]
        const h1 = HOURS[i + 1]
        const t = clamp01((now.hour - h0.at) / (h1.at - h0.at))
        const day = smoothstep(4.8, 7.2, now.hour) * smoothstep(20.8, 18.4, now.hour)
        const night = 1 - smoothstep(5.2, 6.7, now.hour) * smoothstep(19.7, 17.8, now.hour)
        now.dayLight = day
        now.night = Math.max(night, now.dark * 0.8, now.haze * 0.35 * now.veil)
        // Cloud takes the color out of the sky and leaves slate and lavender.
        const lum = lerp(0.3, 1, day)
        mixed.top.lerpColors(h0.top, h1.top, t)
        mixed.mid.lerpColors(h0.mid, h1.mid, t)
        mixed.low.lerpColors(h0.low, h1.low, t)
        const shade = lum * (1 - now.dark * 0.5)
        veil.setRGB(0.6 * shade, 0.68 * shade, 0.8 * shade)
        uniforms.uTop.value.lerpColors(mixed.top, veil, now.veil * 0.85)
        veil.setRGB(0.76 * shade, 0.81 * shade, 0.86 * shade)
        uniforms.uMid.value.lerpColors(mixed.mid, veil, now.veil * 0.8)
        veil.setRGB(0.88 * shade, 0.88 * shade, 0.87 * shade)
        uniforms.uLow.value.lerpColors(mixed.low, veil, now.veil * 0.7)
        uniforms.uCloudLit.value.lerpColors(h0.cloud, h1.cloud, t).lerp(veil, now.veil * 0.6)
        veil.setRGB(0.52 * shade, 0.57 * shade, 0.71 * shade)
        uniforms.uCloudShade.value.lerpColors(h0.cloudShade, h1.cloudShade, t).lerp(veil, now.veil * 0.75)
        world.uMist.value.lerpColors(uniforms.uLow.value, uniforms.uMid.value, 0.42)
        fog.color.setRGB(world.uMist.value.r, world.uMist.value.g, world.uMist.value.b, SRGBColorSpace)
        fog.near = lerp(24, 7, now.haze)
        fog.far = lerp(170, 66, now.haze ** 0.7)

        // The sun crosses the front of the ranch, so that faces are lit; at night the moon takes the same lamp.
        const isSun = now.hour > 5.2 && now.hour < 20.2
        const along = clamp01((now.hour - 5.2) / 15)
        const to3 = look.uSunDir.value
        if (isSun) {
            to3.set(Math.cos(along * Math.PI) * 0.95, 0.3 + 0.78 * Math.sin(along * Math.PI), 0.46).normalize()
        } else {
            to3.set(-0.46, 0.8, 0.34).normalize()
        }
        const change = isSun
            ? smoothstep(5.2, 5.9, now.hour) * smoothstep(20.2, 19.5, now.hour)
            : now.hour > 12
              ? smoothstep(20.2, 21, now.hour)
              : smoothstep(5.2, 4.5, now.hour)
        sun.color.lerpColors(h0.sun, h1.sun, t)
        sun.intensity = lerp(h0.sunPower, h1.sunPower, t) * change * now.sun
        uniforms.uSunInk.value.copy(sun.color).convertLinearToSRGB()
        uniforms.uSunAt.value
            .set(Math.cos(along * Math.PI) * 1.1, 0.06 + 0.8 * Math.sin(along * Math.PI), -0.7)
            .normalize()
        uniforms.uSunShow.value = day * (1 - now.veil)
        uniforms.uMoonShow.value = night * (1 - now.veil * 0.9)
        uniforms.uStars.value = night * night * (1 - now.veil)
        uniforms.uCloud.value = now.cloud

        const lost = 1 - now.sun
        a.setRGB(0.6, 0.68, 0.86)
        hemi.color.lerpColors(h0.over, h1.over, t).lerp(a, now.veil * 0.35)
        hemi.groundColor.lerpColors(h0.under, h1.under, t)
        fill = lerp(h0.fill, h1.fill, t) * (1 + lost * lerp(0.15, 0.95, day)) * (1 - now.dark * 0.3)
        look.uRim.value.lerpColors(h0.rim, h1.rim, t)
        look.uRimStrength.value = lerp(h0.rimPower, h1.rimPower, t) * (1 - now.veil * 0.4)

        // The season.
        const s0 = Math.floor(season) % 4
        const s1 = (s0 + 1) % 4
        const f = season - Math.floor(season)
        for (const key of SEASON_KEYS) {
            world[key].value.lerpColors(SEASONS[key][s0], SEASONS[key][s1], f)
        }
        const deep = near(season, 3.05, 0.85)
        now.lying = Math.max(clamp01(deep * 1.25 - 0.2) * 0.92, now.snow * 0.97) * (1 - now.rain * 0.55)
        look.uSnow.value = now.lying
        look.uWet.value = now.wet * (1 - now.lying * 0.7)
        world.uIce.value = clamp01(deep * 1.3 - 0.25)
        world.uLeaves.value = clamp01(1 - near(season, 3.1, 1) * 1.35)
        world.uBloom.value = near(season, 0.05, 0.85)
        world.uPetals.value = Math.max(world.uBloom.value * 0.75, now.petals * 0.9) * (1 - now.lying)
        world.uLitter.value = near(season, 2.35, 1)
        world.uFlowers.value.set(
            near(season, 0.2, 1.1),
            near(season, 1.1, 1),
            near(season, 2, 0.95),
            near(season, 3.6, 0.7),
        )
        world.uGrassHigh.value = 1.05 - near(season, 3, 1.2) * 0.4
        world.uNight.value = now.night
        a.setRGB(1, 0.47, 0.13)
        world.uLamp.value.copy(a).multiplyScalar(now.night * 2.1)
        a.copy(uniforms.uMid.value).convertSRGBToLinear()
        world.uSkyLight.value.copy(a).multiplyScalar(0.8)
        world.uRain.value = now.rain

        // The hills take the light of the hour.
        const dim = lerp(0.34, 1, day) * (1 - now.dark * 0.4)
        mixed.hill.lerpColors(HILL_NEAR[s0], HILL_NEAR[s1], f)
        a.setRGB(0.8, 0.86, 0.94)
        mixed.hill.lerp(a, now.lying * 0.75)
        uniforms.uHillNear.value.copy(mixed.hill).multiplyScalar(dim).lerp(uniforms.uLow.value, 0.12)
        mixed.hill.lerpColors(HILL_FAR[s0], HILL_FAR[s1], f)
        uniforms.uHillFar.value.copy(mixed.hill).multiplyScalar(dim).lerp(uniforms.uMid.value, 0.45)
        uniforms.uHaze.value = now.haze * 0.85
        uniforms.uSnowy.value = now.lying
    }

    const update = (dtS: number, camera: Vector3): void => {
        if (blend < 1) {
            blend = Math.min(1, blend + dtS / Math.max(blendS, 1e-3))
            settle()
        }
        // The wind never holds still.
        gustS += dtS
        const gust = 0.75 + 0.35 * Math.sin(gustS * 0.31) + 0.2 * Math.sin(gustS * 0.83 + 2)
        const swing = 0.4 + 0.35 * Math.sin(gustS * 0.07)
        wind.x = damp(wind.x, Math.cos(swing) * now.wind * gust, 1.2, dtS)
        wind.y = damp(wind.y, Math.sin(swing) * now.wind * gust, 1.2, dtS)
        world.uBlown.value.addScaledVector(wind, dtS)
        uniforms.uDrift.value -= dtS * (0.006 + 0.012 * now.wind)
        // Lightning: a double blink, at uneven intervals.
        let flash = 0
        if (now.dark > 0.4) {
            nextFlashS -= dtS
            if (nextFlashS <= 0) {
                flashS = 0
                strikes++
                nextFlashS = 4 + noise2(strikes * 7.3, 1.5) * 9
            }
        }
        if (flashS >= 0) {
            flashS += dtS
            flash = Math.max(0, 1 - flashS * 7) + Math.max(0, 0.8 - Math.abs(flashS - 0.24) * 9)
            if (flashS > 0.6) {
                flashS = -1
            }
        }
        uniforms.uFlash.value = flash
        world.uSkyLight.value
            .copy(uniforms.uMid.value)
            .convertSRGBToLinear()
            .multiplyScalar(0.8 + flash * 1.5)
        hemi.intensity = fill + flash * 2.6
        // Shadows follow the middle, or the sparring ring when the camera is there.
        const toRing = Math.hypot(camera.x - SITE.ring.x, camera.z - SITE.ring.z)
        const toMiddle = Math.hypot(camera.x, camera.z)
        atRing = toRing < toMiddle * (atRing ? 1.15 : 0.95) && toRing < 16
        const reach = atRing ? 9 : 16.5
        const shadowCamera = sun.shadow.camera
        if (shadowCamera.right !== reach) {
            shadowCamera.left = -reach
            shadowCamera.right = reach
            shadowCamera.bottom = -reach
            shadowCamera.top = reach
            shadowCamera.updateProjectionMatrix()
        }
        sun.target.position.set(atRing ? SITE.ring.x : 0, 0, atRing ? SITE.ring.z : -0.6)
        sun.position.copy(look.uSunDir.value).multiplyScalar(36).add(sun.target.position)
    }
    order({ hour: 9, season: 0.3, weather: 'clear', blendS: 0 })
    wind.set(now.wind, now.wind * 0.4)
    return {
        group,
        fog,
        sun,
        now,
        order,
        update,
        dispose: () => {
            dome.geometry.dispose()
            dome.material.dispose()
            hills.geometry.dispose()
            hills.material.dispose()
            sun.shadow.map?.dispose()
        },
    }
}
