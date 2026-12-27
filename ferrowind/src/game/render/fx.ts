// World effects: tracers, impacts, heat marks, the Thumper shell and its trail, explosions, hit sparks, grind sparks
// from slides and wall-runs, rings, wind streaks at speed, and the flash lights.
//
// Everything here is render side and runs on real time (docs/FEEL.md section 4): hit stop slows the simulation, the
// sparks keep flying. Six instanced draws at most, all from fixed pools:
//
//   fx-particles    4096 quads, stateless: the vertex shader integrates each one in closed form (drag, gravity, one
//                   bounce) from its spawn record, so the CPU writes a particle once and never touches it again
//   fx-streaks      128 ribbons: bullet tracers that fly from the muzzle to the simulated hit, and the Lance beam
//   fx-marks        320 surface quads: heat marks that cool to a scorch, and expanding rings
//   fx-blasts       12 faceted shells: the white-then-accent pop at the heart of an explosion
//   fx-projectiles  32 shells drawn at their simulated, interpolated positions
//   fx-speed-lines  40 wind streaks in a tube around the camera, masked to the frame edges
//
// Sparks, chips and puffs share one draw by blending premultiplied: an additive pixel writes alpha 0, an opaque one
// writes alpha 1. Colors are linear and unclamped; anything above 1.0 feeds the bloom.

import * as THREE from 'three'

import type { CollisionWorld } from '../../sim/collide.ts'
import { makeTrace, traceRay } from '../../sim/collide.ts'
import type { Vec3 } from '../../sim/math.ts'
import { v3 } from '../../sim/math.ts'
import type { SimEvent } from '../../sim/types.ts'
import {
    HULL_RADIUS,
    PROJ_BOLT,
    PROJ_MORTAR,
    PROJ_MOTE,
    PROJ_THUMPER,
    WEAPON_COUNT,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../../sim/types.ts'
import type { Frame, Game, System } from '../api.ts'

// ---- pools ---------------------------------------------------------------------------------------------------------

const PARTICLE_COUNT = 4096
const PARTICLE_STRIDE = 24
const STREAK_COUNT = 128
const STREAK_STRIDE = 16
const MARK_DECALS = 256
const MARK_RINGS = 64
const MARK_STRIDE = 16
const BLAST_COUNT = 12
const BLAST_STRIDE = 12
const PROJ_MAX = 32
const PROJ_STRIDE = 16
const SPEED_LINES = 40
const FLASH_LIGHTS = 2 // plus one that rides the nearest shell

/** Every record keeps its spawn time at offset 3. This value is "long dead" for every shader. */
const DEAD_TIME = -1e6
/** The clock is rebased before a float32 loses the sub-millisecond steps the shaders animate on. */
const REBASE_AT_S = 1024
const NO_FLOOR = -1e9
const TAU = Math.PI * 2

const MODE_SPARK = 0 // additive sliver stretched along its velocity
const MODE_CHIP = 1 // opaque tumbling plate in the surface color
const MODE_PUFF = 2 // flat hard-edged disc that erodes away: dust and smoke without soft sprites

const MARK_RING = 0
const MARK_HEAT = 1

// ---- timings and sizes (docs/FEEL.md 4.3, docs/ART.md "Effects language") -------------------------------------------

const STITCH_TRACER_MPS = 320
const STITCH_TRACER_M = 4
const STITCH_TRACER_WIDTH_M = 0.018
// A pellet is a whole line from muzzle to hit, born complete and gone by 100 ms: the length and speed are set so
// the streak's tail never leaves the muzzle and its head is at the hit on the first frame.
const KICK_TRACER_MPS = 4000
const KICK_TRACER_M = 1000
const KICK_TRACER_WIDTH_M = 0.035
const KICK_TRACER_FADE_S = 0.05
const LANCE_BEAM_S = 0.35
const LANCE_BEAM_WIDTH_M = 0.06 // times the charge
const LANCE_MIN_CHARGE = 0.2
const SHELL_TRAIL_S = 0.6
const SHELL_PUFF_EVERY_M = 0.45
const SHELL_EMBER_EVERY_M = 0.3
const SHELL_RING_EVERY_M = 2
const SHELL_LOCAL_CLEAR_M = 4 // your own shell lays no puff and no ring this far out
const SHELL_JOIN_M = 3 // your own shell is drawn from the muzzle and meets its true path by here
const BLAST_WHITE_S = 0.03
const BLAST_S = 0.11
const SHOCK_RING_S = 0.2 // the ease-out reaches the blast radius at 120 ms and hangs there as it fades
const HEAT_MARK_S = 9
const DOUBLE_JUMP_RING_M = 0.6
const DOUBLE_JUMP_RING_S = 0.12
const LAND_RING_MPS = 8
const LAND_RING_M = 1.2
const LAND_RING_S = 0.15
const LAND_DUST_MPS = 4
const SLIDE_SPARKS_PER_S = 60 // at 12 m/s
const WALL_SPARKS_PER_S = 20
const SPEED_LINES_FROM_MPS = 10
const SPEED_LINES_FULL_MPS = 20
const SPEED_TUBE_M = 7

/** Toward the sun (docs/ART.md): shells are shaded by it so they sit in the same light as the world. */
const SUN_X = -0.611
const SUN_Y = 0.309
const SUN_Z = -0.729

// ---- palette (docs/ART.md), linear ---------------------------------------------------------------------------------

type Rgb = { r: number; g: number; b: number }

const scratchColor = new THREE.Color()

function rgb(hex: string): Rgb {
    scratchColor.set(hex)
    return { r: scratchColor.r, g: scratchColor.g, b: scratchColor.b }
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
    return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }
}

const WHITE: Rgb = { r: 1, g: 1, b: 1 }
const CHALK = rgb('#FFF6DC')
const GOLD = rgb('#FFD24A')
const VERMILION = rgb('#FF3B1F')
const MAGENTA = rgb('#FF3DCB')
const DULL_RED = rgb('#8A1B08') // where everything hot ends up before it goes dark
const BONE = rgb('#F2E9D0')
const SHELL_BLACK = rgb('#15141A')
const SMOKE_LIT = rgb('#B9B2C4')
const SMOKE_SHADE = rgb('#4A4F66')
const ACCENT: Rgb[] = [rgb('#9FE8FF'), rgb('#FFB347'), rgb('#9A7BFF'), rgb('#4D7CFF')]
/** "Pale is yours": the local side's fire is the accent mixed halfway to white. Other teams keep the full hue. */
const FIRE: Rgb[] = ACCENT.map((c) => mixRgb(c, WHITE, 0.5))
/** Chip and dust color by level material: ceramic, deck, iron (worn steel where it chips), run panel, pad, gym. */
const SURFACE: Rgb[] = [rgb('#D8D1C3'), rgb('#8A8377'), rgb('#8E9197'), rgb('#19C2A8'), rgb('#8A8377'), rgb('#D8D1C3')]
const MAT_IRON = 2
// Mixed once here: nothing below builds a color while the game runs.
const LANCE_HELIX = mixRgb(ACCENT[WEAPON_LANCE], WHITE, 0.25)
const BLAST_LIGHT = mixRgb(ACCENT[WEAPON_THUMPER], WHITE, 0.35)
const BLAST_LIGHT_HOSTILE = mixRgb(VERMILION, WHITE, 0.35)
const BLAST_SMOKE = mixRgb(SMOKE_LIT, ACCENT[WEAPON_THUMPER], 0.25)
const BLAST_SMOKE_HOSTILE = mixRgb(SMOKE_LIT, VERMILION, 0.25)
const TRAIL_SMOKE = mixRgb(SMOKE_LIT, ACCENT[WEAPON_THUMPER], 0.35)
const GRAPPLE_PALE = mixRgb(MAGENTA, WHITE, 0.3)
const SHELL_GLOW = mixRgb(ACCENT[WEAPON_THUMPER], WHITE, 0.25)

/**
 * The viewmodel keeps an empty object of this name in the world scene, at the world point that draws where its
 * muzzle is. Local tracers start there. MUZZLE_VIEW is the fallback when it is missing: each weapon's muzzle in
 * the viewmodel camera's space (right, up, forward, meters), re-projected through the world camera.
 */
const MUZZLE_NAME = 'vm-muzzle-world'
const MUZZLE_VIEW = [0.13, -0.115, 0.78, 0.14, -0.13, 0.62, 0.15, -0.14, 0.6, 0.13, -0.12, 0.85]

// ---- shaders -------------------------------------------------------------------------------------------------------

const OUTPUT_CHUNKS = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`

const PARTICLE_VERT = /* glsl */ `
attribute vec4 aP0;  // spawn position, spawn time
attribute vec4 aV0;  // velocity, life in seconds
attribute vec4 aDyn; // gravity, drag per second, size at birth, size at death (meters)
attribute vec4 aC0;  // color at birth, streak length in seconds of travel
attribute vec4 aC1;  // color at death, mode
attribute vec4 aAux; // floor height for the bounce, seed, brightness or opacity, spin in radians per second
uniform float uTime;
uniform float uPx;   // world size of one pixel at one meter of depth
uniform float uFog;
varying vec2 vUv;
varying vec3 vC0;
varying vec3 vC1;
varying vec4 vK;     // mode, age over life, brightness or opacity or facet shade, seed
varying float vFog;

void main() {
    vUv = position.xy;
    vC0 = aC0.rgb;
    vC1 = aC1.rgb;
    vK = vec4(0.0);
    vFog = 1.0;
    float age = uTime - aP0.w;
    float t = age / aV0.w;
    if (age < 0.0 || t >= 1.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float g = aDyn.x;
    float k = aDyn.y;
    float floorY = aAux.x;
    vec3 p;
    vec3 v;
    if (k > 0.001) {
        // Linear drag with gravity: velocity decays toward the terminal fall.
        float e = exp(-k * age);
        vec3 vt = vec3(0.0, -g / k, 0.0);
        p = aP0.xyz + (aV0.xyz - vt) * ((1.0 - e) / k) + vt * age;
        v = (aV0.xyz - vt) * e + vt;
        if (p.y < floorY) {
            p.y = floorY;
            v = vec3(0.0);
        }
    } else {
        p = aP0.xyz + aV0.xyz * age + vec3(0.0, -0.5 * g * age * age, 0.0);
        v = aV0.xyz + vec3(0.0, -g * age, 0.0);
        float h = aP0.y - floorY;
        if (g > 0.0 && h > 0.0 && floorY > -1e8) {
            // One real bounce: solve the fall for the moment of contact, fly a second, lower arc, then rest.
            float tHit = (aV0.y + sqrt(aV0.y * aV0.y + 2.0 * g * h)) / g;
            if (age > tHit) {
                vec3 hit = vec3(aP0.x + aV0.x * tHit, floorY, aP0.z + aV0.z * tHit);
                vec3 v2 = vec3(aV0.x * 0.55, (g * tHit - aV0.y) * 0.4, aV0.z * 0.55);
                float a2 = age - tHit;
                float tRest = 2.0 * v2.y / g;
                float a3 = min(a2, tRest);
                p = hit + v2 * a3 + vec3(0.0, -0.5 * g * a3 * a3, 0.0);
                v = a2 < tRest ? v2 + vec3(0.0, -g * a3, 0.0) : vec3(0.0);
            }
        }
    }
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float px = max(-mv.z, 0.05) * uPx;
    float size = mix(aDyn.z, aDyn.w, t);
    float mode = aC1.w;
    float k3 = aAux.z;
    vec2 off;
    if (mode < 0.5) {
        vec3 vv = (viewMatrix * vec4(v, 0.0)).xyz;
        float sp = length(vv.xy);
        vec2 d2 = sp > 1e-4 ? vv.xy / sp : vec2(1.0, 0.0);
        // Never thinner than a pixel and a bit, or distant sparks crawl; the lost width is paid back in brightness.
        float w = max(size, 1.3 * px);
        float len = max(w, sp * aC0.w);
        off = d2 * ((position.x - 1.0) * 0.5 * len) + vec2(-d2.y, d2.x) * (position.y * 0.5 * w);
        k3 *= size / w;
    } else {
        float a = aAux.y * 6.2832 + age * aAux.w;
        float c = cos(a);
        float s = sin(a);
        off = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * (0.5 * size);
        // A chip has no normal: a slow flicker reads as a plate tumbling through the light.
        if (mode < 1.5) k3 = 0.72 + 0.28 * sin(age * aAux.w * 2.3 + aAux.y * 40.0);
    }
    mv.xy += off;
    gl_Position = projectionMatrix * mv;
    vK = vec4(mode, t, k3, aAux.y);
    vFog = exp(-uFog * max(-mv.z, 0.0));
}
`

const PARTICLE_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vC0;
varying vec3 vC1;
varying vec4 vK;
varying float vFog;

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x);
    float b = mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x);
    return mix(a, b, f.y);
}

void main() {
    float t = vK.y;
    vec4 c;
    if (vK.x < 0.5) {
        // Spark: a hard sliver, brightest at the head. White hot, then its color, then dull red, then gone.
        // Clamped: with multisampling a varying is extrapolated past the quad's edge, and sqrt of a negative is
        // a NaN that the bloom would smear over the whole frame.
        float across = 1.0 - abs(vUv.y);
        float along = clamp(vUv.x * 0.5 + 0.5, 0.0, 1.0);
        float shape = smoothstep(0.0, 0.35, across) * (0.15 + 0.85 * along * sqrt(along));
        float heat = 1.0 - t;
        vec3 col = mix(vC1, vC0, smoothstep(0.1, 0.65, heat));
        float peak = max(vC0.r, max(vC0.g, vC0.b));
        col = mix(col, vec3(peak), 0.7 * smoothstep(0.78, 1.0, heat));
        c = vec4(col * (shape * smoothstep(0.0, 0.25, heat) * vK.z), 0.0);
    } else if (vK.x < 1.5) {
        c = vec4(vC0 * vK.z, 1.0);
    } else {
        // Puff: a flat disc with a noisy rim that is eaten from the outside in. No soft falloff anywhere.
        float n = vnoise(vUv * 1.7 + vK.w * 31.0);
        float body = (1.0 - dot(vUv, vUv)) * (0.5 + 0.8 * n);
        float cut = mix(0.06, 0.8, t * sqrt(max(t, 0.0)));
        float m = smoothstep(cut, cut + fwidth(body) * 1.5 + 0.01, body);
        float lit = step(0.0, vUv.y * 0.8 + n - 0.5);
        vec3 col = mix(vC0, vC1, t) * (0.8 + 0.2 * lit);
        float a = m * vK.z * (1.0 - 0.6 * smoothstep(0.5, 1.0, t));
        c = vec4(col * a, a);
    }
    c *= vFog;
    if (c.r + c.g + c.b + c.a < 0.003) discard;
    gl_FragColor = c;
    ${OUTPUT_CHUNKS}
}
`

const STREAK_VERT = /* glsl */ `
attribute vec4 aA; // from, spawn time
attribute vec4 aB; // to, speed in m/s (tracers)
attribute vec4 aK; // streak length m, width m, fade or life s, kind (0 tracer, 1 beam)
attribute vec4 aC; // color, charge
uniform float uTime;
uniform float uPx;
uniform float uFog;
varying vec4 vCol;   // color, brightness
varying vec4 vGeo;   // meters along the beam, meters across, 0..1 along the drawn piece, -1..1 across it
varying vec4 vBeam;  // core half width, helix radius, helix line half width, age over life
varying vec3 vMisc;  // kind, age, fog (times the beam's fade near the eye)

void main() {
    vCol = vec4(0.0);
    vGeo = vec4(0.0);
    vBeam = vec4(0.0);
    vMisc = vec3(0.0);
    float age = uTime - aA.w;
    vec3 d = aB.xyz - aA.xyz;
    float total = length(d);
    vec3 dir = d / max(total, 1e-4);
    float kind = aK.w;
    float s0 = 0.0;
    float s1 = total;
    float bright = 1.0;
    float t = 0.0;
    bool alive = age >= 0.0;
    if (kind < 0.5) {
        // The streak is born already 60% out of the barrel, so even a point-blank shot shows for a frame.
        float head = age * aB.w + aK.x * 0.6;
        s1 = min(head, total);
        s0 = clamp(head - aK.x, 0.0, total);
        alive = alive && s0 < total - 1e-3;
        if (aK.z > 0.0) bright = 1.0 - smoothstep(0.5 * aK.z, 2.0 * aK.z, age);
    } else {
        t = age / aK.z;
        alive = alive && t < 1.0;
    }
    if (!alive) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float s = mix(s0, s1, position.x);
    vec4 mv = viewMatrix * vec4(aA.xyz + dir * s, 1.0);
    vec3 vdir = (viewMatrix * vec4(dir, 0.0)).xyz;
    vec3 side = cross(vdir, mv.xyz);
    float sl = length(side);
    side = sl > 1e-6 ? side / sl : vec3(1.0, 0.0, 0.0);
    float px = max(-mv.z, 0.05) * uPx;
    float halfW;
    if (kind < 0.5) {
        // Between 1.5 and 7 pixels wide: visible at range, never a slab in front of the muzzle.
        float want = aK.y * 0.5;
        halfW = clamp(want, 0.75 * px, 3.5 * px);
        bright *= sqrt(min(1.0, want / halfW));
    } else {
        // The beam: a white core that fattens for the flash and then collapses, wrapped in a helix that opens in
        // 30 ms and winds back down onto the core. Sizes are capped in pixels near the eye.
        float flash = 1.0 - smoothstep(0.0, 0.06, age);
        float collapse = (1.0 - t) * (1.0 - t);
        float core = clamp(aK.y * 0.5 * (collapse + 1.6 * flash), 0.6 * px, 9.0 * px);
        float helix = min(aK.y * 4.0 * (1.0 - exp(-age * 30.0)) * (1.0 - smoothstep(0.25, 1.0, t)), 40.0 * px);
        float line = clamp(aK.y * 0.3, 0.9 * px, 4.0 * px);
        halfW = max(core, helix + line) + px;
        vBeam = vec4(core, helix, line, t);
    }
    mv.xyz += side * (position.y * halfW);
    gl_Position = projectionMatrix * mv;
    // Seen end-on from the muzzle the beam's core stacks into a white blob over the target: the core fades in over
    // its first six meters from the eye. It rides in the alpha so the fragment stage can keep the helix, which is
    // what draws the line from the barrel, at no less than 0.4.
    float nearFade = kind < 0.5 ? 1.0 : smoothstep(0.5, 6.0, -mv.z);
    vCol = vec4(aC.rgb, kind < 0.5 ? bright : nearFade);
    vGeo = vec4(s, position.y * halfW, position.x, position.y);
    vMisc = vec3(kind, age, exp(-uFog * max(-mv.z, 0.0)));
}
`

const STREAK_FRAG = /* glsl */ `
varying vec4 vCol;
varying vec4 vGeo;
varying vec4 vBeam;
varying vec3 vMisc;

float strand(float y, float ph, float radius, float line, float kWave) {
    // Distance to the sine a helix draws from the side, corrected for its slope so the line keeps its width.
    float slope = radius * kWave * cos(ph);
    float dist = abs(y - radius * sin(ph)) / sqrt(1.0 + slope * slope);
    // The half that passes behind the core is dimmer: the cue that makes it a helix and not a zigzag.
    return (1.0 - smoothstep(line * 0.6, line, dist)) * (0.55 + 0.45 * cos(ph));
}

void main() {
    vec3 col;
    if (vMisc.x < 0.5) {
        float across = 1.0 - abs(vGeo.w);
        float along = clamp(vGeo.z, 0.0, 1.0);
        col = vCol.rgb * (smoothstep(0.0, 0.4, across) * (0.08 + 0.92 * along * sqrt(along)) * vCol.a);
    } else {
        float t = vBeam.w;
        float age = vMisc.y;
        float y = vGeo.y;
        float core = 1.0 - smoothstep(vBeam.x * 0.55, vBeam.x, abs(y));
        float flash = 1.0 - smoothstep(0.0, 0.06, age);
        col = vec3(1.0, 0.98, 0.95) * core * (7.0 * (1.0 - smoothstep(0.5, 1.0, t)) + 6.0 * flash) * vCol.a;
        // One turn every 1.2 m; the spin speeds up as the radius falls in, like anything that winds down.
        const float K_WAVE = 5.236;
        float ph = vGeo.x * K_WAVE - age * (16.0 + 44.0 * t);
        // Far down the beam a turn is smaller than a pixel: fade the strands out before they alias.
        float fine = 1.0 - smoothstep(0.7, 1.8, fwidth(vGeo.x) * K_WAVE);
        float helix = strand(y, ph, vBeam.y, vBeam.z, K_WAVE) + strand(y, ph + 3.14159, vBeam.y, vBeam.z, K_WAVE);
        col += vCol.rgb * (helix * fine * 9.0 * (1.0 - t) * max(vCol.a, 0.4));
    }
    col *= vMisc.z;
    if (col.r + col.g + col.b < 0.003) discard;
    gl_FragColor = vec4(col, 0.0);
    ${OUTPUT_CHUNKS}
}
`

const MARK_VERT = /* glsl */ `
attribute vec4 aP; // position, spawn time
attribute vec4 aN; // surface normal (zero: face the camera), life in seconds
attribute vec4 aS; // radius at birth, radius at death, kind (0 ring, 1 heat mark), ring thickness in meters
attribute vec4 aC; // color, seed
uniform float uTime;
uniform float uFog;
varying vec2 vUv;
varying vec4 vK;   // kind, age over life, age, seed
varying vec4 vCol; // color, ring thickness over radius
varying float vFog;

void main() {
    vUv = position.xy;
    vK = vec4(0.0);
    vCol = vec4(0.0);
    vFog = 1.0;
    float age = uTime - aP.w;
    float t = age / aN.w;
    if (age < 0.0 || t >= 1.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float radius;
    if (aS.z < 0.5) {
        float u = 1.0 - t;
        radius = mix(aS.y, aS.x, u * u * u);
    } else {
        radius = mix(aS.x, aS.y, smoothstep(0.0, 0.05, age));
    }
    vec4 mv;
    if (dot(aN.xyz, aN.xyz) < 0.01) {
        mv = viewMatrix * vec4(aP.xyz, 1.0);
        mv.xy += position.xy * radius;
    } else {
        vec3 n = aN.xyz;
        vec3 tx = normalize(cross(abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
        vec3 ty = cross(n, tx);
        float a = aC.w * 6.2832;
        vec2 q = vec2(cos(a) * position.x - sin(a) * position.y, sin(a) * position.x + cos(a) * position.y);
        mv = viewMatrix * vec4(aP.xyz + n * 0.012 + (tx * q.x + ty * q.y) * radius, 1.0);
    }
    gl_Position = projectionMatrix * mv;
    vK = vec4(aS.z, t, age, aC.w);
    vCol = vec4(aC.rgb, aS.w / max(radius, 1e-3));
    vFog = exp(-uFog * max(-mv.z, 0.0));
}
`

const MARK_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec4 vK;
varying vec4 vCol;
varying float vFog;

void main() {
    float r = length(vUv);
    float t = vK.y;
    vec4 c;
    if (vK.x < 0.5) {
        float aa = fwidth(r) * 1.5;
        float inner = 1.0 - min(vCol.a, 0.95);
        float band = smoothstep(inner - aa, inner, r) * (1.0 - smoothstep(1.0 - aa, 1.0, r));
        float u = clamp(1.0 - t, 0.0, 1.0);
        c = vec4(vCol.rgb * (band * u * sqrt(u)), 0.0);
    } else {
        // A heat mark, by age: a gold-white core that cools to dull red by 0.6 s, a temper halo that runs from
        // straw to blue and is gone by 3 s, and a scorch that stays until the mark is recycled.
        float age = vK.z;
        // atan(0, 0) is undefined, and the center pixel can land exactly there.
        float ang = r > 1e-4 ? atan(vUv.y, vUv.x) : 0.0;
        float lobes = 0.1 * sin(ang * 2.0 + vK.w * 40.0) + 0.1 * sin(ang * 3.0 + vK.w * 91.0);
        float rr = r * (1.0 + lobes + 0.07 * sin(ang * 5.0 + vK.w * 23.0) + 0.05 * sin(ang * 9.0 + vK.w * 57.0));
        float aa = fwidth(rr) * 1.5 + 0.01;
        float hot = exp(-age / 0.2);
        vec3 glow = mix(vec3(0.54, 0.1, 0.03) * 1.4, vec3(1.0, 0.82, 0.45) * 6.0, hot);
        float coreMask = 1.0 - smoothstep(0.26, 0.46 + aa, rr);
        vec3 emissive = glow * coreMask * (1.0 - smoothstep(0.35, 0.7, age));
        float halo = smoothstep(0.48, 0.55, rr) * (1.0 - smoothstep(0.62, 0.68 + aa, rr));
        float temper = smoothstep(0.5, 3.0, age);
        vec3 haloCol = mix(vec3(0.82, 0.58, 0.18), vec3(0.06, 0.16, 0.42), temper);
        float haloA = 0.3 * halo * smoothstep(0.1, 0.5, age) * (1.0 - smoothstep(1.6, 3.0, age));
        float gone = 1.0 - smoothstep(0.8, 1.0, t);
        float scorchA = 0.5 * (1.0 - smoothstep(0.56, 0.62 + aa, rr)) * gone;
        float a = max(scorchA, haloA);
        vec3 base = mix(vec3(0.028, 0.027, 0.032), haloCol, haloA / max(a, 1e-4));
        c = vec4(base * a + emissive * vCol.rgb, a);
    }
    c *= vFog;
    if (c.r + c.g + c.b + c.a < 0.003) discard;
    gl_FragColor = c;
    ${OUTPUT_CHUNKS}
}
`

const BLAST_VERT = /* glsl */ `
attribute vec4 aP; // center, spawn time
attribute vec4 aR; // radius at birth, radius at death, life s, white hold s
attribute vec4 aC; // accent color, gain
uniform float uTime;
uniform float uFog;
varying vec3 vView;
varying vec4 vCol;
varying vec3 vK;   // age over life, white phase, fog

void main() {
    vView = vec3(0.0);
    vCol = vec4(0.0);
    vK = vec3(0.0);
    float age = uTime - aP.w;
    float t = age / aR.z;
    if (age < 0.0 || t >= 1.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float u = 1.0 - t;
    vec4 mv = viewMatrix * vec4(aP.xyz + position * mix(aR.y, aR.x, u * u), 1.0);
    gl_Position = projectionMatrix * mv;
    vView = mv.xyz;
    vCol = aC;
    vK = vec3(t, 1.0 - step(aR.w, age), exp(-uFog * max(-mv.z, 0.0)));
}
`

const BLAST_FRAG = /* glsl */ `
varying vec3 vView;
varying vec4 vCol;
varying vec3 vK;

void main() {
    // Facet normals from derivatives: the shell is a cut gem, not a ball.
    vec3 n = cross(dFdx(vView), dFdy(vView));
    n *= inversesqrt(max(dot(n, n), 1e-24));
    float facing = min(abs(dot(n, normalize(vView))), 1.0);
    float facet = 0.6 + 0.4 * fract(sin(dot(floor(n * 4.0 + 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float u = clamp(1.0 - vK.x, 0.0, 1.0);
    // White and solid while it holds, then a hollow shell in the accent whose rim is the last thing to go.
    vec3 white = vec3(7.0) * facet;
    vec3 shell = vCol.rgb * (vCol.a * facet * (0.25 + 0.75 * pow(1.0 - facing, 1.5)) * u * u);
    vec3 col = mix(shell, white, vK.y) * vK.z;
    gl_FragColor = vec4(col, 0.0);
    ${OUTPUT_CHUNKS}
}
`

const PROJ_VERT = /* glsl */ `
attribute vec4 aPos;  // position, unused
attribute vec4 aDir;  // unit flight direction, length m
attribute vec4 aCase; // case color, radius m
attribute vec4 aGlow; // glow color, roll in radians
uniform vec3 uSun;
varying vec3 vView;
varying vec3 vCase;
varying vec3 vGlow;
varying vec3 vSunV;
varying float vAx;

void main() {
    vec3 f = aDir.xyz;
    vec3 r = normalize(cross(f, abs(f.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 u = cross(r, f);
    float c = cos(aGlow.w);
    float s = sin(aGlow.w);
    vec2 q = vec2(c * position.x - s * position.z, s * position.x + c * position.z) * aCase.w;
    vec4 mv = viewMatrix * vec4(aPos.xyz + r * q.x + u * q.y + f * (position.y * aDir.w), 1.0);
    gl_Position = projectionMatrix * mv;
    vView = mv.xyz;
    vCase = aCase.rgb;
    vGlow = aGlow.rgb;
    vSunV = (viewMatrix * vec4(uSun, 0.0)).xyz;
    vAx = position.y;
}
`

const PROJ_FRAG = /* glsl */ `
varying vec3 vView;
varying vec3 vCase;
varying vec3 vGlow;
varying vec3 vSunV;
varying float vAx;

void main() {
    vec3 n = cross(dFdx(vView), dFdy(vView));
    n *= inversesqrt(max(dot(n, n), 1e-24));
    float lit = 0.3 + 0.7 * max(dot(n, normalize(vSunV)), 0.0);
    float rim = 1.0 - min(abs(dot(n, normalize(vView))), 1.0);
    rim *= rim * rim;
    vec3 col = vCase * lit + vec3(0.42, 0.57, 0.78) * (0.3 * rim);
    // The core shows through a band around the waist and burns at the tail.
    float band = 1.0 - smoothstep(0.06, 0.08, abs(vAx - 0.03));
    float tail = 1.0 - smoothstep(-0.43, -0.39, vAx);
    col = mix(col, vGlow, max(band, tail));
    gl_FragColor = vec4(col, 1.0);
    ${OUTPUT_CHUNKS}
}
`

const SPEED_VERT = /* glsl */ `
attribute vec4 aSeed; // angle, radius, place along the tube, rank (which streaks show first as speed builds)
uniform vec3 uCam;
uniform vec3 uDir;
uniform vec3 uSide;
uniform vec3 uUp;
uniform float uScroll;
uniform float uAmount;
uniform float uLen;
uniform float uPx;
varying vec3 vClip;
varying vec2 vK; // 0..1 along, brightness

void main() {
    vClip = vec3(0.0, 0.0, 1.0);
    vK = vec2(0.0);
    if (aSeed.w >= uAmount) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    const float TUBE = ${SPEED_TUBE_M.toFixed(1)};
    float ang = aSeed.x * 6.2832;
    float rad = mix(0.9, 2.8, aSeed.y);
    // Streaks hang in the air and the camera flies through them: real parallax, converging where you are headed.
    float z = mod(aSeed.z * TUBE - uScroll, TUBE) - TUBE * 0.12;
    vec3 wp = uCam + uDir * (z + position.x * uLen) + (uSide * cos(ang) + uUp * sin(ang)) * rad;
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    vec3 side = cross((viewMatrix * vec4(uDir, 0.0)).xyz, mv.xyz);
    float sl = length(side);
    side = sl > 1e-6 ? side / sl : vec3(1.0, 0.0, 0.0);
    float px = max(-mv.z, 0.05) * uPx;
    mv.xyz += side * (position.y * clamp(0.005, 0.7 * px, 1.8 * px));
    gl_Position = projectionMatrix * mv;
    float ends = smoothstep(-0.12 * TUBE, 0.0, z) * (1.0 - smoothstep(0.6 * TUBE, 0.88 * TUBE, z));
    vClip = gl_Position.xyw;
    vK = vec2(position.x, ends * (0.45 + 0.55 * aSeed.y) * smoothstep(aSeed.w, aSeed.w + 0.15, uAmount));
}
`

const SPEED_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec3 vClip;
varying vec2 vK;

void main() {
    // The middle of the frame stays clean: the streaks live where peripheral vision reads speed.
    vec2 ndc = vClip.xy / vClip.z;
    float edge = smoothstep(0.4, 0.9, length(ndc * vec2(0.85, 1.0)));
    vec3 col = uColor * (edge * vK.y * max(sin(vK.x * 3.14159), 0.0));
    if (col.r + col.g + col.b < 0.003) discard;
    gl_FragColor = vec4(col, 0.0);
    ${OUTPUT_CHUNKS}
}
`

// ---- registers -----------------------------------------------------------------------------------------------------

// V8 boxes a number on the heap when it is stored in a variable that closures share, when it is passed to a
// function that was not inlined, and when it is returned from one. A few hundred of those a frame is a garbage
// collection every few seconds. So every number this system keeps, or hands from one of its functions to another,
// lives in one Float64Array, and the functions below take colors, vectors, integers and literals: never a number
// computed at the call. Callers put the place in the pen registers, then call.

const R_CLOCK = 0 // seconds, rebased now and then
const R_STAMP = 1 // the clock as a float32: the spawn time a record written now carries
const R_FRESH = 2 // the stamp of the frame being drawn, while the last frame's records are moved onto it
const R_EPOCH = 3
const R_QUALITY = 4 // 1, or 0.5 on low: scales counts and rates
const R_SPEED_AMOUNT = 5
const R_SPEED_SCROLL = 6
const R_SCALE = 7 // radii given to ring(), blast() and heatMark() are multiplied by this; 1 unless a caller sets it
const R_BEAM_WIDTH = 8 // the next Lance beam's width and charge
const R_BEAM_CHARGE = 9
const R_PX = 10 // the pen: where the next effect is born
const R_PY = 11
const R_PZ = 12
const R_NX = 13 // the pen's axis: a surface normal, a shot direction, or zero for "none" (rings then face the eye)
const R_NY = 14
const R_NZ = 15
const R_DX = 16 // randDir's result
const R_DY = 17
const R_DZ = 18
const R_FLOOR_Y = 19 // findFloor's result
const R_FLOOR_NX = 20
const R_FLOOR_NY = 21
const R_FLOOR_NZ = 22
const R_S_MODE = 23 // the look shared by the particles of one burst
const R_S_GRAVITY = 24
const R_S_DRAG = 25
const R_S_STRETCH = 26
const R_S_FLOOR = 27
const R_S_ALPHA = 28
const R_S_SPIN = 29
const R_S_C0 = 30 // r, g, b at birth
const R_S_C1 = 33 // r, g, b at death
const R_ALIVE = 36 // per pool: clock time after which nothing in it is alive and its draw can be skipped
const R_COUNT = 40

const ALIVE_PARTICLES = R_ALIVE
const ALIVE_STREAKS = R_ALIVE + 1
const ALIVE_MARKS = R_ALIVE + 2
const ALIVE_BLASTS = R_ALIVE + 3

/** No particle, ring or blast lives longer than this; a pool's draw is kept on for this long after its last spawn. */
const SHORT_LIFE_S = 1.6

const RAND_COUNT = 8192

// Streak styles: speed m/s, length m, width m, fade or life s, kind (0 tracer, 1 beam).
const STREAK_STITCH = 0
const STREAK_KICK = 1
const STREAK_LANCE = 2
const STREAK_STYLE = [
    STITCH_TRACER_MPS,
    STITCH_TRACER_M,
    STITCH_TRACER_WIDTH_M,
    0,
    0,
    KICK_TRACER_MPS,
    KICK_TRACER_M,
    KICK_TRACER_WIDTH_M,
    KICK_TRACER_FADE_S,
    0,
    0,
    0,
    LANCE_BEAM_WIDTH_M,
    LANCE_BEAM_S,
    1,
]

// Per projectile kind: length m, radius m, roll rad/s, glow gain.
const SHELL_SHAPE = [0.44, 0.085, 9, 2.2, 0.9, 0.045, 0, 9, 0.36, 0.17, 3, 6, 0.18, 0.08, 6, 8]

// ---- instance buffers ----------------------------------------------------------------------------------------------

type Pool = {
    arr: Float32Array
    buf: THREE.InstancedInterleavedBuffer
    stride: number
    count: number
    dirtyMin: number
    dirtyMax: number
    /** Reused: three empties `updateRanges` after each upload, so the same object can go back in. */
    range: { start: number; count: number }
}

function makePool(count: number, stride: number): Pool {
    const arr = new Float32Array(count * stride)
    for (let o = 3; o < arr.length; o += stride) arr[o] = DEAD_TIME
    const buf = new THREE.InstancedInterleavedBuffer(arr, stride)
    buf.setUsage(THREE.DynamicDrawUsage)
    return { arr, buf, stride, count, dirtyMin: count, dirtyMax: -1, range: { start: 0, count: 0 } }
}

function poolTouch(p: Pool, i: number): void {
    if (i < p.dirtyMin) p.dirtyMin = i
    if (i > p.dirtyMax) p.dirtyMax = i
}

function poolFlush(p: Pool): void {
    if (p.dirtyMax < p.dirtyMin) return
    const ranges = p.buf.updateRanges
    if (ranges.length !== 0) {
        // The last range never reached the GPU (first upload, or the draw was skipped): send the whole array.
        ranges.length = 0
    } else {
        p.range.start = p.dirtyMin * p.stride
        p.range.count = (p.dirtyMax - p.dirtyMin + 1) * p.stride
        ranges.push(p.range)
    }
    p.buf.needsUpdate = true
    p.dirtyMin = p.count
    p.dirtyMax = -1
}

function poolClear(p: Pool): void {
    const arr = p.arr
    for (let o = 3; o < arr.length; o += p.stride) arr[o] = DEAD_TIME
    p.dirtyMin = 0
    p.dirtyMax = p.count - 1
}

function instanced(base: THREE.BufferGeometry, pool: Pool, names: string[]): THREE.InstancedBufferGeometry {
    const geo = new THREE.InstancedBufferGeometry()
    geo.setIndex(base.getIndex())
    geo.setAttribute('position', base.getAttribute('position'))
    for (let i = 0; i < names.length; i++) {
        geo.setAttribute(names[i], new THREE.InterleavedBufferAttribute(pool.buf, 4, i * 4))
    }
    geo.instanceCount = pool.count
    return geo
}

function quad(x0: number, x1: number): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([x0, -1, 0, x1, -1, 0, x1, 1, 0, x0, 1, 0]), 3),
    )
    geo.setIndex([0, 1, 2, 0, 2, 3])
    return geo
}

function isCollisionWorld(c: unknown): c is CollisionWorld {
    return typeof c === 'object' && c !== null && 'nodeBox' in c && 'planes' in c
}

// ---- the system ----------------------------------------------------------------------------------------------------

export function createFx(game: Game): System {
    const group = new THREE.Group()
    group.name = 'fx'
    game.scene.add(group)

    const uTime = { value: 0 }
    const uPx = { value: 0.001 }
    const uFog = { value: 0 }

    // Additive where alpha is 0, opaque where it is 1: one blend state for sparks, chips, puffs and scorches.
    function blended(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
        return new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms,
            transparent: true,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
        })
    }

    function addMesh(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, order: number): THREE.Mesh {
        const mesh = new THREE.Mesh(geo, mat)
        mesh.name = name
        // Instances live anywhere in the level; the shaders clip dead ones, so there is nothing to cull against.
        mesh.frustumCulled = false
        mesh.renderOrder = order
        mesh.visible = false
        group.add(mesh)
        return mesh
    }

    const centered = quad(-1, 1)
    const ribbon = quad(0, 1)

    const particles = makePool(PARTICLE_COUNT, PARTICLE_STRIDE)
    const particleMesh = addMesh(
        'fx-particles',
        instanced(centered, particles, ['aP0', 'aV0', 'aDyn', 'aC0', 'aC1', 'aAux']),
        blended(PARTICLE_VERT, PARTICLE_FRAG, { uTime, uPx, uFog }),
        13,
    )

    const streaks = makePool(STREAK_COUNT, STREAK_STRIDE)
    const streakMesh = addMesh(
        'fx-streaks',
        instanced(ribbon, streaks, ['aA', 'aB', 'aK', 'aC']),
        blended(STREAK_VERT, STREAK_FRAG, { uTime, uPx, uFog }),
        12,
    )

    const marks = makePool(MARK_DECALS + MARK_RINGS, MARK_STRIDE)
    const markMaterial = blended(MARK_VERT, MARK_FRAG, { uTime, uFog })
    // Marks lie on surfaces: pull them toward the eye in depth so they never fight the wall they sit on.
    markMaterial.polygonOffset = true
    markMaterial.polygonOffsetFactor = -2
    markMaterial.polygonOffsetUnits = -4
    markMaterial.side = THREE.DoubleSide
    const markMesh = addMesh('fx-marks', instanced(centered, marks, ['aP', 'aN', 'aS', 'aC']), markMaterial, 10)

    const blasts = makePool(BLAST_COUNT, BLAST_STRIDE)
    const blastMesh = addMesh(
        'fx-blasts',
        instanced(new THREE.IcosahedronGeometry(1, 1), blasts, ['aP', 'aR', 'aC']),
        blended(BLAST_VERT, BLAST_FRAG, { uTime, uFog }),
        11,
    )

    // A six-sided shell lathed around its flight axis: ogive nose, straight case, boat tail.
    const shellProfile = [
        new THREE.Vector2(0, 0.5),
        new THREE.Vector2(0.55, 0.32),
        new THREE.Vector2(1, 0.1),
        new THREE.Vector2(1, -0.36),
        new THREE.Vector2(0.72, -0.5),
        new THREE.Vector2(0, -0.5),
    ]
    const shells = makePool(PROJ_MAX, PROJ_STRIDE)
    const shellMaterial = new THREE.ShaderMaterial({
        vertexShader: PROJ_VERT,
        fragmentShader: PROJ_FRAG,
        uniforms: { uSun: { value: new THREE.Vector3(SUN_X, SUN_Y, SUN_Z) } },
        side: THREE.DoubleSide,
    })
    const shellGeometry = instanced(new THREE.LatheGeometry(shellProfile, 6), shells, [
        'aPos',
        'aDir',
        'aCase',
        'aGlow',
    ])
    const shellMesh = addMesh('fx-projectiles', shellGeometry, shellMaterial, 0)

    const speedSeeds = new Float32Array(SPEED_LINES * 4)
    const speedCam = new THREE.Vector3()
    const speedDir = new THREE.Vector3(0, 0, -1)
    const speedSide = new THREE.Vector3(1, 0, 0)
    const speedUp = new THREE.Vector3(0, 1, 0)
    const uScroll = { value: 0 }
    const uAmount = { value: 0 }
    const uLen = { value: 0.5 }
    const speedGeometry = new THREE.InstancedBufferGeometry()
    speedGeometry.setIndex(ribbon.getIndex())
    speedGeometry.setAttribute('position', ribbon.getAttribute('position'))
    speedGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(speedSeeds, 4))
    speedGeometry.instanceCount = SPEED_LINES
    const speedMaterial = blended(SPEED_VERT, SPEED_FRAG, {
        uCam: { value: speedCam },
        uDir: { value: speedDir },
        uSide: { value: speedSide },
        uUp: { value: speedUp },
        uScroll,
        uAmount,
        uLen,
        uColor: { value: new THREE.Vector3(BONE.r, BONE.g, BONE.b) },
        uPx,
    })
    // Wind is in front of everything in the world, and behind the viewmodel, which draws in its own pass.
    speedMaterial.depthTest = false
    const speedMesh = addMesh('fx-speed-lines', speedGeometry, speedMaterial, 14)

    // Lights are always in the scene at zero intensity: changing the light count would recompile every lit shader
    // in the middle of a firefight. Slot 0 rides the nearest shell, the rest are flashes.
    const lights: THREE.PointLight[] = []
    const flashStart = new Float64Array(1 + FLASH_LIGHTS)
    const flashLife = new Float64Array(1 + FLASH_LIGHTS)
    const flashPeak = new Float64Array(1 + FLASH_LIGHTS)
    for (let i = 0; i <= FLASH_LIGHTS; i++) {
        const light = new THREE.PointLight(0xffffff, 0, 8, 2)
        light.name = `fx-light-${i}`
        light.castShadow = false
        group.add(light)
        lights.push(light)
        flashStart[i] = DEAD_TIME
        flashLife[i] = 1
    }
    const rider = lights[0]
    rider.distance = 7
    rider.color.setRGB(
        0.5 + 0.5 * ACCENT[WEAPON_THUMPER].r,
        0.5 + 0.5 * ACCENT[WEAPON_THUMPER].g,
        0.5 + 0.5 * ACCENT[WEAPON_THUMPER].b,
    )

    // ---- state ---------------------------------------------------------------------------------------------------

    const R = new Float64Array(R_COUNT)
    R[R_QUALITY] = game.settings.quality > 0 ? 1 : 0.5
    R[R_SCALE] = 1
    R[R_S_FLOOR] = NO_FLOOR
    for (let i = 0; i < 4; i++) R[R_ALIVE + i] = DEAD_TIME

    // The effects' own random numbers (never world.rng, which belongs to the simulation): a table filled once by
    // xorshift32 and read in a ring, so drawing one is an array load that the optimizer always inlines.
    const RAND = new Float32Array(RAND_COUNT)
    let seed = 0x2f6e2b1
    for (let i = 0; i < RAND_COUNT; i++) {
        seed ^= seed << 13
        seed ^= seed >>> 17
        seed ^= seed << 5
        RAND[i] = (seed >>> 0) / 4294967296
    }
    let randAt = 0
    function rnd(): number {
        randAt = (randAt + 1) & (RAND_COUNT - 1)
        return RAND[randAt]
    }

    for (let i = 0; i < SPEED_LINES; i++) {
        speedSeeds[i * 4] = rnd()
        speedSeeds[i * 4 + 1] = rnd()
        speedSeeds[i * 4 + 2] = rnd()
        speedSeeds[i * 4 + 3] = i / SPEED_LINES
    }

    let particleHead = 0
    let streakHead = 0
    let decalHead = 0
    let ringHead = 0
    let blastHead = 0

    const lastCharge = new Float32Array(64) // by actor id: the tracer event does not carry the Lance's charge
    const lastBoost = new Float32Array(64)
    const emitCarry = new Float32Array(64) // by actor id: fractional grind sparks owed
    const pendingStreak = new Int32Array(STREAK_COUNT) // local tracers waiting for this frame's muzzle position
    const pendingWeapon = new Int32Array(STREAK_COUNT)
    let pendingCount = 0

    const trailId = new Int32Array(PROJ_MAX).fill(-1)
    const trailSeen = new Uint8Array(PROJ_MAX)
    const trailPuff = new Float32Array(PROJ_MAX) // meters flown since the last puff, ember, ring
    const trailEmber = new Float32Array(PROJ_MAX)
    const trailRing = new Float32Array(PROJ_MAX)
    const trailX = new Float32Array(PROJ_MAX)
    const trailY = new Float32Array(PROJ_MAX)
    const trailZ = new Float32Array(PROJ_MAX)
    const trailFlownM = new Float32Array(PROJ_MAX) // meters flown since launch
    const trailOffX = new Float32Array(PROJ_MAX) // your own shell: muzzle minus the eye-born launch point
    const trailOffY = new Float32Array(PROJ_MAX)
    const trailOffZ = new Float32Array(PROJ_MAX)

    const trace = makeTrace()
    const traceFrom: Vec3 = v3()
    const traceTo: Vec3 = v3()
    const muzzle = new THREE.Vector3()
    let muzzleNode: THREE.Object3D | null = null
    let muzzleSearch = 0

    // ---- the pen -------------------------------------------------------------------------------------------------

    function penAt(p: Vec3): void {
        R[R_PX] = p.x
        R[R_PY] = p.y
        R[R_PZ] = p.z
    }

    function penAxis(n: Vec3): void {
        R[R_NX] = n.x
        R[R_NY] = n.y
        R[R_NZ] = n.z
    }

    function penUp(): void {
        R[R_NX] = 0
        R[R_NY] = 1
        R[R_NZ] = 0
    }

    function penNoAxis(): void {
        R[R_NX] = 0
        R[R_NY] = 0
        R[R_NZ] = 0
    }

    // ---- particles -----------------------------------------------------------------------------------------------

    function styleColors(c0: Rgb, gain0: number, c1: Rgb, gain1: number): void {
        R[R_S_C0] = c0.r * gain0
        R[R_S_C0 + 1] = c0.g * gain0
        R[R_S_C0 + 2] = c0.b * gain0
        R[R_S_C1] = c1.r * gain1
        R[R_S_C1 + 1] = c1.g * gain1
        R[R_S_C1 + 2] = c1.b * gain1
    }

    /** Sparks fall under `gravity` and never bounce unless the caller then sets R_S_FLOOR. */
    function styleSparks(c0: Rgb, gain0: number, c1: Rgb, gain1: number, gravity: number): void {
        styleColors(c0, gain0, c1, gain1)
        R[R_S_MODE] = MODE_SPARK
        R[R_S_GRAVITY] = gravity
        R[R_S_DRAG] = 0
        R[R_S_STRETCH] = 0.035
        R[R_S_FLOOR] = NO_FLOOR
        R[R_S_ALPHA] = 1
        R[R_S_SPIN] = 0
    }

    function styleChips(c: Rgb, shade: number): void {
        styleColors(c, shade, c, shade)
        R[R_S_MODE] = MODE_CHIP
        R[R_S_GRAVITY] = 16
        R[R_S_DRAG] = 0
        R[R_S_STRETCH] = 0
        R[R_S_FLOOR] = NO_FLOOR
        R[R_S_ALPHA] = 1
        R[R_S_SPIN] = 14
    }

    function stylePuffs(c0: Rgb, gain0: number, c1: Rgb, gain1: number, alpha: number, dragPerS: number): void {
        styleColors(c0, gain0, c1, gain1)
        R[R_S_MODE] = MODE_PUFF
        R[R_S_GRAVITY] = -0.6 // warm air: puffs drift up
        R[R_S_DRAG] = dragPerS
        R[R_S_STRETCH] = 0
        R[R_S_FLOOR] = NO_FLOOR
        R[R_S_ALPHA] = alpha
        R[R_S_SPIN] = 0.8
    }

    /**
     * Claims the next particle, writes the current style into it and returns its offset in particles.arr. The caller
     * writes what differs per particle: position at +0..2, velocity at +4..6, life at +7, sizes at +10 and +11.
     */
    function claim(): number {
        const i = particleHead
        particleHead = (i + 1) % PARTICLE_COUNT
        const a = particles.arr
        const o = i * PARTICLE_STRIDE
        a[o + 3] = R[R_STAMP]
        a[o + 8] = R[R_S_GRAVITY]
        a[o + 9] = R[R_S_DRAG]
        a[o + 12] = R[R_S_C0]
        a[o + 13] = R[R_S_C0 + 1]
        a[o + 14] = R[R_S_C0 + 2]
        a[o + 15] = R[R_S_STRETCH]
        a[o + 16] = R[R_S_C1]
        a[o + 17] = R[R_S_C1 + 1]
        a[o + 18] = R[R_S_C1 + 2]
        a[o + 19] = R[R_S_MODE]
        a[o + 20] = R[R_S_FLOOR]
        a[o + 21] = rnd()
        a[o + 22] = R[R_S_ALPHA]
        a[o + 23] = R[R_S_SPIN] * (rnd() * 2 - 1)
        poolTouch(particles, i)
        R[ALIVE_PARTICLES] = R[R_CLOCK] + SHORT_LIFE_S
        return o
    }

    /**
     * A random unit direction into R_DX..R_DZ, around the pen's axis: the whole sphere at bias 0, the hemisphere at
     * 1, a tighter cone above that.
     */
    function randDir(bias: number): void {
        const u = rnd() * 2 - 1
        const phi = rnd() * TAU
        const s = Math.sqrt(1 - u * u)
        const x = s * Math.cos(phi) + R[R_NX] * bias
        const y = u + R[R_NY] * bias
        const z = s * Math.sin(phi) + R[R_NZ] * bias
        const l = Math.sqrt(x * x + y * y + z * z)
        if (l < 1e-5) {
            R[R_DX] = R[R_NX]
            R[R_DY] = R[R_NY]
            R[R_DZ] = R[R_NZ]
            return
        }
        R[R_DX] = x / l
        R[R_DY] = y / l
        R[R_DZ] = z / l
    }

    /** A count scaled by the quality setting, never below one. */
    function scaled(n: number): number {
        const k = (n * R[R_QUALITY] + 0.5) | 0
        return k < 1 ? 1 : k
    }

    /** n particles of the current style thrown from the pen around its axis. */
    function burst(
        n: number,
        bias: number,
        speedLo: number,
        speedHi: number,
        lifeLo: number,
        lifeHi: number,
        size0: number,
        size1: number,
    ): void {
        const a = particles.arr
        for (let i = 0; i < n; i++) {
            randDir(bias)
            const sp = speedLo + (speedHi - speedLo) * rnd()
            const o = claim()
            a[o] = R[R_PX]
            a[o + 1] = R[R_PY]
            a[o + 2] = R[R_PZ]
            a[o + 4] = R[R_DX] * sp
            a[o + 5] = R[R_DY] * sp
            a[o + 6] = R[R_DZ] * sp
            a[o + 7] = lifeLo + (lifeHi - lifeLo) * rnd()
            a[o + 10] = size0 * (0.7 + 0.6 * rnd())
            a[o + 11] = size1
        }
    }

    // ---- streaks, marks, blasts, lights --------------------------------------------------------------------------

    /**
     * A tracer or a beam from `from` to `to` in one of the STREAK_ styles. `lower` drops the start below the eye.
     * The Lance takes its width and charge from R_BEAM_WIDTH and R_BEAM_CHARGE. Returns the streak's index.
     */
    function addStreak(style: number, from: Vec3, to: Vec3, lower: boolean, c: Rgb, gain: number): number {
        const i = streakHead
        streakHead = (i + 1) % STREAK_COUNT
        const s = style * 5
        const beam = STREAK_STYLE[s + 4] === 1
        const speed = STREAK_STYLE[s]
        const length = STREAK_STYLE[s + 1]
        const fade = STREAK_STYLE[s + 3]
        const fy = lower ? from.y - 0.14 : from.y
        const a = streaks.arr
        const o = i * STREAK_STRIDE
        a[o] = from.x
        a[o + 1] = fy
        a[o + 2] = from.z
        a[o + 3] = R[R_STAMP]
        a[o + 4] = to.x
        a[o + 5] = to.y
        a[o + 6] = to.z
        a[o + 7] = speed
        a[o + 8] = length
        a[o + 9] = beam ? R[R_BEAM_WIDTH] : STREAK_STYLE[s + 2]
        a[o + 10] = fade
        a[o + 11] = beam ? 1 : 0
        a[o + 12] = c.r * gain
        a[o + 13] = c.g * gain
        a[o + 14] = c.b * gain
        a[o + 15] = beam ? R[R_BEAM_CHARGE] : 0
        let lifeS = fade
        if (!beam) {
            const dx = to.x - from.x
            const dy = to.y - fy
            const dz = to.z - from.z
            lifeS = (Math.sqrt(dx * dx + dy * dy + dz * dz) + length) / speed
            if (fade > 0 && fade * 2 < lifeS) lifeS = fade * 2
        }
        const until = R[R_CLOCK] + lifeS + 0.1
        if (until > R[ALIVE_STREAKS]) R[ALIVE_STREAKS] = until
        poolTouch(streaks, i)
        return i
    }

    /** One mark at the pen: `flat` lays it on the surface whose normal is the pen's axis, else it faces the eye. */
    function writeMark(
        i: number,
        kind: number,
        flat: boolean,
        radius0: number,
        radius1: number,
        lifeS: number,
        thicknessM: number,
        c: Rgb,
        gain: number,
    ): void {
        const a = marks.arr
        const o = i * MARK_STRIDE
        a[o] = R[R_PX]
        a[o + 1] = R[R_PY]
        a[o + 2] = R[R_PZ]
        a[o + 3] = R[R_STAMP]
        a[o + 4] = flat ? R[R_NX] : 0
        a[o + 5] = flat ? R[R_NY] : 0
        a[o + 6] = flat ? R[R_NZ] : 0
        a[o + 7] = lifeS
        a[o + 8] = radius0 * R[R_SCALE]
        a[o + 9] = radius1 * R[R_SCALE]
        a[o + 10] = kind
        a[o + 11] = thicknessM
        a[o + 12] = c.r * gain
        a[o + 13] = c.g * gain
        a[o + 14] = c.b * gain
        a[o + 15] = rnd()
        const until = R[R_CLOCK] + lifeS + 0.1
        if (until > R[ALIVE_MARKS]) R[ALIVE_MARKS] = until
        poolTouch(marks, i)
    }

    /** An expanding ring at the pen: flat on the pen's axis, or facing the eye. */
    function ring(
        flat: boolean,
        radius0: number,
        radius1: number,
        lifeS: number,
        thicknessM: number,
        c: Rgb,
        gain: number,
    ): void {
        const i = MARK_DECALS + ringHead
        ringHead = (ringHead + 1) % MARK_RINGS
        writeMark(i, MARK_RING, flat, radius0, radius1, lifeS, thicknessM, c, gain)
    }

    /** A heat mark at the pen, on the surface the pen's axis is the normal of. */
    function heatMark(radiusM: number): void {
        const i = decalHead
        decalHead = (decalHead + 1) % MARK_DECALS
        writeMark(i, MARK_HEAT, true, radiusM * 0.4, radiusM, HEAT_MARK_S, 0, WHITE, 1)
    }

    /** The faceted shell at the pen: white for `whiteS`, then the color as a hollow shell until `lifeS`. */
    function blast(radius0: number, radius1: number, lifeS: number, whiteS: number, c: Rgb, gain: number): void {
        const i = blastHead
        blastHead = (i + 1) % BLAST_COUNT
        const a = blasts.arr
        const o = i * BLAST_STRIDE
        a[o] = R[R_PX]
        a[o + 1] = R[R_PY]
        a[o + 2] = R[R_PZ]
        a[o + 3] = R[R_STAMP]
        a[o + 4] = radius0 * R[R_SCALE]
        a[o + 5] = radius1 * R[R_SCALE]
        a[o + 6] = lifeS
        a[o + 7] = whiteS
        a[o + 8] = c.r
        a[o + 9] = c.g
        a[o + 10] = c.b
        a[o + 11] = gain
        const until = R[R_CLOCK] + lifeS + 0.1
        if (until > R[ALIVE_BLASTS]) R[ALIVE_BLASTS] = until
        poolTouch(blasts, i)
    }

    /**
     * Lights a flash at the pen, pushed `outM` along its axis, with the dimmest of the flash lights. Peak is in
     * candela, radius in meters.
     */
    function flash(c: Rgb, peak: number, radiusM: number, lifeS: number, outM: number): void {
        let pick = 1
        let dimmest = Infinity
        for (let i = 1; i <= FLASH_LIGHTS; i++) {
            const left = 1 - (R[R_CLOCK] - flashStart[i]) / flashLife[i]
            const now = left > 0 ? flashPeak[i] * left * left : 0
            if (now < dimmest) {
                dimmest = now
                pick = i
            }
        }
        if (peak < dimmest) return
        const light = lights[pick]
        light.position.x = R[R_PX] + R[R_NX] * outM
        light.position.y = R[R_PY] + R[R_NY] * outM
        light.position.z = R[R_PZ] + R[R_NZ] * outM
        light.color.r = c.r
        light.color.g = c.g
        light.color.b = c.b
        light.distance = radiusM
        flashStart[pick] = R[R_CLOCK]
        flashLife[pick] = lifeS
        flashPeak[pick] = peak
    }

    /**
     * The first surface straight below the pen, walkable or not, looking from `liftM` above it down to `dropM`
     * below it. True when there is one: its height is then in R_FLOOR_Y and its normal in R_FLOOR_NX..NZ.
     */
    function findFloor(liftM: number, dropM: number): boolean {
        const col = game.world.level.col
        if (!isCollisionWorld(col)) return false
        traceFrom.x = R[R_PX]
        traceFrom.y = R[R_PY] + liftM
        traceFrom.z = R[R_PZ]
        traceTo.x = R[R_PX]
        traceTo.y = R[R_PY] - dropM
        traceTo.z = R[R_PZ]
        traceRay(col, trace, traceFrom, traceTo)
        if (trace.fraction >= 1 || trace.startSolid) return false
        R[R_FLOOR_Y] = trace.endpos.y
        R[R_FLOOR_NX] = trace.normal.x
        R[R_FLOOR_NY] = trace.normal.y
        R[R_FLOOR_NZ] = trace.normal.z
        return true
    }

    function isFriendly(actorId: number): boolean {
        const actors = game.world.actors
        const local = actors[game.localActor]
        const other = actors[actorId]
        return local !== undefined && other !== undefined && other.team === local.team
    }

    function fireColor(weapon: number, actorId: number): Rgb {
        const w = weapon >= 0 && weapon < WEAPON_COUNT ? weapon : WEAPON_STITCH
        return isFriendly(actorId) ? FIRE[w] : ACCENT[w]
    }

    // ---- effects -------------------------------------------------------------------------------------------------

    /**
     * Motes thrown off the first stretch of a Lance beam, from the pen toward the point in the pen's axis registers:
     * what is left hanging in the air when the helix has wound down.
     */
    function lanceMotes(c: Rgb): void {
        const fx = R[R_PX]
        const fy = R[R_PY]
        const fz = R[R_PZ]
        const dx = R[R_NX] - fx
        const dy = R[R_NY] - fy
        const dz = R[R_NZ] - fz
        const total = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (total < 1) return
        const reach = total < 40 ? total : 40
        styleSparks(c, 4, ACCENT[WEAPON_LANCE], 1.2, 0)
        R[R_S_DRAG] = 2.5
        R[R_S_STRETCH] = 0.02
        penNoAxis()
        const a = particles.arr
        const n = scaled(22)
        for (let i = 0; i < n; i++) {
            const s = (1.5 + (reach - 1.5) * rnd()) / total
            randDir(0)
            const sp = 0.8 + 2.2 * rnd()
            const o = claim()
            a[o] = fx + dx * s
            a[o + 1] = fy + dy * s
            a[o + 2] = fz + dz * s
            a[o + 4] = R[R_DX] * sp
            a[o + 5] = R[R_DY] * sp
            a[o + 6] = R[R_DZ] * sp
            a[o + 7] = 0.3 + 0.4 * rnd()
            a[o + 10] = 0.022
            a[o + 11] = 0
        }
    }

    function tracer(e: Extract<SimEvent, { type: 'tracer' }>): void {
        const local = e.actor === game.localActor
        const c = fireColor(e.weapon, e.actor)
        // Other actors fire from the eye in the simulation; drawn from there a tracer would leave their face.
        const lower = !local
        let index = -1
        if (e.weapon === WEAPON_STITCH) {
            index = addStreak(STREAK_STITCH, e.from, e.to, lower, c, 6)
        } else if (e.weapon === WEAPON_KICKSHOT) {
            index = addStreak(STREAK_KICK, e.from, e.to, lower, c, 8)
        } else if (e.weapon === WEAPON_LANCE) {
            const known = e.actor >= 0 && e.actor < lastCharge.length
            const charge = known && lastCharge[e.actor] > LANCE_MIN_CHARGE ? lastCharge[e.actor] : LANCE_MIN_CHARGE
            // Thicker the faster the shooter was: the beam shows the speed bonus the damage got.
            R[R_BEAM_WIDTH] = LANCE_BEAM_WIDTH_M * charge * (1 + 0.5 * (known ? lastBoost[e.actor] : 0))
            R[R_BEAM_CHARGE] = charge
            index = addStreak(
                STREAK_LANCE,
                e.from,
                e.to,
                lower,
                isFriendly(e.actor) ? LANCE_HELIX : ACCENT[WEAPON_LANCE],
                1,
            )
            if (!local) {
                penAt(e.from)
                R[R_PY] -= 0.14
                penAxis(e.to)
                lanceMotes(c)
            }
        }
        if (local && index >= 0 && pendingCount < pendingStreak.length) {
            pendingStreak[pendingCount] = index
            pendingWeapon[pendingCount] = e.weapon
            pendingCount++
        }
    }

    function impact(e: Extract<SimEvent, { type: 'impact' }>): void {
        const n = e.normal
        const surface = SURFACE[e.mat] ?? SURFACE[0]
        const iron = e.mat === MAT_IRON
        const w = e.weapon
        const hot = w >= 0 && w < WEAPON_COUNT ? FIRE[w] : GOLD
        penAt(e.pos)
        penAxis(n)

        if (w === WEAPON_THUMPER) {
            // The explosion event carries the show; a wall or ceiling still keeps its burn.
            if (n.y <= 0.7) heatMark(0.55)
            return
        }
        heatMark(w === WEAPON_LANCE ? 0.2 : w === WEAPON_KICKSHOT ? 0.06 : 0.085)
        // Sparks and chips land on whatever is below the hit: on the surface itself when it is a floor.
        const floor = n.y > 0.7 || findFloor(0, 4)
        const floorY = n.y > 0.7 ? e.pos.y + 0.01 : floor ? R[R_FLOOR_Y] + 0.01 : NO_FLOOR
        R[R_PX] += n.x * 0.03
        R[R_PY] += n.y * 0.03
        R[R_PZ] += n.z * 0.03

        if (w === WEAPON_LANCE) {
            styleSparks(hot, 6, DULL_RED, 1.5, 11)
            R[R_S_FLOOR] = floorY
            burst(scaled(iron ? 22 : 14), 1.1, 4, 15, 0.3, 0.7, 0.03, 0.012)
            styleChips(surface, 0.9)
            R[R_S_FLOOR] = floorY
            burst(scaled(4), 1.4, 2.5, 7, 0.5, 0.9, 0.06, 0.02)
            stylePuffs(surface, 0.95, surface, 0.6, 0.5, 4)
            burst(2, 2, 1, 2.6, 0.3, 0.42, 0.3, 0.62)
            ring(true, 0.08, 0.75, 0.18, 0.06, hot, 5)
            flash(ACCENT[WEAPON_LANCE], 60, 9, 0.2, 0.3)
            return
        }
        const pellet = w === WEAPON_KICKSHOT
        styleSparks(iron ? GOLD : hot, 5, DULL_RED, 1.4, 12)
        R[R_S_FLOOR] = floorY
        burst(scaled((pellet ? 3 : 5) + (iron ? 4 : 0)), 1.2, 2.5, 8, 0.2, 0.5, 0.022, 0.01)
        if (!iron) {
            styleChips(surface, 0.9)
            R[R_S_FLOOR] = floorY
            burst(pellet ? 1 : 2, 1.4, 1.5, 5, 0.45, 0.8, 0.045, 0.015)
        }
        if (!pellet || rnd() < 0.5) {
            stylePuffs(surface, 0.95, surface, 0.6, 0.45, 5)
            burst(1, 3, 0.8, 1.8, 0.22, 0.32, 0.12, 0.36)
        }
    }

    function hit(e: Extract<SimEvent, { type: 'hit' }>): void {
        const w = e.weapon
        const base = w >= 0 && w < WEAPON_COUNT ? FIRE[w] : VERMILION
        const c = e.crit ? GOLD : base
        let n = 4
        if (w !== WEAPON_KICKSHOT) n = 6 + (((e.damage < 100 ? e.damage : 100) * 0.08 + 0.5) | 0)
        if (e.killed) n += 10
        penAt(e.pos)
        // Most of the spray comes back along the shot, the way a round sheds its jacket on armor.
        R[R_NX] = -e.dir.x
        R[R_NY] = -e.dir.y
        R[R_NZ] = -e.dir.z
        styleSparks(c, e.crit ? 7 : 5, DULL_RED, 1.5, 9)
        burst(scaled(n), 1.3, 3, 9, 0.2, 0.42, 0.024, 0.01)
        penAxis(e.dir)
        burst(scaled(3), 2.5, 4, 10, 0.15, 0.3, 0.02, 0.01)
        if (e.crit) ring(false, 0.1, 0.55, 0.16, 0.05, GOLD, 6)
    }

    function explosion(e: Extract<SimEvent, { type: 'explosion' }>): void {
        const radius = e.radius
        const hostile = e.actor < 0
        const c = hostile ? VERMILION : fireColor(WEAPON_THUMPER, e.actor)
        const a = particles.arr

        penAt(e.pos)
        penUp()
        R[R_SCALE] = radius
        blast(0.3, 0.6, BLAST_S, BLAST_WHITE_S, c, 10)
        flash(hostile ? BLAST_LIGHT_HOSTILE : BLAST_LIGHT, 110, 14, 0.24, 0.3)
        // A thin ring facing the eye: the shock front in the air.
        ring(false, 0.1, 0.72, 0.16, 0.07, WHITE, 2.5)

        const floor = findFloor(0.3, 2.2)
        if (floor) {
            // On the ground: the shock ring out to the blast radius, the burn, and what the blast digs up.
            R[R_PY] = R[R_FLOOR_Y]
            R[R_NX] = R[R_FLOOR_NX]
            R[R_NY] = R[R_FLOOR_NY]
            R[R_NZ] = R[R_FLOOR_NZ]
            ring(true, 0.15, 1, SHOCK_RING_S, 0.22, c, 5)
            const burn = radius * 0.42
            R[R_SCALE] = burn < 1.6 ? burn : 1.6
            heatMark(1)
            R[R_SCALE] = 1
            penUp()
            R[R_PY] += 0.1
            styleChips(SURFACE[1], 0.85)
            R[R_S_FLOOR] = R[R_FLOOR_Y] + 0.01
            burst(scaled(9), 1.6, 3, 9, 0.6, 1.1, 0.07, 0.025)
        } else {
            ring(false, 0.15, 1, SHOCK_RING_S, 0.22, c, 5)
        }
        R[R_SCALE] = 1

        penAt(e.pos)
        penUp()
        R[R_PY] += 0.1
        styleSparks(c, 7, DULL_RED, 1.6, 13)
        if (floor) R[R_S_FLOOR] = R[R_FLOOR_Y] + 0.01
        burst(scaled(24), 0.45, 5, 15, 0.35, 0.8, 0.04, 0.012)

        // Smoke as flat discs that erode: gone inside half a second, so the fight stays readable.
        stylePuffs(hostile ? BLAST_SMOKE_HOSTILE : BLAST_SMOKE, 1, SMOKE_SHADE, 0.7, 0.72, 3.2)
        const puffs = scaled(10)
        const r = radius * 0.12
        for (let i = 0; i < puffs; i++) {
            randDir(0.5)
            const sp = 1.5 + 3 * rnd()
            const o = claim()
            a[o] = e.pos.x + R[R_DX] * r
            a[o + 1] = e.pos.y + R[R_DY] * r
            a[o + 2] = e.pos.z + R[R_DZ] * r
            a[o + 4] = R[R_DX] * sp
            a[o + 5] = R[R_DY] * sp
            a[o + 6] = R[R_DZ] * sp
            a[o + 7] = 0.36 + 0.2 * rnd()
            a[o + 10] = radius * (0.14 + 0.08 * rnd())
            a[o + 11] = radius * (0.38 + 0.14 * rnd())
        }
    }

    function landing(e: Extract<SimEvent, { type: 'land' }>): void {
        const actor = game.world.actors[e.actor]
        if (actor === undefined || e.impact < LAND_DUST_MPS) return
        const over = e.impact - LAND_DUST_MPS < 14 ? (e.impact - LAND_DUST_MPS) / 14 : 1
        const a = particles.arr
        const x = actor.pos.x
        const y = actor.pos.y + 0.02
        const z = actor.pos.z
        // Dust is thrown outward along the ground, a ring of it for a hard landing.
        stylePuffs(SURFACE[0], 0.9, SURFACE[1], 0.8, 0.4, 4.5)
        const puffs = scaled((2 + 5 * over) | 0)
        for (let i = 0; i < puffs; i++) {
            const ang = rnd() * TAU
            const sp = 1.5 + 3.5 * over * rnd()
            const cx = Math.cos(ang)
            const cz = Math.sin(ang)
            const o = claim()
            a[o] = x + cx * 0.3
            a[o + 1] = y + 0.08
            a[o + 2] = z + cz * 0.3
            a[o + 4] = cx * sp
            a[o + 5] = 0.5
            a[o + 6] = cz * sp
            a[o + 7] = 0.26 + 0.14 * rnd()
            a[o + 10] = 0.14
            a[o + 11] = 0.34 + 0.2 * over
        }
        if (e.impact < LAND_RING_MPS) return
        penAt(actor.pos)
        R[R_PY] = y
        if (actor.groundNormal.y > 0.1) penAxis(actor.groundNormal)
        else penUp()
        ring(true, 0.3, LAND_RING_M, LAND_RING_S, 0.07, CHALK, 2.2)
        penUp()
        R[R_PY] = y + 0.05
        styleChips(SURFACE[1], 0.9)
        R[R_S_FLOOR] = y
        const chips = ((e.impact - LAND_RING_MPS) * 0.8 + 2) | 0
        burst(scaled(chips < 10 ? chips : 10), 1.2, 2, 5, 0.4, 0.7, 0.05, 0.02)
    }

    function jumped(e: Extract<SimEvent, { type: 'jump' }>): void {
        const actor = game.world.actors[e.actor]
        if (actor === undefined) return
        if (e.kind === 'double') {
            penAt(actor.pos)
            R[R_PY] += 0.02
            penUp()
            ring(true, 0.12, DOUBLE_JUMP_RING_M, DOUBLE_JUMP_RING_S, 0.05, CHALK, 3.5)
            R[R_NY] = -1
            styleSparks(CHALK, 3, BONE, 0.6, 6)
            burst(scaled(6), 0.6, 1.5, 4, 0.12, 0.22, 0.02, 0.008)
        } else if (e.kind === 'wall') {
            const n = actor.wallNormal
            if (n.x * n.x + n.z * n.z < 0.25) return
            R[R_PX] = actor.pos.x - n.x * (HULL_RADIUS + 0.04)
            R[R_PY] = actor.pos.y + 0.2
            R[R_PZ] = actor.pos.z - n.z * (HULL_RADIUS + 0.04)
            R[R_NX] = n.x
            R[R_NY] = 0.2
            R[R_NZ] = n.z
            styleSparks(GOLD, 5, DULL_RED, 1.4, 12)
            burst(scaled(6), 1.5, 3, 7, 0.2, 0.4, 0.024, 0.01)
        }
    }

    /** Grind sparks for every actor that is sliding or on a wall, at a rate that follows its speed. */
    function grind(): void {
        const dt = game.frame.dt
        const alpha = game.frame.alpha
        const actors = game.world.actors
        const count = actors.length < emitCarry.length ? actors.length : emitCarry.length
        const arr = particles.arr
        for (let i = 0; i < count; i++) {
            const a = actors[i]
            if (!a.alive || !(a.sliding || a.wallRunning)) {
                emitCarry[i] = 0
                continue
            }
            const speed = Math.sqrt(a.vel.x * a.vel.x + a.vel.z * a.vel.z)
            if (speed < 2) continue
            const rate = a.sliding ? SLIDE_SPARKS_PER_S * (speed < 24 ? speed / 12 : 2) : WALL_SPARKS_PER_S
            emitCarry[i] += rate * R[R_QUALITY] * dt
            if (emitCarry[i] < 1) continue
            const x = a.prevPos.x + (a.pos.x - a.prevPos.x) * alpha
            const y = a.prevPos.y + (a.pos.y - a.prevPos.y) * alpha
            const z = a.prevPos.z + (a.pos.z - a.prevPos.z) * alpha
            const hx = a.vel.x / speed
            const hz = a.vel.z / speed
            // The same cheat as the viewmodel's lens: your own sparks are born ahead of the contact point and
            // carried along with you, or they would all be under and behind the camera. Other actors shed theirs
            // at the feet, where a spectator expects them.
            const local = i === game.localActor
            const carryLo = local ? 0.72 : 0.3
            const carrySpan = local ? 0.32 : 0.35
            styleSparks(GOLD, 5, DULL_RED, 1.4, 12)
            if (a.sliding) {
                R[R_S_FLOOR] = y + 0.01
                while (emitCarry[i] >= 1) {
                    emitCarry[i] -= 1
                    const side = rnd() < 0.5 ? -1 : 1
                    const lat = side * (0.22 + 0.4 * rnd())
                    const ahead = local ? 0.9 + 1.5 * rnd() : -0.2 + 0.8 * rnd()
                    const out = side * (0.5 + 2.2 * rnd())
                    const carry = speed * (carryLo + carrySpan * rnd())
                    const o = claim()
                    arr[o] = x + hx * ahead - hz * lat
                    arr[o + 1] = y + 0.04
                    arr[o + 2] = z + hz * ahead + hx * lat
                    arr[o + 4] = hx * carry - hz * out
                    arr[o + 5] = 1.4 + 3 * rnd()
                    arr[o + 6] = hz * carry + hx * out
                    arr[o + 7] = 0.25 + 0.3 * rnd()
                    arr[o + 10] = 0.03 + 0.012 * rnd()
                    arr[o + 11] = 0.008
                }
            } else {
                const n = a.wallNormal
                while (emitCarry[i] >= 1) {
                    emitCarry[i] -= 1
                    // Thrown off the panel at the feet: away from the wall, then down.
                    const ahead = local ? 1.3 + 1.8 * rnd() : 0.7 * rnd()
                    const off = 0.6 + 2.2 * rnd()
                    const carry = speed * (carryLo + carrySpan * rnd())
                    const o = claim()
                    arr[o] = x - n.x * (HULL_RADIUS + 0.03) + hx * ahead
                    arr[o + 1] = y + 0.08 + 0.35 * rnd()
                    arr[o + 2] = z - n.z * (HULL_RADIUS + 0.03) + hz * ahead
                    arr[o + 4] = hx * carry + n.x * off
                    arr[o + 5] = 0.8 + 2.4 * rnd()
                    arr[o + 6] = hz * carry + n.z * off
                    arr[o + 7] = 0.22 + 0.25 * rnd()
                    arr[o + 10] = 0.02 + 0.01 * rnd()
                    arr[o + 11] = 0.008
                }
            }
        }
    }

    /** The trail slot of a projectile id, claiming a free one for an id not seen before. -1 when all are taken. */
    function shellSlot(id: number): number {
        let free = -1
        for (let i = 0; i < PROJ_MAX; i++) {
            if (trailId[i] === id) return i
            if (trailId[i] < 0 && free < 0) free = i
        }
        if (free >= 0) trailId[free] = -2 - id // claimed, not yet placed: the caller sees the mismatch and starts it
        return free
    }

    /** Draws every live projectile at its interpolated position and lays its trail by distance flown. */
    function projectiles(): void {
        const alpha = game.frame.alpha
        const paused = game.paused
        const list = game.world.projectiles
        const arr = shells.arr
        const pa = particles.arr
        const cam = game.camera.position
        const clock = R[R_CLOCK]
        const quality = R[R_QUALITY]
        let n = 0
        let nearest = Infinity
        let lightX = 0
        let lightY = 0
        let lightZ = 0
        trailSeen.fill(0)
        for (let i = 0; i < list.length && n < PROJ_MAX; i++) {
            const p = list[i]
            if (!p.alive) continue
            let x = p.prevPos.x + (p.pos.x - p.prevPos.x) * alpha
            let y = p.prevPos.y + (p.pos.y - p.prevPos.y) * alpha
            let z = p.prevPos.z + (p.pos.z - p.prevPos.z) * alpha
            const speed = Math.sqrt(p.vel.x * p.vel.x + p.vel.y * p.vel.y + p.vel.z * p.vel.z)
            const dx = speed > 1e-4 ? p.vel.x / speed : 0
            const dy = speed > 1e-4 ? p.vel.y / speed : 0
            const dz = speed > 1e-4 ? p.vel.z / speed : -1
            const kind = p.kind === PROJ_BOLT || p.kind === PROJ_MORTAR || p.kind === PROJ_MOTE ? p.kind : PROJ_THUMPER
            const thumper = kind === PROJ_THUMPER
            const friendly = thumper && isFriendly(p.ownerActor)
            const glow = thumper ? (friendly ? SHELL_GLOW : ACCENT[WEAPON_THUMPER]) : VERMILION
            const shell = thumper ? BONE : SHELL_BLACK
            const shade = thumper ? 0.6 : 1
            const s = kind * 4
            const gain = SHELL_SHAPE[s + 3]
            // Your own shell would sit on the crosshair with its smoke between you and the blast: it trails late and
            // thin, and is drawn leaving the gun.
            const mine = thumper && p.ownerActor === game.localActor

            const slot = shellSlot(p.id)
            let moved = 0
            if (slot >= 0) {
                trailSeen[slot] = 1
                if (trailId[slot] !== p.id) {
                    trailId[slot] = p.id
                    trailEmber[slot] = 0
                    trailFlownM[slot] = 0
                    trailX[slot] = x
                    trailY[slot] = y
                    trailZ[slot] = z
                    if (mine) {
                        // Nothing for the first four meters: the launch is the gun's to show, not the smoke's.
                        trailPuff[slot] = -SHELL_LOCAL_CLEAR_M
                        trailRing[slot] = -SHELL_LOCAL_CLEAR_M
                        muzzleWorld(WEAPON_THUMPER)
                        trailOffX[slot] = muzzle.x - x
                        trailOffY[slot] = muzzle.y - y
                        trailOffZ[slot] = muzzle.z - z
                    } else {
                        trailPuff[slot] = 0
                        // The first ring leaves with the shell: the launch reads from behind the gun.
                        trailRing[slot] = SHELL_RING_EVERY_M - 0.8
                        trailOffX[slot] = 0
                        trailOffY[slot] = 0
                        trailOffZ[slot] = 0
                    }
                }
                if (!paused) {
                    const mx = x - trailX[slot]
                    const my = y - trailY[slot]
                    const mz = z - trailZ[slot]
                    moved = Math.sqrt(mx * mx + my * my + mz * mz)
                    trailX[slot] = x
                    trailY[slot] = y
                    trailZ[slot] = z
                    trailFlownM[slot] += moved
                }
                // The simulation fires from the eye; the drawn shell starts at the muzzle and joins the true path
                // over its first three meters.
                const join = 1 - Math.min(1, trailFlownM[slot] / SHELL_JOIN_M)
                x += trailOffX[slot] * join
                y += trailOffY[slot] * join
                z += trailOffZ[slot] * join
            }
            // A shell is born at the eye, so the camera starts inside it: it grows in over its first two meters
            // and reads as leaving the muzzle, never as a wall of case filling the view.
            const ex = x - cam.x
            const ey = y - cam.y
            const ez = z - cam.z
            const eyeT = Math.min(1, Math.max(0, (Math.sqrt(ex * ex + ey * ey + ez * ez) - 0.7) / 1.5))
            const grow = eyeT * eyeT * (3 - 2 * eyeT)
            const o = n * PROJ_STRIDE
            arr[o] = x
            arr[o + 1] = y
            arr[o + 2] = z
            arr[o + 3] = kind
            arr[o + 4] = dx
            arr[o + 5] = dy
            arr[o + 6] = dz
            arr[o + 7] = SHELL_SHAPE[s] * grow
            arr[o + 8] = shell.r * shade
            arr[o + 9] = shell.g * shade
            arr[o + 10] = shell.b * shade
            arr[o + 11] = SHELL_SHAPE[s + 1] * grow
            arr[o + 12] = glow.r * gain
            arr[o + 13] = glow.g * gain
            arr[o + 14] = glow.b * gain
            arr[o + 15] = (clock * SHELL_SHAPE[s + 2] + p.id) % TAU
            n++

            if (thumper) {
                const cx = x - cam.x
                const cy = y - cam.y
                const cz = z - cam.z
                const d = cx * cx + cy * cy + cz * cz
                if (d < nearest) {
                    nearest = d
                    lightX = x - dx * 0.3
                    lightY = y - dy * 0.3
                    lightZ = z - dz * 0.3
                }
            }

            if (slot < 0 || paused) continue
            // A recycled id or a teleport is not a trail.
            if (moved > 4 || kind === PROJ_MOTE) continue
            const tx = x - dx * 0.24
            const ty = y - dy * 0.24
            const tz = z - dz * 0.24
            trailPuff[slot] += moved
            trailEmber[slot] += moved
            trailRing[slot] += moved
            R[R_NX] = -dx
            R[R_NY] = -dy
            R[R_NZ] = -dz
            if (thumper || kind === PROJ_MORTAR) {
                if (thumper) stylePuffs(TRAIL_SMOKE, 1.15, SMOKE_SHADE, 0.8, mine ? 0.3 : 0.62, 2.5)
                else stylePuffs(SHELL_BLACK, 2, SHELL_BLACK, 1, 0.6, 2.5)
                while (trailPuff[slot] >= SHELL_PUFF_EVERY_M) {
                    trailPuff[slot] -= SHELL_PUFF_EVERY_M
                    const back = trailPuff[slot]
                    randDir(1.5)
                    const q = claim()
                    pa[q] = tx - dx * back
                    pa[q + 1] = ty - dy * back
                    pa[q + 2] = tz - dz * back
                    pa[q + 4] = R[R_DX] * 1.2
                    pa[q + 5] = R[R_DY] * 1.2
                    pa[q + 6] = R[R_DZ] * 1.2
                    pa[q + 7] = (mine ? 0.5 : 1) * SHELL_TRAIL_S * (0.75 + 0.25 * rnd())
                    pa[q + 10] = 0.13
                    pa[q + 11] = 0.36 + 0.14 * rnd()
                }
            }
            styleSparks(glow, 5, thumper ? ACCENT[WEAPON_THUMPER] : DULL_RED, 1.2, 5)
            const emberEvery = SHELL_EMBER_EVERY_M / quality
            while (trailEmber[slot] >= emberEvery) {
                trailEmber[slot] -= emberEvery
                const back = trailEmber[slot]
                randDir(2.2)
                const sp = 2 + 4 * rnd()
                const q = claim()
                pa[q] = tx - dx * back
                pa[q + 1] = ty - dy * back
                pa[q + 2] = tz - dz * back
                pa[q + 4] = R[R_DX] * sp
                pa[q + 5] = R[R_DY] * sp
                pa[q + 6] = R[R_DZ] * sp
                pa[q + 7] = 0.18 + 0.2 * rnd()
                pa[q + 10] = 0.022
                pa[q + 11] = 0.006
            }
            if (thumper) {
                R[R_NX] = dx
                R[R_NY] = dy
                R[R_NZ] = dz
                while (trailRing[slot] >= SHELL_RING_EVERY_M) {
                    trailRing[slot] -= SHELL_RING_EVERY_M
                    const back = trailRing[slot]
                    R[R_PX] = tx - dx * back
                    R[R_PY] = ty - dy * back
                    R[R_PZ] = tz - dz * back
                    ring(true, 0.1, 0.42, 0.3, 0.035, glow, 3)
                }
            }
        }
        for (let i = 0; i < PROJ_MAX; i++) if (trailSeen[i] === 0) trailId[i] = -1

        shellGeometry.instanceCount = n
        shellMesh.visible = n > 0
        if (n > 0) {
            shells.dirtyMin = 0
            shells.dirtyMax = n - 1
        }

        if (nearest < Infinity) {
            rider.position.x = lightX
            rider.position.y = lightY
            rider.position.z = lightZ
            // A slight flutter: the light of something burning, not of a lamp.
            rider.intensity = 9 + 2.5 * Math.sin(clock * 47) * Math.sin(clock * 31)
        } else {
            rider.intensity = 0
        }
    }

    /** Where the local viewmodel's muzzle is drawn, as a world point, into `muzzle`. */
    function muzzleWorld(weapon: number): void {
        if (muzzleNode === null && --muzzleSearch <= 0) {
            // The viewmodel may be created after this system; look again now and then, not on every shot.
            muzzleNode = game.scene.getObjectByName(MUZZLE_NAME) ?? null
            muzzleSearch = 240
        }
        if (muzzleNode !== null) {
            muzzle.copy(muzzleNode.position)
            return
        }
        // The two cameras have different fields of view: scale the offsets so the world point projects where a
        // viewmodel's muzzle would be drawn.
        const cam = game.camera
        cam.updateMatrixWorld()
        const w = weapon >= 0 && weapon < WEAPON_COUNT ? weapon : 0
        const pw = cam.projectionMatrix.elements
        const pv = game.viewCamera.projectionMatrix.elements
        muzzle.x = (MUZZLE_VIEW[w * 3] * pv[0]) / pw[0]
        muzzle.y = (MUZZLE_VIEW[w * 3 + 1] * pv[5]) / pw[5]
        muzzle.z = -MUZZLE_VIEW[w * 3 + 2]
        muzzle.applyMatrix4(cam.matrixWorld)
    }

    /** Local tracers were written from the eye; now that the viewmodel has moved, start them at its muzzle. */
    function resolvePending(): void {
        if (pendingCount === 0) return
        const a = streaks.arr
        let weapon = -1
        for (let i = 0; i < pendingCount; i++) {
            if (pendingWeapon[i] !== weapon) {
                weapon = pendingWeapon[i]
                muzzleWorld(weapon)
            }
            const o = pendingStreak[i] * STREAK_STRIDE
            a[o] = muzzle.x
            a[o + 1] = muzzle.y
            a[o + 2] = muzzle.z
            if (weapon === WEAPON_LANCE) {
                R[R_PX] = muzzle.x
                R[R_PY] = muzzle.y
                R[R_PZ] = muzzle.z
                R[R_NX] = a[o + 4]
                R[R_NY] = a[o + 5]
                R[R_NZ] = a[o + 6]
                lanceMotes(FIRE[WEAPON_LANCE])
            }
        }
        pendingCount = 0
    }

    function windStreaks(): void {
        const dt = game.frame.dt
        const a = game.world.actors[game.localActor]
        let target = 0
        let speed = 0
        if (a !== undefined && a.alive && !game.paused) {
            speed = Math.sqrt(a.vel.x * a.vel.x + a.vel.y * a.vel.y + a.vel.z * a.vel.z)
            const s = (speed - SPEED_LINES_FROM_MPS) / (SPEED_LINES_FULL_MPS - SPEED_LINES_FROM_MPS)
            target = (s < 0 ? 0 : s > 1 ? 1 : s) * R[R_QUALITY]
        }
        const amount = R[R_SPEED_AMOUNT] + (target - R[R_SPEED_AMOUNT]) * (1 - Math.exp(-dt / 0.15))
        R[R_SPEED_AMOUNT] = amount
        if (amount < 0.01 || a === undefined) {
            speedMesh.visible = false
            return
        }
        speedMesh.visible = true
        if (speed > 1) {
            const dx = a.vel.x / speed
            const dy = a.vel.y / speed
            const dz = a.vel.z / speed
            // side = dir x up, up2 = side x dir: the frame the tube of streaks is built on.
            let sx = 1
            let sz = 0
            const flat = Math.sqrt(dx * dx + dz * dz)
            if (flat > 0.1) {
                sx = -dz / flat
                sz = dx / flat
            }
            speedDir.x = dx
            speedDir.y = dy
            speedDir.z = dz
            speedSide.x = sx
            speedSide.y = 0
            speedSide.z = sz
            speedUp.x = -sz * dy
            speedUp.y = sz * dx - sx * dz
            speedUp.z = sx * dy
        }
        const cam = game.camera.position
        speedCam.x = cam.x
        speedCam.y = cam.y
        speedCam.z = cam.z
        R[R_SPEED_SCROLL] = (R[R_SPEED_SCROLL] + speed * dt) % SPEED_TUBE_M
        uScroll.value = R[R_SPEED_SCROLL]
        uAmount.value = amount
        // As long as the distance covered in a 22nd of a second: a streak is the wind's motion blur.
        uLen.value = 0.25 + speed * 0.045
    }

    /**
     * Events are stamped with the clock of the frame before the one that first draws them. Moving the stamp to the
     * drawing frame's time means every effect is seen from its very first instant, whatever the frame rate.
     */
    function restamp(p: Pool): void {
        const arr = p.arr
        const stride = p.stride
        const stale = R[R_STAMP]
        const fresh = R[R_FRESH]
        for (let i = p.dirtyMin; i <= p.dirtyMax; i++) {
            const o = i * stride + 3
            if (arr[o] === stale) arr[o] = fresh
        }
    }

    /** Moves every stored time back, before a float32 clock loses the sub-millisecond steps the shaders animate on. */
    function rebase(): void {
        const pools = [particles, streaks, marks, blasts]
        for (const p of pools) {
            const arr = p.arr
            for (let o = 3; o < arr.length; o += p.stride) {
                if (arr[o] > DEAD_TIME * 0.5) arr[o] -= REBASE_AT_S
            }
            p.dirtyMin = 0
            p.dirtyMax = p.count - 1
        }
        R[R_EPOCH] += REBASE_AT_S
        R[R_STAMP] = Math.fround(R[R_STAMP] - REBASE_AT_S)
        for (let i = 0; i < 4; i++) R[R_ALIVE + i] -= REBASE_AT_S
        for (let i = 0; i <= FLASH_LIGHTS; i++) flashStart[i] -= REBASE_AT_S
    }

    function clearAll(): void {
        poolClear(particles)
        poolClear(streaks)
        poolClear(marks)
        poolClear(blasts)
        for (let i = 0; i < 4; i++) R[R_ALIVE + i] = DEAD_TIME
        pendingCount = 0
        trailId.fill(-1)
        emitCarry.fill(0)
        lastCharge.fill(0)
        lastBoost.fill(0)
        for (let i = 0; i <= FLASH_LIGHTS; i++) {
            flashStart[i] = DEAD_TIME
            lights[i].intensity = 0
        }
        shellGeometry.instanceCount = 0
        shellMesh.visible = false
        R[R_SPEED_AMOUNT] = 0
        R[R_SCALE] = 1
        // A new world may come with a new viewmodel marker.
        muzzleNode = null
        muzzleSearch = 0
    }

    // ---- the System ----------------------------------------------------------------------------------------------

    return {
        onEvent(e: SimEvent): void {
            switch (e.type) {
                case 'fire': {
                    if (e.actor >= 0 && e.actor < lastCharge.length) {
                        const a = game.world.actors[e.actor]
                        const v =
                            a === undefined ? 0 : Math.sqrt(a.vel.x * a.vel.x + a.vel.y * a.vel.y + a.vel.z * a.vel.z)
                        lastCharge[e.actor] = e.charge
                        lastBoost[e.actor] = v < 8 ? 0 : v > 20 ? 1 : (v - 8) / 12
                    }
                    if (e.actor === game.localActor) break
                    // Nobody draws another actor's viewmodel, so their muzzle flash is ours to make.
                    const c = fireColor(e.weapon, e.actor)
                    const big = e.weapon !== WEAPON_STITCH
                    R[R_PX] = e.origin.x + e.dir.x * 0.6
                    R[R_PY] = e.origin.y + e.dir.y * 0.6 - 0.14
                    R[R_PZ] = e.origin.z + e.dir.z * 0.6
                    penAxis(e.dir)
                    if (big) blast(0.05, 0.34, 0.06, 0.02, c, 5)
                    else blast(0.05, 0.2, 0.04, 0.02, c, 5)
                    styleSparks(c, 5, DULL_RED, 1.2, 6)
                    burst(scaled(big ? 7 : 3), 3, 5, 13, 0.08, 0.18, 0.02, 0.008)
                    break
                }
                case 'tracer':
                    tracer(e)
                    break
                case 'impact':
                    impact(e)
                    break
                case 'hit':
                    hit(e)
                    break
                case 'explosion':
                    explosion(e)
                    break
                case 'land':
                    landing(e)
                    break
                case 'jump':
                    jumped(e)
                    break
                case 'slideStart': {
                    const a = game.world.actors[e.actor]
                    if (a === undefined) break
                    penAt(a.pos)
                    penUp()
                    R[R_PY] += 0.05
                    styleSparks(GOLD, 5, DULL_RED, 1.4, 12)
                    R[R_S_FLOOR] = a.pos.y + 0.01
                    burst(scaled(8), 0.9, 2, 6, 0.2, 0.45, 0.024, 0.008)
                    stylePuffs(SURFACE[0], 0.9, SURFACE[1], 0.8, 0.35, 4)
                    burst(2, 0.6, 0.8, 2, 0.25, 0.35, 0.14, 0.4)
                    break
                }
                case 'mantle': {
                    const a = game.world.actors[e.actor]
                    if (a === undefined) break
                    // Chips off the lip the hands land on.
                    R[R_PX] = (a.mantleFrom.x + a.mantleTo.x) * 0.5
                    R[R_PY] = a.mantleTo.y + 0.05
                    R[R_PZ] = (a.mantleFrom.z + a.mantleTo.z) * 0.5
                    penUp()
                    styleChips(CHALK, 0.9)
                    R[R_S_FLOOR] = a.mantleTo.y
                    burst(4, 1.2, 1.5, 3.5, 0.4, 0.6, 0.04, 0.015)
                    break
                }
                case 'grappleAttach': {
                    penAt(e.pos)
                    penNoAxis()
                    styleSparks(GRAPPLE_PALE, 5, MAGENTA, 1.5, 8)
                    burst(scaled(10), 0, 2, 7, 0.15, 0.35, 0.024, 0.008)
                    ring(false, 0.25, 0.96, 0.16, 0.07, MAGENTA, 5)
                    flash(MAGENTA, 16, 6, 0.16, 0)
                    break
                }
                case 'actorDie': {
                    if (e.actor === game.localActor) break
                    const a = game.world.actors[e.actor]
                    if (a === undefined) break
                    penAt(a.pos)
                    R[R_PY] += 1
                    penUp()
                    blast(0.2, 1.1, 0.12, 0.03, CHALK, 5)
                    ring(false, 0.3, 1.8, 0.2, 0.1, CHALK, 4)
                    styleSparks(CHALK, 6, DULL_RED, 1.5, 11)
                    if (findFloor(0, 4)) R[R_S_FLOOR] = R[R_FLOOR_Y] + 0.01
                    burst(scaled(36), 0.4, 3, 11, 0.35, 0.8, 0.03, 0.01)
                    break
                }
                default:
                    break
            }
        },

        frame(f: Frame): void {
            if (f.time - R[R_EPOCH] > REBASE_AT_S) rebase()
            const clock = f.time - R[R_EPOCH]
            R[R_FRESH] = Math.fround(clock)
            restamp(particles)
            restamp(streaks)
            restamp(marks)
            restamp(blasts)
            R[R_CLOCK] = clock
            R[R_STAMP] = R[R_FRESH]

            uTime.value = clock
            const heightPx = game.renderer.domElement.height
            uPx.value = 2 / (game.camera.projectionMatrix.elements[5] * (heightPx > 0 ? heightPx : 1080))
            const fog = game.scene.fog
            uFog.value = fog instanceof THREE.FogExp2 ? fog.density : 0

            resolvePending()
            if (!game.paused) grind()
            projectiles()
            windStreaks()

            for (let i = 1; i <= FLASH_LIGHTS; i++) {
                const left = 1 - (clock - flashStart[i]) / flashLife[i]
                lights[i].intensity = left > 0 ? flashPeak[i] * left * left : 0
            }

            poolFlush(particles)
            poolFlush(streaks)
            poolFlush(marks)
            poolFlush(blasts)
            poolFlush(shells)
            particleMesh.visible = clock < R[ALIVE_PARTICLES]
            streakMesh.visible = clock < R[ALIVE_STREAKS]
            markMesh.visible = clock < R[ALIVE_MARKS]
            blastMesh.visible = clock < R[ALIVE_BLASTS]
        },

        onWorld(): void {
            clearAll()
        },

        settingsChanged(): void {
            R[R_QUALITY] = game.settings.quality > 0 ? 1 : 0.5
        },
    }
}
