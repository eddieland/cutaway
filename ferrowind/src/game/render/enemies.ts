// Enemies on screen: every body in world.enemies, how it takes a hit and how it dies.
//
// Phase 1 has one kind, the practice Target: a black faceted gem that hovers inside two gyroscope rings, with a chalk
// lamp for a crown. The lamp is the crit zone made visible: it covers exactly the top quarter of the hit capsule, and
// its pupil follows whoever the drone is facing. The outer ring carries twelve pips that count its health down.
//
// Everything a shot does to it is drawn here except sparks (fx.ts): a white flash and a scale punch on every hit, a
// shove and a rock back along the shot, rings knocked off their axes and spun up, seams that heat as health falls.
// Death is the reward: the body is gone in one frame, replaced by a flash, a ring of light punched out across the
// shot, a dozen plates thrown along it that clatter off the room and cool from gold to black, and the two rings
// tumbling free until they hit something and break.
//
// Structure: a slot per world.enemies entry holds the feedback springs every kind shares. A KindView per enemy kind
// owns that kind's instanced meshes and poses them; `views` is the table later kinds (Stoker, Warden, Bellows, Mote)
// join. Plates, flashes and ground shadows are pools shared by all kinds. Five draw calls at most, three at rest.
//
// Presentation only: nothing here writes to the simulation or draws from world.rng, and nothing allocates per frame.

import * as THREE from 'three'

import { makeTrace, traceRay } from '../../sim/collide.ts'
import type { CollisionWorld } from '../../sim/collide.ts'
import { angleDelta, rngMake, rngNext, saturate, v3 } from '../../sim/math.ts'
import { ENEMY_TARGET, WEAPON_KICKSHOT, WEAPON_LANCE, WEAPON_STITCH, WEAPON_THUMPER } from '../../sim/types.ts'
import type { Enemy, SimEvent } from '../../sim/types.ts'
import type { Frame, Game, System } from '../api.ts'

const TAU = Math.PI * 2

// ---- palette and light: docs/ART.md ------------------------------------------------------------------------------

const SHELL = 0x15141a
const CHALK = 0xf2e9d0
const GOLD = 0xffd24a
const HORIZON_SUN = 0xffd3a0
const HORIZON_AWAY = 0xc6b6cc
const SUN_LIGHT = 0xffb877
const FOG_COOL = 0x8fa8cc
const FOG_SUN = 0xffc596
const BLOB = 0x1b2740
// Toward the sun. The level's own light wins when the scene has one (see findSun).
const SUN_X = -0.611
const SUN_Y = 0.309
const SUN_Z = -0.729

// ---- feedback tuning: docs/FEEL.md 4.3 ("white flash 60 ms, flinch 150 ms, knockback along the shot") ---------------

const MAX_DT_S = 0.1
const FLASH_S = 0.06
// Just under the bloom threshold. A whole body above it floods the screen at close range (the bloom adds about as
// much again over a large area), and a flash that hides the target is the opposite of feedback.
const FLASH_POWER = 0.92
const FLASH_HOLD_S = 0.03 // full white this long, then it falls: at 60 Hz a heavy hit owns at least two frames
// One Stitch round is a tick on the body, a Kickshot blast or a Lance bolt is the full white: the flash is scaled by
// the damage that landed on the body in one frame, and a light hit gets no hold.
const FLASH_GAIN_MIN = 0.35
const FLASH_GAIN_FROM_DAMAGE = 10
const FLASH_GAIN_DAMAGE_SPAN = 50
const FLASH_HOLD_FROM_DAMAGE = 40
const PUNCH_BASE = 0.06 // share of scale a hit adds at the peak, plus PUNCH_PER_DAMAGE a point
const PUNCH_PER_DAMAGE = 0.004
const PUNCH_MAX = 0.32
const SHOVE_BASE_M = 0.035 // the visual kick on top of the simulated knockback
const SHOVE_PER_DAMAGE_M = 0.003
const SHOVE_MAX_M = 0.26
const SHOVE_LEAN_RAD_PER_M = 1.9 // the head rocks back as the body is shoved
const VEL_LEAN_RAD_PER_MPS = 0.05 // and it banks into its own drift, like anything that flies on thrust
const LEAN_MAX_RAD = 0.6
const WOBBLE_BASE_RAD = 0.12 // rings are knocked off their axes and ring for most of a second
const WOBBLE_PER_DAMAGE_RAD = 0.006
const WOBBLE_MAX_RAD = 0.7
const SPIN_PER_HIT = 3.2 // rad/s added to the rings by a hit: sustained fire whips them up
const SPIN_MAX = 16
const SPIN_DECAY_PER_S = 1.6
const SPAWN_S = 0.24
const SPAWN_SPIN = 10

// ---- debris ---------------------------------------------------------------------------------------------------------

const SHARD_MAX = 128
const POP_MAX = 24
const SLOT_MAX = 64
const DEBRIS_GRAVITY = 18 // a little under the game's 20: plates hang for a beat at the top of the arc
const SHARD_BOUNCE = 0.42
const SHARD_SKID = 0.72 // speed kept along the surface on a bounce
const SHARD_REST_MPS = 1.1
const SHARD_LIFE_S = 1.5
const SHARD_LIFE_SPREAD_S = 0.7
const SHARD_SHRINK_S = 0.3
const SHARD_COOL_S = 0.5 // ART: hot things cool white, gold, dull red, dark
const SHARD_WHITE_S = 0.05 // every plate leaves white hot: the emissive pop
const SHARD_SKIN_M = 0.03
const DEATH_POP_POWER = 1.3 // additive, over the bloom threshold only at the rim of the shell
const DEATH_CORE_POWER = 1.8

/**
 * How a kill throws the body, by weapon: speed along the shot, random spread, lift, in meters per second. `size`
 * scales the flash and the ring of light, so a kill is as loud as the weapon that made it.
 */
type Throw = { along: number; spread: number; up: number; size: number }
const THROW_DEFAULT: Throw = { along: 5, spread: 3.2, up: 2.2, size: 0.8 }
const THROWS: Throw[] = []
THROWS[WEAPON_STITCH] = { along: 5.5, spread: 3.4, up: 2.2, size: 0.5 } // stitched apart: a loose handful
THROWS[WEAPON_KICKSHOT] = { along: 10.5, spread: 4.6, up: 2.6, size: 0.8 } // blown backward in a cone
THROWS[WEAPON_THUMPER] = { along: 6.5, spread: 7.5, up: 4.8, size: 0.9 } // a blast: every way at once, and up
THROWS[WEAPON_LANCE] = { along: 18, spread: 2.2, up: 1.0, size: 1.0 } // skewered: one long streak down the beam

// ---- springs: exact steps, so a hit looks the same at 60 and at 240 Hz ----------------------------------------------

/** An underdamped spring to zero. `gain` is the velocity impulse whose first peak is exactly 1. */
type Bounce = { a: number; wd: number; w2: number; gain: number }

function makeBounce(hz: number, damping: number): Bounce {
    const w0 = TAU * hz
    const a = damping * w0
    const wd = w0 * Math.sqrt(1 - damping * damping)
    const peakS = Math.atan2(wd, a) / wd
    return { a, wd, w2: w0 * w0, gain: wd / (Math.exp(-a * peakS) * Math.sin(wd * peakS)) }
}

const PUNCH = makeBounce(6, 0.5) // peaks at 32 ms, home by 96 ms with one small dip under
const SHOVE = makeBounce(3.4, 0.5) // peaks at 57 ms, home at 170 ms
const WOBBLE = makeBounce(2.6, 0.2) // four visible swings

/** Steps the spring at index i of (x, v), given e = e^(-a dt), c = cos(wd dt), s = sin(wd dt). */
function stepBounce(x: Float32Array, v: Float32Array, i: number, b: Bounce, e: number, c: number, s: number): void {
    const y = x[i]
    const w = v[i]
    x[i] = e * (y * c + ((w + b.a * y) / b.wd) * s)
    v[i] = e * (w * c - ((b.a * w + b.w2 * y) / b.wd) * s)
}

/** Overshoots by a tenth and settles: something snapping into place. 0 before, 1 after. */
function easeOutBack(t: number): number {
    if (t <= 0) return 0
    if (t >= 1) return 1
    const u = t - 1
    return 1 + 2.70158 * u * u * u + 1.70158 * u * u
}

// ---- geometry: flat facets, built once ------------------------------------------------------------------------------

// Vertex data beyond position and normal:
//   aEdge  meters to each real edge of the face, so the fragment shader can draw seams of constant width
//   aInfo  role, flag, u, v. Roles: 0 shell, 1 lamp, 2 lamp cap, 3 ring face, 4 nozzle
const ROLE_SHELL = 0
const ROLE_LAMP = 1
const ROLE_CAP = 2
const ROLE_RING = 3
const ROLE_NOZZLE = 4
const EDGE_NONE = 0
const EDGE_SEAMS = 1
const EDGE_SOLID = 2 // the whole face counts as edge: a plate's thin sides
const EDGE_RAILS = 3 // a quad whose first and third sides are edges: a band with no rungs across it
const NO_EDGE = 10

type P3 = [number, number, number]
type Soup = { pos: number[]; nor: number[]; edge: number[]; info: number[] }

const makeSoup = (): Soup => ({ pos: [], nor: [], edge: [], info: [] })

function altitude(a: P3, b: P3, c: P3): number {
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = c[0] - a[0]
    const vy = c[1] - a[1]
    const vz = c[2] - a[2]
    const cx = uy * vz - uz * vy
    const cy = uz * vx - ux * vz
    const cz = ux * vy - uy * vx
    const base = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])
    return base > 1e-9 ? Math.hypot(cx, cy, cz) / base : 0
}

/** Adds a flat convex face of three or four corners, wound to face away from the point `inside`. */
function addFace(
    g: Soup,
    corners: P3[],
    inside: P3,
    role: number,
    edges: number,
    flag = 0,
    uvs: [number, number][] | null = null,
): void {
    let pts = corners
    let uv = uvs
    const a = pts[0]
    const b = pts[1]
    const c = pts[2]
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    const len = Math.hypot(nx, ny, nz)
    nx /= len
    ny /= len
    nz /= len
    if (nx * (a[0] - inside[0]) + ny * (a[1] - inside[1]) + nz * (a[2] - inside[2]) < 0) {
        pts = corners.slice().reverse()
        uv = uvs ? uvs.slice().reverse() : null
        nx = -nx
        ny = -ny
        nz = -nz
    }
    const last = pts.length - 2
    for (let k = 1; k <= last; k++) {
        const tri = [pts[0], pts[k], pts[k + 1]]
        const idx = [0, k, k + 1]
        // Component j is the distance to the edge opposite corner j. The fan's inner diagonals are not edges.
        const real = [edges === EDGE_SEAMS, edges === EDGE_SEAMS && k === last, edges === EDGE_SEAMS && k === 1]
        const heights = [
            altitude(tri[0], tri[1], tri[2]),
            altitude(tri[1], tri[2], tri[0]),
            altitude(tri[2], tri[0], tri[1]),
        ]
        for (let j = 0; j < 3; j++) {
            g.pos.push(tri[j][0], tri[j][1], tri[j][2])
            g.nor.push(nx, ny, nz)
            if (edges === EDGE_RAILS) {
                // Each corner carries its distance to both rails, so both lines are known across the whole quad:
                // a fan triangle alone knows only the rail it touches, and the other would be drawn notched.
                g.edge.push(altitude(tri[j], pts[0], pts[1]), altitude(tri[j], pts[2], pts[3]), NO_EDGE)
            } else {
                for (let m = 0; m < 3; m++) {
                    if (edges === EDGE_SOLID) g.edge.push(0)
                    else g.edge.push(real[m] ? (m === j ? heights[j] : 0) : NO_EDGE)
                }
            }
            const t = uv ? uv[idx[j]] : null
            g.info.push(role, flag, t ? t[0] : 0, t ? t[1] : 0)
        }
    }
}

function soupGeometry(g: Soup, offsetY: number): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(g.pos)
    for (let i = 1; i < pos.length; i += 3) pos[i] += offsetY
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.nor), 3))
    geo.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(g.edge), 3))
    geo.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(g.info), 4))
    return geo
}

/** Per-instance shader data: iFx (flash, crit, heat, health) and iAux (part, phase, sun). */
type InstanceData = {
    fx: Float32Array
    aux: Float32Array
    fxAttr: THREE.InstancedBufferAttribute
    auxAttr: THREE.InstancedBufferAttribute
}

function addInstanceData(geo: THREE.BufferGeometry, count: number): InstanceData {
    const fx = new Float32Array(count * 4)
    const aux = new Float32Array(count * 3)
    const fxAttr = new THREE.InstancedBufferAttribute(fx, 4)
    const auxAttr = new THREE.InstancedBufferAttribute(aux, 3)
    fxAttr.setUsage(THREE.DynamicDrawUsage)
    auxAttr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('iFx', fxAttr)
    geo.setAttribute('iAux', auxAttr)
    return { fx, aux, fxAttr, auxAttr }
}

// The Target's hit capsule is a sphere: radius 0.5, center 0.5 above `pos`. Its crit zone is everything above 0.75.
const TARGET_CENTER_Y = 0.5
const TARGET_SIDES = 8
const TARGET_RING_SEGMENTS = 12
const SHOCK_RING_SEGMENTS = 32
// Radius and height above `pos`, bottom to top, then the role of the band that ends at each point. The lamp starts
// at 0.745: what glows is what crits.
const TARGET_PROFILE: [number, number, number][] = [
    [0.0, 0.02, ROLE_SHELL],
    [0.1, 0.02, ROLE_NOZZLE],
    [0.25, 0.13, ROLE_SHELL],
    [0.45, 0.38, ROLE_SHELL],
    [0.46, 0.58, ROLE_SHELL],
    [0.41, 0.725, ROLE_SHELL],
    [0.41, 0.745, ROLE_SHELL],
    [0.3, 0.9, ROLE_LAMP],
    [0.27, 0.925, ROLE_SHELL],
    [0.11, 0.99, ROLE_CAP],
    [0.0, 1.0, ROLE_CAP],
]

/** A point of the lathe. Angle 0 is straight ahead (-Z), so facet 0 is the drone's face. */
const lathePoint = (r: number, y: number, a: number): P3 => [r * Math.sin(a), y, -r * Math.cos(a)]

function buildTargetBody(): THREE.BufferGeometry {
    const g = makeSoup()
    const inside: P3 = [0, TARGET_CENTER_Y, 0]
    const step = TAU / TARGET_SIDES
    for (let j = 1; j < TARGET_PROFILE.length; j++) {
        const [r0, y0] = TARGET_PROFILE[j - 1]
        const [r1, y1, role] = TARGET_PROFILE[j]
        const edges = role === ROLE_SHELL && y1 < 0.9 ? EDGE_SEAMS : EDGE_NONE
        for (let i = 0; i < TARGET_SIDES; i++) {
            const a0 = (i - 0.5) * step
            const a1 = (i + 0.5) * step
            const corners: P3[] = []
            corners.push(lathePoint(r0, y0, a0))
            if (r0 > 0) corners.push(lathePoint(r0, y0, a1))
            if (r1 > 0) corners.push(lathePoint(r1, y1, a1))
            corners.push(lathePoint(r1, y1, a0))
            // The flag marks the facet that looks where the drone looks: the shader paints the pupil on it.
            addFace(g, corners, inside, role, edges, i === 0 ? 1 : 0)
        }
    }
    return soupGeometry(g, -TARGET_CENTER_Y)
}

// Where the pupil sits on the lamp's front facet, relative to the body's center.
const PUPIL_R = 0.355 * Math.cos(Math.PI / TARGET_SIDES)
const PUPIL_Y = 0.8225 - TARGET_CENTER_Y

// A ring of inner radius 1: a flat outer face that carries the lights, and two slants meeting at an inner edge.
// The order the twelve pips go out in: spread around the ring, so the count reads the same from any side.
const PIP_ORDER = [0, 6, 3, 9, 1, 7, 4, 10, 2, 8, 5, 11]
const RING_T = 0.1
const RING_H = 0.055

function buildRing(segments: number, slantEdges: number): THREE.BufferGeometry {
    const g = makeSoup()
    const step = TAU / segments
    for (let i = 0; i < segments; i++) {
        const a0 = i * step
        const a1 = a0 + step
        // Inside the section at mid-segment, where the straight chord sits closer in than the corners do.
        const inside = lathePoint((1 + RING_T * 0.5) * Math.cos(step / 2), 0, a0 + step / 2)
        const in0 = lathePoint(1, 0, a0)
        const in1 = lathePoint(1, 0, a1)
        const top0 = lathePoint(1 + RING_T, RING_H, a0)
        const top1 = lathePoint(1 + RING_T, RING_H, a1)
        const bot0 = lathePoint(1 + RING_T, -RING_H, a0)
        const bot1 = lathePoint(1 + RING_T, -RING_H, a1)
        const pip = (PIP_ORDER[i % PIP_ORDER.length] + 0.5) / PIP_ORDER.length
        addFace(g, [bot0, bot1, top1, top0], inside, ROLE_RING, EDGE_NONE, pip, [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ])
        addFace(g, [in0, in1, top1, top0], inside, ROLE_SHELL, slantEdges)
        addFace(g, [in0, in1, bot1, bot0], inside, ROLE_SHELL, slantEdges)
    }
    return soupGeometry(g, 0)
}

/** One broken plate: an uneven four-sided slab one unit across and one thick, scaled per instance. */
function buildSlab(): THREE.BufferGeometry {
    const g = makeSoup()
    const outline: [number, number][] = [
        [-0.5, -0.2],
        [0.18, -0.5],
        [0.5, 0.12],
        [-0.12, 0.5],
    ]
    const inside: P3 = [0, 0, 0]
    const top: P3[] = outline.map(([x, z]): P3 => [x, 0.5, z])
    const bottom: P3[] = outline.map(([x, z]): P3 => [x, -0.5, z])
    addFace(g, top, inside, ROLE_SHELL, EDGE_SEAMS)
    addFace(g, bottom, inside, ROLE_SHELL, EDGE_SEAMS)
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        addFace(g, [bottom[i], bottom[j], top[j], top[i]], inside, ROLE_SHELL, EDGE_SOLID)
    }
    return soupGeometry(g, 0)
}

// ---- materials ------------------------------------------------------------------------------------------------------

// Instance parts (iAux.x).
const PART_BODY = 0
const PART_PIPS = 1 // the outer ring: twelve lights, lit up to the health fraction
const PART_LINE = 2 // the inner ring: one thin line of light
const PART_PLATE = 3 // debris: no resting seam glow, wider hot edges
const PART_SHOCK = 4 // the ring of light a death leaves: all of it emissive

const SHELL_VERTEX = /* glsl */ `
attribute vec3 aEdge;
attribute vec4 aInfo;
attribute vec4 iFx;
attribute vec3 iAux;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vEdge;
varying vec4 vInfo;
varying vec4 vFx;
varying vec3 vAux;
varying float vDepth;

void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 world = m * vec4(position, 1.0);
    // Plates are scaled unevenly: undo the scale twice, as three does, so facets keep true normals.
    mat3 basis = mat3(m);
    vec3 n = normal / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
    vNormal = basis * n;
    vWorld = world.xyz;
    vLocal = position;
    vEdge = aEdge;
    vInfo = aInfo;
    vFx = iFx;
    vAux = iAux;
    vec4 view = viewMatrix * world;
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
}
`

// The black body of docs/ART.md: unlit, an outline of sky light, a trace of sun, and light of its own.
const SHELL_FRAGMENT = /* glsl */ `
uniform vec3 uShell;
uniform vec3 uChalk;
uniform vec3 uGold;
uniform vec3 uHorizonSun;
uniform vec3 uHorizonAway;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform vec3 uFogCool;
uniform vec3 uFogSun;
uniform float uFogDensity;
uniform float uTime;
uniform vec3 uPupil;
uniform float uFlashPower;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vEdge;
varying vec4 vInfo;
varying vec4 vFx;
varying vec3 vAux;
varying float vDepth;

const vec3 DULL_RED = vec3(0.45, 0.06, 0.02);

// White, gold, dull red, dark: how anything hot in this world cools.
vec3 heatGlow(float h) {
    vec3 c = mix(DULL_RED, uGold, smoothstep(0.15, 0.6, h));
    c = mix(c, vec3(1.0), smoothstep(0.75, 1.0, h));
    return c * (h * h * 5.0 + h * 0.6);
}

float isRole(float role, float want) {
    return step(want - 0.5, role) * step(role, want + 0.5);
}

void main() {
    vec3 N = normalize(vNormal);
    vec3 toEye = cameraPosition - vWorld;
    vec3 V = toEye / max(length(toEye), 1e-4);
    float ndv = max(dot(N, V), 0.0);
    float sunward = dot(N, uSunDir);
    float role = vInfo.x;
    float part = vAux.x;
    float flash = vFx.x;
    float crit = vFx.y;
    float heat = vFx.z;
    float health = vFx.w;
    float plate = step(2.5, part) * step(part, 3.5);
    float shock = step(3.5, part);

    vec3 horizon = mix(uHorizonAway, uHorizonSun, smoothstep(-0.4, 0.8, sunward));
    vec3 color = uShell + horizon * 0.5 * pow(1.0 - ndv, 3.0) + uSun * 0.06 * max(sunward, 0.0) * vAux.z;

    // Seams: where the body will break. They rest at a chalk whisper and heat as it is hurt.
    float d = min(vEdge.x, min(vEdge.y, vEdge.z));
    float width = mix(0.0045, 0.07, plate);
    float seam = 1.0 - smoothstep(width, width + fwidth(d) + 1e-5, d);
    seam *= 1.0 - smoothstep(30.0, 60.0, vDepth) * (1.0 - plate);
    color += (uChalk * 0.12 * (1.0 - plate) + heatGlow(heat)) * seam;

    // The lamp: the crit zone. It breathes, and it stutters when the body is nearly gone.
    float breathe = 0.92 + 0.08 * sin(uTime * 2.4 + vAux.y * 6.2832);
    float stutter = mix(0.55 + 0.45 * step(0.4, fract(uTime * 11.0 + vAux.y * 7.0)), 1.0, step(0.3, health));
    float lamp = isRole(role, 1.0);
    float pupilDist = length(vLocal - uPupil);
    float onFace = lamp * vInfo.y;
    float iris = 0.85 * (1.0 - onFace * (1.0 - smoothstep(0.085, 0.095, pupilDist)));
    iris += onFace * 2.4 * (1.0 - smoothstep(0.04, 0.05, pupilDist));
    color = mix(color, uChalk * iris * breathe * stutter, lamp);
    color = mix(color, uChalk * 1.5 * breathe * stutter, isRole(role, 2.0));
    color = mix(color, uChalk * (0.22 + 0.1 * sin(uTime * 31.0 + vAux.y * 40.0)), isRole(role, 4.0));

    // Ring faces: pips that count health down on the outer ring, a line of light on the inner one.
    float face = isRole(role, 3.0);
    vec2 uv = vInfo.zw;
    float pip = step(0.16, uv.x) * step(uv.x, 0.84) * step(0.26, uv.y) * step(uv.y, 0.74);
    float lit = step(vInfo.y, health + 0.001);
    vec3 pips = mix(color, uChalk * mix(0.03, 0.75, lit), pip);
    vec3 line = mix(color, uChalk * 0.4, step(0.38, uv.y) * step(uv.y, 0.62));
    float pipsPart = step(0.5, part) * step(part, 1.5);
    float linePart = step(1.5, part) * step(part, 2.5);
    color = mix(color, pips, face * pipsPart);
    color = mix(color, line, face * linePart);

    // The ring a death leaves is drawn as its edges only, and the lines thin as it opens: light with hard edges.
    if (shock > 0.5 && d > 0.03 + 0.035 * heat) discard;
    vec3 accent = mix(uChalk, uGold, crit);
    color = mix(color, accent * (0.5 + 3.0 * heat), shock);
    color = mix(color, mix(vec3(uFlashPower), uGold * 1.5, crit * 0.8), flash * (1.0 - shock));

    float along = max(dot(-V, uSunDir), 0.0);
    vec3 fogColor = mix(uFogCool, uFogSun, 0.35 * along * along + 0.65 * pow(along, 8.0));
    float density = uFogDensity * (1.0 + 3.0 * smoothstep(10.0, 50.0, -vWorld.y));
    color = mix(color, fogColor, 1.0 - exp(-density * vDepth));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
}
`

const POP_VERTEX = /* glsl */ `
attribute vec4 iColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec4 vColor;
varying float vDepth;

void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 world = m * vec4(position, 1.0);
    mat3 basis = mat3(m);
    vec3 n = normal / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
    vNormal = basis * n;
    vWorld = world.xyz;
    vColor = iColor;
    vec4 view = viewMatrix * world;
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
}
`

// Light with hard edges: an additive faceted shell, brightest where a facet turns away.
const POP_FRAGMENT = /* glsl */ `
uniform float uFogDensity;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec4 vColor;
varying float vDepth;

void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    float rim = 1.0 - abs(dot(N, V));
    vec3 color = vColor.rgb * vColor.a * (0.3 + 0.7 * rim * rim);
    color *= exp(-uFogDensity * vDepth);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
}
`

const BLOB_VERTEX = /* glsl */ `
attribute float iShade;
varying vec2 vUv;
varying float vShade;

void main() {
    vUv = uv * 2.0 - 1.0;
    vShade = iShade;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`

const BLOB_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
varying float vShade;

void main() {
    float r = length(vUv);
    float a = vShade * (1.0 - smoothstep(0.45, 1.0, r));
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
}
`

// ---- the view -------------------------------------------------------------------------------------------------------

/** One enemy kind on screen: its instanced meshes and how a slot is posed into them. */
type KindView = {
    meshes: THREE.InstancedMesh[]
    centerY: number // from Enemy.pos up to the middle of the body: where bursts and shadows are measured from
    blobRadiusM: number
    shards: number
    /** Start of a frame: no instances yet. */
    begin(): void
    /** Draws slot `i` at the interpolated center (cx, cy, cz). Called for dead slots too: debris is the kind's. */
    pose(i: number, e: Enemy, cx: number, cy: number, cz: number, yaw: number, dt: number): void
    /** End of a frame: hand the instances to the meshes. */
    end(): void
    /** The slot's enemy just died: start whatever of it outlives the body. */
    die(i: number, e: Enemy, dirX: number, dirY: number, dirZ: number, t: Throw): void
}

export function createEnemyView(game: Game): System {
    const rng = rngMake(0x5eed0e7e) // our own generator: debris never draws from world.rng
    const rand = (): number => rngNext(rng)
    const randSigned = (): number => rngNext(rng) * 2 - 1

    const root = new THREE.Group()
    root.name = 'enemies'
    game.scene.add(root)

    const sunDir = new THREE.Vector3(SUN_X, SUN_Y, SUN_Z).normalize()
    const shellUniforms = {
        uShell: { value: new THREE.Color(SHELL) },
        uChalk: { value: new THREE.Color(CHALK) },
        uGold: { value: new THREE.Color(GOLD) },
        uHorizonSun: { value: new THREE.Color(HORIZON_SUN) },
        uHorizonAway: { value: new THREE.Color(HORIZON_AWAY) },
        uSun: { value: new THREE.Color(SUN_LIGHT) },
        uSunDir: { value: sunDir },
        uFogCool: { value: new THREE.Color(FOG_COOL) },
        uFogSun: { value: new THREE.Color(FOG_SUN) },
        uFogDensity: { value: 0 },
        uTime: { value: 0 },
        uPupil: { value: new THREE.Vector3(0, PUPIL_Y, -PUPIL_R) },
        uFlashPower: { value: FLASH_POWER },
    }
    const shellMaterial = new THREE.ShaderMaterial({
        name: 'enemy-shell',
        uniforms: shellUniforms,
        vertexShader: SHELL_VERTEX,
        fragmentShader: SHELL_FRAGMENT,
        toneMapped: false,
    })
    const popUniforms = { uFogDensity: shellUniforms.uFogDensity }
    const popMaterial = new THREE.ShaderMaterial({
        name: 'enemy-pop',
        uniforms: popUniforms,
        vertexShader: POP_VERTEX,
        fragmentShader: POP_FRAGMENT,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
    })
    const blobMaterial = new THREE.ShaderMaterial({
        name: 'enemy-blob',
        uniforms: { uColor: { value: new THREE.Color(BLOB) } },
        vertexShader: BLOB_VERTEX,
        fragmentShader: BLOB_FRAGMENT,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
    })

    function makeInstanced(
        name: string,
        geo: THREE.BufferGeometry,
        material: THREE.Material,
        count: number,
    ): THREE.InstancedMesh {
        const mesh = new THREE.InstancedMesh(geo, material, count)
        mesh.name = name
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        // Instances move every frame, and a stale bounding sphere would cull a drone that is in view.
        mesh.frustumCulled = false
        mesh.count = 0
        mesh.visible = false
        root.add(mesh)
        return mesh
    }

    // Scratch, shared by everything below.
    const mat = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const quatB = new THREE.Quaternion()
    const quatC = new THREE.Quaternion()
    const vecA = new THREE.Vector3()
    const vecB = new THREE.Vector3()
    const vecC = new THREE.Vector3()
    const axisX = new THREE.Vector3(1, 0, 0)
    const axisY = new THREE.Vector3(0, 1, 0)
    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0)
    const tr = makeTrace()
    const rayFrom = v3()
    const rayTo = v3()
    const colorA = new THREE.Color()
    const chalk = new THREE.Color(CHALK)
    const gold = new THREE.Color(GOLD)

    // ---- slots: feedback state for world.enemies[i], shared by every kind ----

    const sId = new Int32Array(SLOT_MAX).fill(-1)
    const sAlive = new Uint8Array(SLOT_MAX)
    const sAge = new Float32Array(SLOT_MAX) // seconds since it appeared
    const sDeadAge = new Float32Array(SLOT_MAX) // seconds since it died
    const sFlash = new Float32Array(SLOT_MAX) // seconds of flash left
    const sFlashGain = new Float32Array(SLOT_MAX) // how white this flash goes, from the damage behind it
    const sHitDamage = new Float32Array(SLOT_MAX) // damage landed since the last drawn frame: pellets arrive together
    const sCrit = new Float32Array(SLOT_MAX)
    const sSize = new Float32Array(SLOT_MAX) // the killing weapon's Throw.size: scales the ring of light
    const sPunchX = new Float32Array(SLOT_MAX)
    const sPunchV = new Float32Array(SLOT_MAX)
    const sShoveX = new Float32Array(SLOT_MAX * 3)
    const sShoveV = new Float32Array(SLOT_MAX * 3)
    const sWobX = new Float32Array(SLOT_MAX * 2)
    const sWobV = new Float32Array(SLOT_MAX * 2)
    const sSpin = new Float32Array(SLOT_MAX) // extra spin, rad/s, on whatever of the kind turns
    const sCenter = new Float32Array(SLOT_MAX * 3) // where the body was last drawn
    // Ground shadow: 0 none, 1 cast by the sun, 2 a soft patch straight below when the body is in shade.
    const sShadow = new Uint8Array(SLOT_MAX)
    const sShadowPlane = new Float32Array(SLOT_MAX * 6) // a point on the receiving surface, and its normal

    function resetSlot(i: number): void {
        sAlive[i] = 0
        sAge[i] = 0
        sDeadAge[i] = 100
        sFlash[i] = 0
        sFlashGain[i] = 0
        sHitDamage[i] = 0
        sCrit[i] = 0
        sPunchX[i] = 0
        sPunchV[i] = 0
        for (let k = 0; k < 3; k++) {
            sShoveX[i * 3 + k] = 0
            sShoveV[i * 3 + k] = 0
        }
        for (let k = 0; k < 2; k++) {
            sWobX[i * 2 + k] = 0
            sWobV[i * 2 + k] = 0
        }
        sSpin[i] = 0
        sShadow[i] = 0
    }

    // ---- plates: what a body breaks into ----

    const slabGeo = buildSlab()
    const shardData = addInstanceData(slabGeo, SHARD_MAX)
    const shardMesh = makeInstanced('enemy-shards', slabGeo, shellMaterial, SHARD_MAX)
    const hPos = new Float32Array(SHARD_MAX * 3)
    const hVel = new Float32Array(SHARD_MAX * 3)
    const hAxis = new Float32Array(SHARD_MAX * 3)
    const hSize = new Float32Array(SHARD_MAX * 3)
    const hAngle = new Float32Array(SHARD_MAX)
    const hSpin = new Float32Array(SHARD_MAX)
    const hAge = new Float32Array(SHARD_MAX)
    const hLife = new Float32Array(SHARD_MAX) // 0: free
    const hHeat = new Float32Array(SHARD_MAX)
    const hCrit = new Float32Array(SHARD_MAX)
    const hRest = new Uint8Array(SHARD_MAX)
    let shardNext = 0
    let shardsLive = 0
    for (let i = 0; i < SHARD_MAX; i++) {
        shardMesh.setMatrixAt(i, zeroMatrix)
        shardData.aux[i * 3] = PART_PLATE
        shardData.aux[i * 3 + 2] = 1
        shardData.fx[i * 4 + 3] = 1
    }

    /** A random unit vector into vecA. */
    function randomDir(): THREE.Vector3 {
        const y = randSigned()
        const r = Math.sqrt(Math.max(0, 1 - y * y))
        const a = rand() * TAU
        return vecA.set(r * Math.cos(a), y, r * Math.sin(a))
    }

    /** Throws `count` plates from around (x, y, z): the base velocity, plus `along` down the shot, plus scatter. */
    function throwShards(
        count: number,
        x: number,
        y: number,
        z: number,
        radiusM: number,
        baseX: number,
        baseY: number,
        baseZ: number,
        dirX: number,
        dirY: number,
        dirZ: number,
        t: Throw,
        sizeM: number,
        heat: number,
        crit: boolean,
    ): void {
        for (let n = 0; n < count; n++) {
            // The oldest plate gives way: with a room full of deaths the newest one still gets its dozen.
            const i = shardNext
            shardNext = (shardNext + 1) % SHARD_MAX
            const out = randomDir()
            const along = t.along * (0.45 + 0.9 * rand())
            hPos[i * 3] = x + out.x * radiusM
            hPos[i * 3 + 1] = y + out.y * radiusM
            hPos[i * 3 + 2] = z + out.z * radiusM
            // Each plate leaves from where it sat on the body, so the burst keeps the body's shape for a moment.
            hVel[i * 3] = baseX + dirX * along + out.x * t.spread
            hVel[i * 3 + 1] = baseY + dirY * along + out.y * t.spread + t.up * rand()
            hVel[i * 3 + 2] = baseZ + dirZ * along + out.z * t.spread
            const axis = randomDir()
            hAxis[i * 3] = axis.x
            hAxis[i * 3 + 1] = axis.y
            hAxis[i * 3 + 2] = axis.z
            hAngle[i] = rand() * TAU
            hSpin[i] = (6 + 14 * rand()) * (rand() < 0.5 ? -1 : 1)
            hSize[i * 3] = sizeM * (0.6 + 0.8 * rand())
            hSize[i * 3 + 1] = 0.028 + 0.02 * rand()
            hSize[i * 3 + 2] = sizeM * (0.5 + 0.7 * rand())
            hAge[i] = 0
            hLife[i] = SHARD_LIFE_S + SHARD_LIFE_SPREAD_S * rand()
            hHeat[i] = heat * (0.75 + 0.25 * rand())
            hCrit[i] = crit ? 1 : 0
            hRest[i] = 0
        }
    }

    function stepShards(dt: number, col: CollisionWorld): void {
        shardsLive = 0
        for (let i = 0; i < SHARD_MAX; i++) {
            const life = hLife[i]
            if (life <= 0) continue
            const age = hAge[i] + dt
            hAge[i] = age
            if (age >= life) {
                hLife[i] = 0
                shardMesh.setMatrixAt(i, zeroMatrix)
                // One more upload so the plate really goes.
                shardsLive++
                continue
            }
            shardsLive++
            const p = i * 3
            if (hRest[i] === 0 && dt > 0) {
                let vx = hVel[p]
                let vy = hVel[p + 1] - DEBRIS_GRAVITY * dt
                let vz = hVel[p + 2]
                const speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
                rayFrom.x = hPos[p]
                rayFrom.y = hPos[p + 1]
                rayFrom.z = hPos[p + 2]
                // Probe a skin's width ahead of the move, so a plate stops on a surface and not in it.
                const reach = speed > 1e-4 ? (speed * dt + SHARD_SKIN_M) / speed : 0
                rayTo.x = rayFrom.x + vx * reach
                rayTo.y = rayFrom.y + vy * reach
                rayTo.z = rayFrom.z + vz * reach
                traceRay(col, tr, rayFrom, rayTo)
                if (tr.fraction < 1 && !tr.startSolid) {
                    const back = speed > 1e-4 ? SHARD_SKIN_M / speed : 0
                    hPos[p] = tr.endpos.x - vx * back * tr.fraction
                    hPos[p + 1] = tr.endpos.y - vy * back * tr.fraction
                    hPos[p + 2] = tr.endpos.z - vz * back * tr.fraction
                    const nx = tr.normal.x
                    const ny = tr.normal.y
                    const nz = tr.normal.z
                    const into = vx * nx + vy * ny + vz * nz
                    if (into < 0) {
                        // Split into the part along the surface, which skids, and the part into it, which bounces.
                        vx = (vx - nx * into) * SHARD_SKID - nx * into * SHARD_BOUNCE
                        vy = (vy - ny * into) * SHARD_SKID - ny * into * SHARD_BOUNCE
                        vz = (vz - nz * into) * SHARD_SKID - nz * into * SHARD_BOUNCE
                        hSpin[i] *= -0.6
                        if (ny > 0.7 && vx * vx + vy * vy + vz * vz < SHARD_REST_MPS * SHARD_REST_MPS) {
                            // Out of energy on a floor: it claps down flat, turned whichever way it was spinning.
                            hRest[i] = 1
                            vx = 0
                            vy = 0
                            vz = 0
                            hAxis[p] = 0
                            hAxis[p + 1] = 1
                            hAxis[p + 2] = 0
                            hPos[p + 1] = tr.endpos.y + hSize[p + 1] * 0.5
                        }
                    }
                } else {
                    hPos[p] += vx * dt
                    hPos[p + 1] += vy * dt
                    hPos[p + 2] += vz * dt
                }
                hVel[p] = vx
                hVel[p + 1] = vy
                hVel[p + 2] = vz
                hAngle[i] += hSpin[i] * dt
            }
            const shrink = saturate((life - age) / SHARD_SHRINK_S)
            vecA.set(hAxis[p], hAxis[p + 1], hAxis[p + 2])
            quat.setFromAxisAngle(vecA, hAngle[i])
            vecB.set(hPos[p], hPos[p + 1], hPos[p + 2])
            vecC.set(hSize[p] * shrink, hSize[p + 1] * shrink, hSize[p + 2] * shrink)
            mat.compose(vecB, quat, vecC)
            shardMesh.setMatrixAt(i, mat)
            const f = i * 4
            shardData.fx[f] = age < SHARD_WHITE_S ? 1 : 0
            shardData.fx[f + 1] = hCrit[i]
            shardData.fx[f + 2] = hHeat[i] * Math.exp(-age / SHARD_COOL_S)
        }
        const any = shardsLive > 0
        if (any) {
            shardMesh.instanceMatrix.needsUpdate = true
            shardData.fxAttr.needsUpdate = true
        }
        shardMesh.count = any ? SHARD_MAX : 0
        shardMesh.visible = any
    }

    // ---- pops: additive faceted shells of light ----

    const popGeo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 0)
    const popColor = new Float32Array(POP_MAX * 4)
    const popColorAttr = new THREE.InstancedBufferAttribute(popColor, 4)
    popColorAttr.setUsage(THREE.DynamicDrawUsage)
    popGeo.setAttribute('iColor', popColorAttr)
    const popMesh = makeInstanced('enemy-pops', popGeo, popMaterial, POP_MAX)
    popMesh.renderOrder = 2
    const oPos = new Float32Array(POP_MAX * 3)
    // Radius across and radius up, each at the start and at the end.
    const oShape = new Float32Array(POP_MAX * 4)
    const oRgb = new Float32Array(POP_MAX * 3)
    const oAge = new Float32Array(POP_MAX)
    const oLife = new Float32Array(POP_MAX) // 0: free
    const oPower = new Float32Array(POP_MAX)
    const oWhite = new Float32Array(POP_MAX) // seconds it stays white before the accent shows
    const oSpin = new Float32Array(POP_MAX)
    let popNext = 0

    function addPop(
        x: number,
        y: number,
        z: number,
        across0: number,
        across1: number,
        up0: number,
        up1: number,
        lifeS: number,
        color: THREE.Color,
        power: number,
        whiteS: number,
    ): void {
        const i = popNext
        popNext = (popNext + 1) % POP_MAX
        oPos[i * 3] = x
        oPos[i * 3 + 1] = y
        oPos[i * 3 + 2] = z
        oShape[i * 4] = across0
        oShape[i * 4 + 1] = across1
        oShape[i * 4 + 2] = up0
        oShape[i * 4 + 3] = up1
        oRgb[i * 3] = color.r
        oRgb[i * 3 + 1] = color.g
        oRgb[i * 3 + 2] = color.b
        oAge[i] = 0
        oLife[i] = lifeS
        oPower[i] = power
        oWhite[i] = whiteS
        oSpin[i] = rand() * TAU
    }

    function stepPops(dt: number): void {
        let live = 0
        for (let i = 0; i < POP_MAX; i++) {
            const life = oLife[i]
            if (life <= 0) continue
            const age = oAge[i]
            const c = i * 4
            if (age >= life) {
                oLife[i] = 0
                continue
            }
            const t = age / life
            // Fast out of the gate, then it hangs: the shape of a flash.
            const ease = 1 - (1 - t) * (1 - t)
            const across = oShape[c] + (oShape[c + 1] - oShape[c]) * ease
            const up = oShape[c + 2] + (oShape[c + 3] - oShape[c + 2]) * ease
            quat.setFromAxisAngle(axisY, oSpin[i])
            vecB.set(oPos[i * 3], oPos[i * 3 + 1], oPos[i * 3 + 2])
            vecC.set(across, up, across)
            mat.compose(vecB, quat, vecC)
            popMesh.setMatrixAt(live, mat)
            const white = age < oWhite[i] ? 1 : 0
            const d = live * 4
            popColor[d] = oRgb[i * 3] + (1 - oRgb[i * 3]) * white
            popColor[d + 1] = oRgb[i * 3 + 1] + (1 - oRgb[i * 3 + 1]) * white
            popColor[d + 2] = oRgb[i * 3 + 2] + (1 - oRgb[i * 3 + 2]) * white
            popColor[d + 3] = oPower[i] * (1 - t) * (1 - t)
            live++
            // Aged after it is drawn: a pop born this frame shows its first, brightest state.
            oAge[i] = age + dt
        }
        if (live > 0) {
            popMesh.instanceMatrix.needsUpdate = true
            popColorAttr.needsUpdate = true
        }
        popMesh.count = live
        popMesh.visible = live > 0
    }

    // ---- ground shadows ----

    const blobGeo: THREE.BufferGeometry = new THREE.PlaneGeometry(2, 2)
    const blobShade = new Float32Array(SLOT_MAX)
    const blobShadeAttr = new THREE.InstancedBufferAttribute(blobShade, 1)
    blobShadeAttr.setUsage(THREE.DynamicDrawUsage)
    blobGeo.setAttribute('iShade', blobShadeAttr)
    const blobMesh = makeInstanced('enemy-shadows', blobGeo, blobMaterial, SLOT_MAX)
    blobMesh.renderOrder = 1
    let blobCount = 0
    const SUN_SHADOW_REACH_M = 38 // ART: gone by 12 m of height, which is this far along an 18 degree sun
    const SHADE_PATCH_REACH_M = 5

    /**
     * The level view draws a slab over most of the level as a glass roof that lets the sun through (level.ts, the
     * same test). A ray toward the sun that ends on such a slab has reached the sky.
     */
    function isRoof(brushIndex: number): boolean {
        const level = game.world.level
        const b = level.brushes[brushIndex]
        if (b === undefined || b.mins.y < (level.mins.y + level.maxs.y) * 0.5) return false
        const footprint = (level.maxs.x - level.mins.x) * (level.maxs.z - level.mins.z)
        return (b.maxs.x - b.mins.x) * (b.maxs.z - b.mins.z) >= 0.5 * footprint
    }

    /** Finds what slot i's shadow falls on: two rays a tick, so the frame only has to slide a blob along a plane. */
    function castShadow(i: number, x: number, y: number, z: number, col: CollisionWorld): void {
        rayFrom.x = x
        rayFrom.y = y
        rayFrom.z = z
        rayTo.x = x + sunDir.x * 200
        rayTo.y = y + sunDir.y * 200
        rayTo.z = z + sunDir.z * 200
        traceRay(col, tr, rayFrom, rayTo)
        const lit = tr.fraction >= 1 || isRoof(tr.brush)
        const reach = lit ? SUN_SHADOW_REACH_M : SHADE_PATCH_REACH_M
        rayTo.x = lit ? x - sunDir.x * reach : x
        rayTo.y = lit ? y - sunDir.y * reach : y - reach
        rayTo.z = lit ? z - sunDir.z * reach : z
        traceRay(col, tr, rayFrom, rayTo)
        if (tr.fraction >= 1 || tr.startSolid) {
            sShadow[i] = 0
            return
        }
        sShadow[i] = lit ? 1 : 2
        const p = i * 6
        sShadowPlane[p] = tr.endpos.x
        sShadowPlane[p + 1] = tr.endpos.y
        sShadowPlane[p + 2] = tr.endpos.z
        sShadowPlane[p + 3] = tr.normal.x
        sShadowPlane[p + 4] = tr.normal.y
        sShadowPlane[p + 5] = tr.normal.z
    }

    function drawShadow(i: number, x: number, y: number, z: number, radiusM: number, presence: number): void {
        const kind = sShadow[i]
        if (kind === 0 || presence <= 0) return
        const p = i * 6
        const nx = sShadowPlane[p + 3]
        const ny = sShadowPlane[p + 4]
        const nz = sShadowPlane[p + 5]
        // The direction light travels: down the sun's ray, or straight down for the patch in shade.
        const lx = kind === 1 ? -sunDir.x : 0
        const ly = kind === 1 ? -sunDir.y : -1
        const lz = kind === 1 ? -sunDir.z : 0
        const facing = -(lx * nx + ly * ny + lz * nz)
        if (facing < 0.08) return
        const dist =
            ((sShadowPlane[p] - x) * nx + (sShadowPlane[p + 1] - y) * ny + (sShadowPlane[p + 2] - z) * nz) / -facing
        const reach = kind === 1 ? SUN_SHADOW_REACH_M : SHADE_PATCH_REACH_M
        if (dist <= 0 || dist >= reach) return
        const far = dist / reach
        const shade = kind === 1 ? 0.55 * (1 - saturate((far - 0.6) / 0.4)) : 0.34 * (1 - far)
        // Along the surface, a sphere's shadow is as wide as the sphere and stretched by the slant of the light.
        vecA.set(lx + nx * facing, ly + ny * facing, lz + nz * facing)
        if (vecA.lengthSq() < 1e-6) vecA.set(1, 0, 0).addScaledVector(vecC.set(nx, ny, nz), -nx)
        vecA.normalize()
        vecC.set(nx, ny, nz)
        vecB.crossVectors(vecC, vecA)
        const soft = radiusM * (1 + far * 0.6)
        const long = soft / Math.max(facing, 0.28)
        mat.makeBasis(vecA.multiplyScalar(long), vecB.multiplyScalar(soft), vecC)
        mat.setPosition(x + lx * dist + nx * 0.02, y + ly * dist + ny * 0.02, z + lz * dist + nz * 0.02)
        blobMesh.setMatrixAt(blobCount, mat)
        blobShade[blobCount] = shade * presence
        blobCount++
    }

    // ---- the Target ----

    function buildTargetView(): KindView {
        const CAPACITY = 32
        const RINGS = 2 // per drone: the pip ring and the line ring
        const OUTER_R = 0.7
        const INNER_R = 0.58
        const OUTER_TILT = 0.24
        const INNER_TILT = 0.9
        const OUTER_SPIN = 0.9 // rad/s about its own axis: the pips crawl
        const OUTER_PRECESS = 0.45
        const INNER_PRECESS = -1.7 // the tilted ring sweeps around the body: the gyroscope
        const RING_LIFE_S = 1.3
        const RING_FADE_S = 0.2
        const SHOCK_S = 0.13 // gone before the band thins to a wireframe
        const SHOCK_R0 = 0.4
        const SHOCK_R1 = 2.0

        const bodyGeo = buildTargetBody()
        const ringGeo = buildRing(TARGET_RING_SEGMENTS, EDGE_SEAMS)
        // The ring of light a death leaves opens to two meters: twelve sides and their rungs read as a wireframe
        // there, so it has its own round, rung-free band.
        const shockGeo = buildRing(SHOCK_RING_SEGMENTS, EDGE_RAILS)
        const bodyData = addInstanceData(bodyGeo, CAPACITY)
        const ringData = addInstanceData(ringGeo, CAPACITY * RINGS)
        const shockData = addInstanceData(shockGeo, CAPACITY)
        const body = makeInstanced('enemy-target-body', bodyGeo, shellMaterial, CAPACITY)
        const rings = makeInstanced('enemy-target-rings', ringGeo, shellMaterial, CAPACITY * RINGS)
        const shock = makeInstanced('enemy-target-shock', shockGeo, shellMaterial, CAPACITY)

        // Per slot, per ring: spin angle, precession angle.
        const angle = new Float32Array(SLOT_MAX * 2)
        const precess = new Float32Array(SLOT_MAX * 2)
        // After death the two rings fly free: position, velocity, tumble rates, 1 while flying.
        const dPos = new Float32Array(SLOT_MAX * 6)
        const dVel = new Float32Array(SLOT_MAX * 6)
        const dTumble = new Float32Array(SLOT_MAX * 4)
        const dOn = new Uint8Array(SLOT_MAX * 2)
        // The kill: shot direction and whether it was a crit, for the ring of light.
        const kDir = new Float32Array(SLOT_MAX * 3)
        let count = 0
        let shockCount = 0 // only the deaths of the last SHOCK_S draw one
        const breakThrow: Throw = { along: 0, spread: 2.6, up: 1.2, size: 0.8 }

        function ringQuat(i: number, k: number, tumbleS: number): THREE.Quaternion {
            // From the inside out: spin about its own axis, tip over, sweep around the body, then whatever knocked it.
            const j = i * 2 + k
            quat.setFromAxisAngle(axisY, angle[j])
            quatB.setFromAxisAngle(axisX, k === 0 ? OUTER_TILT : INNER_TILT)
            quat.premultiply(quatB)
            quatB.setFromAxisAngle(axisY, precess[j])
            quat.premultiply(quatB)
            // Rings swing opposite ways off the same hit: a gimbal coming apart, not a plate tipping.
            const side = k === 0 ? 1 : -0.8
            const wx = sWobX[i * 2] * side + dTumble[j * 2] * tumbleS
            const wz = sWobX[i * 2 + 1] * side + dTumble[j * 2 + 1] * tumbleS
            const w = Math.sqrt(wx * wx + wz * wz)
            if (w > 1e-5) {
                quatB.setFromAxisAngle(vecA.set(wx / w, 0, wz / w), w)
                quat.premultiply(quatB)
            }
            return quat
        }

        function writeRing(n: number, k: number, flash: number, crit: number, heat: number, health: number): void {
            const slot = n * RINGS + k
            rings.setMatrixAt(slot, mat)
            const f = slot * 4
            ringData.fx[f] = flash
            ringData.fx[f + 1] = crit
            ringData.fx[f + 2] = heat
            ringData.fx[f + 3] = health
        }

        function pose(i: number, e: Enemy, cx: number, cy: number, cz: number, yaw: number, dt: number): void {
            const n = count
            if (n >= CAPACITY) return
            count++
            const spin = sSpin[i]
            angle[i * 2] += (OUTER_SPIN + spin) * dt
            precess[i * 2] += OUTER_PRECESS * dt
            precess[i * 2 + 1] += (INNER_PRECESS - spin * 0.7) * dt
            const seed = e.seed
            const sun = sShadow[i] === 1 ? 1 : 0
            bodyData.aux[n * 3] = PART_BODY
            bodyData.aux[n * 3 + 1] = seed
            bodyData.aux[n * 3 + 2] = sun
            for (let k = 0; k < RINGS; k++) {
                const a = (n * RINGS + k) * 3
                ringData.aux[a] = k === 0 ? PART_PIPS : PART_LINE
                ringData.aux[a + 1] = seed
                ringData.aux[a + 2] = sun
            }

            if (sAlive[i] === 0) {
                poseDead(i, n, dt)
                return
            }

            const age = sAge[i]
            const flash = saturate(sFlash[i] / (FLASH_S - FLASH_HOLD_S)) * sFlashGain[i]
            const crit = sCrit[i]
            const health = saturate(e.health / e.maxHealth)
            // Seams stay cool until it is really hurt, then run from dull red to gold.
            const hurt = 1 - health
            const heat = hurt * hurt * 0.62
            const punch = 1 + sPunchX[i]
            const sx = sShoveX[i * 3]
            const sy = sShoveX[i * 3 + 1]
            const sz = sShoveX[i * 3 + 2]

            // Lean: rocked back by the shove, banked into its own drift. The top of the body moves along (lx, lz).
            let lx = sx * SHOVE_LEAN_RAD_PER_M + e.vel.x * VEL_LEAN_RAD_PER_MPS
            let lz = sz * SHOVE_LEAN_RAD_PER_M + e.vel.z * VEL_LEAN_RAD_PER_MPS
            let lean = Math.sqrt(lx * lx + lz * lz)
            quatC.setFromAxisAngle(axisY, yaw)
            if (lean > 1e-5) {
                lx /= lean
                lz /= lean
                if (lean > LEAN_MAX_RAD) lean = LEAN_MAX_RAD
                quatB.setFromAxisAngle(vecA.set(lz, 0, -lx), lean)
                quatC.premultiply(quatB)
            }
            const grow = easeOutBack(age / (SPAWN_S * 0.85)) * punch
            vecB.set(cx + sx, cy + sy, cz + sz)
            mat.compose(vecB, quatC, vecC.set(grow, grow, grow))
            body.setMatrixAt(n, mat)
            const f = n * 4
            bodyData.fx[f] = Math.max(flash, 1 - saturate(age / (SPAWN_S * 0.75)))
            bodyData.fx[f + 1] = crit
            bodyData.fx[f + 2] = heat
            bodyData.fx[f + 3] = health

            // The rings arrive a beat after the body, one then the other, and feel half of every punch.
            const ringPunch = 1 + sPunchX[i] * 0.5
            for (let k = 0; k < 2; k++) {
                const delay = SPAWN_S * (0.25 + 0.2 * k)
                const s = (k === 0 ? OUTER_R : INNER_R) * easeOutBack((age - delay) / (SPAWN_S * 0.8)) * ringPunch
                mat.compose(vecB, ringQuat(i, k, 0), vecC.set(s, s, s))
                // The pips never flash: health has to stay readable under fire.
                writeRing(n, k, k === 0 ? 0 : flash, crit, heat, health)
            }
        }

        function poseDead(i: number, n: number, dt: number): void {
            body.setMatrixAt(n, zeroMatrix)
            const age = sDeadAge[i]
            const crit = sCrit[i]
            const col = game.world.level.col as CollisionWorld
            for (let k = 0; k < 2; k++) {
                const j = i * 2 + k
                if (dOn[j] === 1 && age >= RING_LIFE_S) dOn[j] = 0
                if (dOn[j] === 0) {
                    mat.copy(zeroMatrix)
                    writeRing(n, k, 0, 0, 0, 0)
                    continue
                }
                const p = j * 3
                let hit = false
                if (dt > 0) {
                    dVel[p + 1] -= DEBRIS_GRAVITY * dt
                    rayFrom.x = dPos[p]
                    rayFrom.y = dPos[p + 1]
                    rayFrom.z = dPos[p + 2]
                    rayTo.x = rayFrom.x + dVel[p] * dt
                    rayTo.y = rayFrom.y + dVel[p + 1] * dt
                    rayTo.z = rayFrom.z + dVel[p + 2] * dt
                    traceRay(col, tr, rayFrom, rayTo)
                    hit = tr.fraction < 1 && !tr.startSolid
                    dPos[p] = tr.endpos.x
                    dPos[p + 1] = tr.endpos.y
                    dPos[p + 2] = tr.endpos.z
                }
                if (hit) {
                    // A ring does not bounce: it breaks where it lands, and the pieces carry on off the surface.
                    const into = dVel[p] * tr.normal.x + dVel[p + 1] * tr.normal.y + dVel[p + 2] * tr.normal.z
                    const keep = 0.45
                    throwShards(
                        4,
                        dPos[p] + tr.normal.x * 0.08,
                        dPos[p + 1] + tr.normal.y * 0.08,
                        dPos[p + 2] + tr.normal.z * 0.08,
                        0.12,
                        (dVel[p] - 1.6 * into * tr.normal.x) * keep,
                        (dVel[p + 1] - 1.6 * into * tr.normal.y) * keep,
                        (dVel[p + 2] - 1.6 * into * tr.normal.z) * keep,
                        0,
                        0,
                        0,
                        breakThrow,
                        0.13,
                        0.55 * Math.exp(-age / SHARD_COOL_S) + 0.25,
                        crit > 0,
                    )
                    dOn[j] = 0
                    mat.copy(zeroMatrix)
                    writeRing(n, k, 0, 0, 0, 0)
                    continue
                }
                const s = (k === 0 ? OUTER_R : INNER_R) * saturate((RING_LIFE_S - age) / RING_FADE_S)
                vecB.set(dPos[p], dPos[p + 1], dPos[p + 2])
                mat.compose(vecB, ringQuat(i, k, age), vecC.set(s, s, s))
                writeRing(n, k, age < SHARD_WHITE_S ? 1 : 0, crit, Math.exp(-age / SHARD_COOL_S), 0)
            }

            // The ring of light, square to the shot: the hole the kill punched through the air.
            if (age < SHOCK_S) {
                const t = age / SHOCK_S
                const s = SHOCK_R0 + (SHOCK_R1 * sSize[i] - SHOCK_R0) * (1 - (1 - t) * (1 - t))
                quat.setFromUnitVectors(axisY, vecA.set(kDir[i * 3], kDir[i * 3 + 1], kDir[i * 3 + 2]))
                vecB.set(sCenter[i * 3], sCenter[i * 3 + 1], sCenter[i * 3 + 2])
                // Flattened along its own axis as it opens, so the band reads as a thinning line of light.
                mat.compose(vecB, quat, vecC.set(s, s * (1 - 0.7 * t), s))
                const m = shockCount++
                shock.setMatrixAt(m, mat)
                shockData.fx[m * 4] = 0
                shockData.fx[m * 4 + 1] = crit
                shockData.fx[m * 4 + 2] = (1 - t) * (1 - t)
                shockData.fx[m * 4 + 3] = 0
                shockData.aux[m * 3] = PART_SHOCK
                shockData.aux[m * 3 + 1] = 0
                shockData.aux[m * 3 + 2] = 0
            }
        }

        function die(i: number, e: Enemy, dirX: number, dirY: number, dirZ: number, t: Throw): void {
            kDir[i * 3] = dirX
            kDir[i * 3 + 1] = dirY
            kDir[i * 3 + 2] = dirZ
            for (let k = 0; k < 2; k++) {
                const j = i * 2 + k
                const p = j * 3
                dOn[j] = 1
                dPos[p] = sCenter[i * 3]
                dPos[p + 1] = sCenter[i * 3 + 1]
                dPos[p + 2] = sCenter[i * 3 + 2]
                // The rings leave slower than the plates and to either side: they are the part the eye follows.
                const along = t.along * (0.35 + 0.25 * rand())
                const side = (k === 0 ? 1 : -1) * (1.2 + 1.6 * rand())
                dVel[p] = e.vel.x + dirX * along - dirZ * side + randSigned() * t.spread * 0.3
                dVel[p + 1] = e.vel.y + dirY * along + 2.4 + t.up * 0.6 * rand()
                dVel[p + 2] = e.vel.z + dirZ * along + dirX * side + randSigned() * t.spread * 0.3
                dTumble[j * 2] = randSigned() * 9
                dTumble[j * 2 + 1] = randSigned() * 9
            }
            sSpin[i] = SPIN_MAX
        }

        return {
            meshes: [body, rings, shock],
            centerY: TARGET_CENTER_Y,
            blobRadiusM: 0.62,
            shards: 12,
            begin(): void {
                count = 0
                shockCount = 0
            },
            pose,
            end(): void {
                body.count = count
                rings.count = count * RINGS
                body.visible = count > 0
                rings.visible = count > 0
                shock.count = shockCount
                shock.visible = shockCount > 0
                if (shockCount > 0) {
                    shock.instanceMatrix.needsUpdate = true
                    shockData.fxAttr.needsUpdate = true
                    shockData.auxAttr.needsUpdate = true
                }
                if (count === 0) return
                body.instanceMatrix.needsUpdate = true
                rings.instanceMatrix.needsUpdate = true
                bodyData.fxAttr.needsUpdate = true
                bodyData.auxAttr.needsUpdate = true
                ringData.fxAttr.needsUpdate = true
                ringData.auxAttr.needsUpdate = true
            },
            die,
        }
    }

    // The table of kinds. A later kind is one more builder here; a kind with no view is simply not drawn.
    const views: (KindView | undefined)[] = []
    views[ENEMY_TARGET] = buildTargetView()

    // ---- events ----

    function slotOf(enemyId: number): number {
        const list = game.world.enemies
        const n = Math.min(list.length, SLOT_MAX)
        for (let i = 0; i < n; i++) if (list[i].id === enemyId) return i
        return -1
    }

    function appear(i: number, e: Enemy): void {
        resetSlot(i)
        sId[i] = e.id
        sAlive[i] = e.alive ? 1 : 0
        if (!e.alive) return
        sSpin[i] = SPAWN_SPIN
        const view = views[e.kind]
        if (view === undefined) return
        const y = e.pos.y + view.centerY
        sCenter[i * 3] = e.pos.x
        sCenter[i * 3 + 1] = y
        sCenter[i * 3 + 2] = e.pos.z
        castShadow(i, e.pos.x, y, e.pos.z, game.world.level.col as CollisionWorld)
        // A line of light that folds down into the body as the body snaps out of it.
        addPop(e.pos.x, y, e.pos.z, 0.04, 0.14, 3.2, 0.3, SPAWN_S, chalk, 2.2, 0)
    }

    function onHit(i: number, dirX: number, dirY: number, dirZ: number, damage: number, crit: boolean): void {
        sHitDamage[i] += damage
        const landed = sHitDamage[i]
        sFlashGain[i] =
            FLASH_GAIN_MIN + (1 - FLASH_GAIN_MIN) * saturate((landed - FLASH_GAIN_FROM_DAMAGE) / FLASH_GAIN_DAMAGE_SPAN)
        sFlash[i] = landed < FLASH_HOLD_FROM_DAMAGE ? FLASH_S - FLASH_HOLD_S : FLASH_S
        sCrit[i] = crit ? 1 : 0
        const punch = Math.min(PUNCH_MAX, PUNCH_BASE + PUNCH_PER_DAMAGE * damage)
        sPunchV[i] = Math.min(sPunchV[i] + punch * PUNCH.gain, PUNCH_MAX * PUNCH.gain)
        const shove = Math.min(SHOVE_MAX_M, SHOVE_BASE_M + SHOVE_PER_DAMAGE_M * damage) * SHOVE.gain
        const cap = SHOVE_MAX_M * SHOVE.gain
        let vx = sShoveV[i * 3] + dirX * shove
        let vy = sShoveV[i * 3 + 1] + dirY * shove
        let vz = sShoveV[i * 3 + 2] + dirZ * shove
        const speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
        if (speed > cap) {
            vx *= cap / speed
            vy *= cap / speed
            vz *= cap / speed
        }
        sShoveV[i * 3] = vx
        sShoveV[i * 3 + 1] = vy
        sShoveV[i * 3 + 2] = vz
        // Rings tip about the axis the shot would roll them on, with some slop so no two hits ring alike.
        const wobble = Math.min(WOBBLE_MAX_RAD, WOBBLE_BASE_RAD + WOBBLE_PER_DAMAGE_RAD * damage) * WOBBLE.gain
        const wcap = WOBBLE_MAX_RAD * WOBBLE.gain
        let wx = sWobV[i * 2] + (dirZ + randSigned() * 0.5) * wobble
        let wz = sWobV[i * 2 + 1] + (-dirX + randSigned() * 0.5) * wobble
        const wspeed = Math.sqrt(wx * wx + wz * wz)
        if (wspeed > wcap) {
            wx *= wcap / wspeed
            wz *= wcap / wspeed
        }
        sWobV[i * 2] = wx
        sWobV[i * 2 + 1] = wz
        sSpin[i] = Math.min(SPIN_MAX, sSpin[i] + SPIN_PER_HIT * (0.5 + damage / 20))
    }

    function onDie(i: number, e: Enemy, dx: number, dy: number, dz: number, weapon: number, crit: boolean): void {
        // A blast centered on the body has no direction: throw it up.
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
        const dirX = len > 1e-4 ? dx / len : 0
        const dirY = len > 1e-4 ? dy / len : 1
        const dirZ = len > 1e-4 ? dz / len : 0
        sAlive[i] = 0
        sDeadAge[i] = 0
        sCrit[i] = crit ? 1 : 0
        sShadow[i] = 0
        const t = THROWS[weapon] ?? THROW_DEFAULT
        sSize[i] = t.size
        const view = views[e.kind]
        if (view === undefined) return
        // From where the body was drawn, shove and all: the burst must come out of the thing the player was watching.
        const x = sCenter[i * 3] + sShoveX[i * 3]
        const y = sCenter[i * 3 + 1] + sShoveX[i * 3 + 1]
        const z = sCenter[i * 3 + 2] + sShoveX[i * 3 + 2]
        sCenter[i * 3] = x
        sCenter[i * 3 + 1] = y
        sCenter[i * 3 + 2] = z
        const accent = crit ? gold : chalk
        // White for 30 ms, then the accent for 80: ART's flash. A second, tighter core makes the first frame hot; the
        // Stitch kills too often to earn it.
        addPop(x, y, z, 0.55, 1.7 * t.size, 0.55, 1.7 * t.size, 0.11, accent, DEATH_POP_POWER, 0.03)
        if (weapon !== WEAPON_STITCH) {
            const core = 0.75 * t.size
            addPop(x, y, z, 0.3, core, 0.3, core, 0.07, colorA.setRGB(1, 1, 1), DEATH_CORE_POWER, 0.07)
        }
        throwShards(
            view.shards + (crit ? 3 : 0),
            x,
            y,
            z,
            e.radius * 0.6,
            e.vel.x,
            e.vel.y,
            e.vel.z,
            dirX,
            dirY,
            dirZ,
            t,
            0.24,
            crit ? 1.25 : 1,
            crit,
        )
        view.die(i, e, dirX, dirY, dirZ, t)
    }

    function onEvent(ev: SimEvent): void {
        switch (ev.type) {
            case 'enemySpawn': {
                const i = slotOf(ev.enemy)
                if (i >= 0) appear(i, game.world.enemies[i])
                break
            }
            case 'hit': {
                // The killing hit belongs to the death: there is no body left to flash.
                if (ev.enemy < 0 || ev.killed) break
                const i = slotOf(ev.enemy)
                if (i >= 0 && sId[i] === ev.enemy) {
                    onHit(i, ev.dir.x, ev.dir.y, ev.dir.z, ev.damage, ev.crit)
                }
                break
            }
            case 'enemyDie': {
                const i = slotOf(ev.enemy)
                if (i >= 0 && sId[i] === ev.enemy) {
                    onDie(i, game.world.enemies[i], ev.dir.x, ev.dir.y, ev.dir.z, ev.weapon, ev.crit)
                }
                break
            }
            case 'grappleAttach': {
                // A hook biting in: no damage, but the body should say it felt it.
                if (ev.enemy < 0) break
                const i = slotOf(ev.enemy)
                if (i < 0 || sId[i] !== ev.enemy || sAlive[i] === 0) break
                sPunchV[i] = Math.min(sPunchV[i] + 0.1 * PUNCH.gain, PUNCH_MAX * PUNCH.gain)
                sWobV[i * 2] += randSigned() * 0.25 * WOBBLE.gain
                sWobV[i * 2 + 1] += randSigned() * 0.25 * WOBBLE.gain
                sSpin[i] = Math.min(SPIN_MAX, sSpin[i] + 4)
                break
            }
            default:
                break
        }
    }

    function onTick(): void {
        const list = game.world.enemies
        const col = game.world.level.col as CollisionWorld
        const n = Math.min(list.length, SLOT_MAX)
        for (let i = 0; i < n; i++) {
            const e = list[i]
            const view = views[e.kind]
            if (view === undefined || !e.alive || sId[i] !== e.id) continue
            castShadow(i, e.pos.x, e.pos.y + view.centerY, e.pos.z, col)
        }
    }

    /** The level's sun, when the scene has one: shadows and the warm side of a body must agree with the room. */
    function findSun(): void {
        sunDir.set(SUN_X, SUN_Y, SUN_Z).normalize()
        game.scene.traverse((o) => {
            if (!(o instanceof THREE.DirectionalLight)) return
            o.getWorldPosition(vecA)
            o.target.getWorldPosition(vecB)
            vecA.sub(vecB)
            if (vecA.lengthSq() > 1e-6) sunDir.copy(vecA).normalize()
        })
    }

    function onWorld(): void {
        for (let i = 0; i < SLOT_MAX; i++) {
            sId[i] = -1
            resetSlot(i)
        }
        for (let i = 0; i < SHARD_MAX; i++) {
            hLife[i] = 0
            shardMesh.setMatrixAt(i, zeroMatrix)
        }
        shardMesh.instanceMatrix.needsUpdate = true
        for (let i = 0; i < POP_MAX; i++) oLife[i] = 0
        findSun()
    }

    function frame(f: Frame): void {
        // Hit stop holds the flash and the first frame of a death, exactly as it holds the world.
        const dt = game.paused ? 0 : Math.min(f.dt, MAX_DT_S) * game.timeScale
        const world = game.world
        const col = world.level.col as CollisionWorld
        const list = world.enemies
        const alpha = f.alpha
        shellUniforms.uTime.value = f.time
        const fog = game.scene.fog
        shellUniforms.uFogDensity.value = fog instanceof THREE.FogExp2 ? fog.density : 0

        const punchE = Math.exp(-PUNCH.a * dt)
        const punchC = Math.cos(PUNCH.wd * dt)
        const punchS = Math.sin(PUNCH.wd * dt)
        const shoveE = Math.exp(-SHOVE.a * dt)
        const shoveC = Math.cos(SHOVE.wd * dt)
        const shoveS = Math.sin(SHOVE.wd * dt)
        const wobE = Math.exp(-WOBBLE.a * dt)
        const wobC = Math.cos(WOBBLE.wd * dt)
        const wobS = Math.sin(WOBBLE.wd * dt)
        const spinKeep = Math.exp(-SPIN_DECAY_PER_S * dt)

        for (let k = 0; k < views.length; k++) views[k]?.begin()
        blobCount = 0

        const n = Math.min(list.length, SLOT_MAX)
        for (let i = 0; i < n; i++) {
            const e = list[i]
            // A body nobody announced (a new world, a missed event): take it as it is.
            if (sId[i] !== e.id) appear(i, e)
            else if (sAlive[i] === 1 && !e.alive) sAlive[i] = 0
            const view = views[e.kind]
            if (view === undefined) continue

            stepBounce(sPunchX, sPunchV, i, PUNCH, punchE, punchC, punchS)
            for (let k = 0; k < 3; k++) stepBounce(sShoveX, sShoveV, i * 3 + k, SHOVE, shoveE, shoveC, shoveS)
            for (let k = 0; k < 2; k++) stepBounce(sWobX, sWobV, i * 2 + k, WOBBLE, wobE, wobC, wobS)
            sSpin[i] *= spinKeep
            if (sFlash[i] > 0) sFlash[i] = Math.max(0, sFlash[i] - dt)
            sHitDamage[i] = 0

            if (sAlive[i] === 1) {
                const x = e.prevPos.x + (e.pos.x - e.prevPos.x) * alpha
                const y = e.prevPos.y + (e.pos.y - e.prevPos.y) * alpha + view.centerY
                const z = e.prevPos.z + (e.pos.z - e.prevPos.z) * alpha
                sCenter[i * 3] = x
                sCenter[i * 3 + 1] = y
                sCenter[i * 3 + 2] = z
                const yaw = e.prevYaw + angleDelta(e.prevYaw, e.yaw) * alpha
                view.pose(i, e, x, y, z, yaw, dt)
                drawShadow(i, x, y, z, view.blobRadiusM, saturate(sAge[i] / SPAWN_S))
                sAge[i] += dt
            } else {
                view.pose(i, e, sCenter[i * 3], sCenter[i * 3 + 1], sCenter[i * 3 + 2], e.yaw, dt)
                sDeadAge[i] += dt
            }
        }
        // Slots past the end of the list belong to no one.
        for (let i = n; i < SLOT_MAX && sId[i] !== -1; i++) sId[i] = -1

        for (let k = 0; k < views.length; k++) views[k]?.end()
        stepShards(dt, col)
        stepPops(dt)
        blobMesh.count = blobCount
        blobMesh.visible = blobCount > 0
        if (blobCount > 0) {
            blobMesh.instanceMatrix.needsUpdate = true
            blobShadeAttr.needsUpdate = true
        }
    }

    findSun()
    return { onEvent, onTick, frame, onWorld }
}
