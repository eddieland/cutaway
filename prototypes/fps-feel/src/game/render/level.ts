// The level as you see it: brushes turned into two meshes, one material, one sun, a fill light, fog and a backdrop.
//
// Phase 1 look: the grey room as a sunlit hall under a glass roof. Bone walls, a mid-gray floor, slate for whatever
// you climb or ride, and three signals that are never used for anything else: verdigris panels you wall-run, dark
// beams edged in magenta that you grapple (the edges go hot inside rope range), and amber tape on goals and drops.
// Every face carries the same world-space grid, 1 m lines with a bolder one every 4 m, so distance, height and speed
// can be read off any surface.
//
// Build, once per world (docs/ART.md, "Lighting rig" and "Materials"):
// - every brush face is cut on a world-aligned grid, so vertices are dense enough to carry baked light and faces that
//   meet share their cuts;
// - cells buried in another brush, repeated by a coplanar one, or facing out of the level's bounds are dropped;
// - each vertex gets ambient occlusion from a fixed fan of short traceRay probes: it scales the fill, never the sun;
// - each cell records how far it is from the free edges of its face (a drop, not a seam and not an inside corner):
//   that is the catch-light on every ledge, the chalk border of a panel and the hot trim of a beam.
// The sun's shadow map is fitted to the level once and rendered once: nothing in it ever moves.

import * as THREE from 'three'

import { brushPolygons, buildCollision, makeTrace, traceRay } from '../../sim/collide.ts'
import { MAT_ACCENT, MAT_BEAM, MAT_FLOOR, MAT_PANEL, MAT_TRIM, MAT_WALL } from '../../sim/level.ts'
import type { Vec3 } from '../../sim/math.ts'
import { v3 } from '../../sim/math.ts'
import type { Brush, Level, SimEvent } from '../../sim/types.ts'
import { SURF_NODRAW, WEAPON_KICKSHOT, WEAPON_LANCE, WEAPON_STITCH, WEAPON_THUMPER } from '../../sim/types.ts'
import type { Frame, Game, System } from '../api.ts'

// ---- the look, in numbers -----------------------------------------------------------------------------------------

/** Render-only material for the underside of a roof: glass you see the sky through, in an iron lattice. */
const MAT_SKYLIGHT = 6
const MAT_COUNT = 7

// Indexed by the level's material index (sim/level.ts). ART.md's ceramic, deck and iron; the slate and the amber are
// the grey room's own.
const PALETTE: readonly number[] = [
    0x5f5d59, // floor: deck gray, well under the ceramic: at half the wall's value or less the walls read as walls
    0xd9d5cc, // wall: ceramic
    0x68707c, // trim: slate, cooler and a step darker than the floor it stands on
    0xd39a45, // accent: amber
    0x19c2a8, // panel: verdigris, "ride"
    0x2a2e36, // beam: iron
    0x2a2e36, // skylight lattice: iron
]
const ROUGHNESS: readonly number[] = [0.85, 0.75, 0.6, 0.7, 0.4, 0.5, 0.5]
const CHALK = 0xfff6dc
const MAGENTA = 0xff3dcb // "fling"

/**
 * Direction toward the sun. ART.md's azimuth (ahead and 40 degrees left of the first view, which here looks east)
 * but 50 degrees up, not 18: under a roof 26 m up, last light would leave the whole floor in the walls' shadow. At 50
 * the north and east walls shade the trench and the deck, and the middle of the hall, the straight and the far walls
 * stand in the light.
 */
const SUN_DIR = new THREE.Vector3(0.492, 0.766, -0.413).normalize()
// Warm white, not ART.md's deep last-light orange: under that this room is an orange room. Shadows still go blue.
const SUN_COLOR = 0xfff0dc
const SUN_INTENSITY = 4.4
// A glass roof is a very large soft light: the fill is strong, so shade is a cool mid-gray you can read a route
// through, and the baked occlusion, which scales only this, shows in every corner.
// The neutral tone map takes 0.04 off everything, so shade has to sit well above that to keep its form.
const FILL_SKY = 0xcfddf5
// Blue from below as well as above: with a warm ground term, walls in shade came out a neutral gray.
const FILL_GROUND = 0x5c6880
const FILL_INTENSITY = 2.3
// Extra sky fill on faces that look up: a floor in shade sees the whole sky, a wall half of it at best.
const FLOOR_SKY = 1.0
const BOUNCE = 0.1 // sun bounced back onto faces that look away from it, as a share of the sun (ART.md, "Back fill")

const FOG_COLOR = 0xa9b4c4
const FOG_DENSITY = 0.0045 // FogExp2: 4 percent at 45 m, 15 at 90 m. Haze you feel as depth, never as a wall

const SHADOW_MAP_HIGH = 4096
const SHADOW_MAP_LOW = 2048
const SHADOW_MARGIN_M = 2

const CELL_M = 1 // faces are cut on this grid
const AO_RAYS = 16
const AO_RANGE_M = 3
const AO_LIFT_M = 0.02 // probes start this far off the surface
const AO_CONTRAST = 1.6
const AO_BURIED = -1 // marks a vertex inside another brush until its cell resolves it
// The fallback for a buried corner with no edge to an open one: this share of its cell's open corners.
const AO_BURIED_SHARE = 0.9
const AO_BURIED_ALONE = 0.4 // a cell with no corner in the open: a sliver in a crease
const AO_CREASE_BACK_M = 0.03
const AO_CREASE_MIN = 0.15 // fraction of an edge: nearer the open corner than this, the slope is held
const AO_FILL_MIN = -3
const EDGE_REACH_M = 0.5 // cells this close to a face edge find out whether it is a free edge
const NO_EDGE = 1000 // "no free edge here", as a distance
const SKIN_M = 0.002 // how far off a surface the buried and coplanar tests look
const PROBE_M = 0.01 // how far past an edge the free-edge test looks

const GRAPPLE_RANGE_M = 25 // FEEL: the rope's reach; beam trim inside it burns hot
const RUNNER_REACH_M = 3 // panel rungs light up this close to a wall-running actor
const RUNNER_IN_S = 0.06
const RUNNER_OUT_S = 0.3

// Light thrown on the room by a shot or a blast (ART.md, "Flash lights"): radius in meters, peak strength, seconds.
// Colors are the weapon accents mixed halfway to white: pale is yours.
type Flash = { color: number; radiusM: number; strength: number; lifeS: number }
const FLASH_STITCH: Flash = { color: 0xcff4ff, radiusM: 5, strength: 0.45, lifeS: 0.05 }
const FLASH_KICKSHOT: Flash = { color: 0xffd9a3, radiusM: 9, strength: 1.5, lifeS: 0.09 }
const FLASH_THUMPER: Flash = { color: 0xcdbdff, radiusM: 6, strength: 0.8, lifeS: 0.07 }
const FLASH_LANCE: Flash = { color: 0xa6beff, radiusM: 11, strength: 0.8, lifeS: 0.14 }
const FLASH_EXPLOSION: Flash = { color: 0xe6dcff, radiusM: 12, strength: 1.5, lifeS: 0.2 }
const FLASH_GRAPPLE: Flash = { color: 0xff9ee5, radiusM: 6, strength: 1.2, lifeS: 0.15 }
const FLASH_SLOTS = 2
const FLASH_MUZZLE_M = 0.7 // ahead of the eye, so the light lands on what the gun points at

// ---- shaders ------------------------------------------------------------------------------------------------------

// The backdrop, shared by the dome and by the glass of the roof, so the two can never disagree. A plain gradient:
// zenith to mid blue to a horizon that warms toward the sun's side, the sun as a hard disc with two lobes of glow, and
// nothing below the horizon, so the pit under the gym reads as bottomless.
const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir;

vec3 lvSky(vec3 dir) {
    const vec3 zenith = vec3(0.0242, 0.0630, 0.1845);       // #2B4777
    const vec3 mid = vec3(0.1500, 0.2874, 0.5647);          // #6C92C6
    const vec3 horizonSun = vec3(1.0, 0.6514, 0.3515);      // #FFD3A0
    const vec3 horizonAway = vec3(0.5647, 0.4678, 0.6038);  // #C6B6CC
    const vec3 sunDisc = vec3(1.0, 0.8796, 0.6724);         // #FFF1D6
    const vec3 below = vec3(0.004, 0.005, 0.008);

    float toward = dot(normalize(dir.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))) * 0.5 + 0.5;
    vec3 color = mix(horizonAway, horizonSun, toward * toward);
    color = mix(color, mid, smoothstep(0.0, 0.26, dir.y));      // mid blue by 15 degrees up
    color = mix(color, zenith, smoothstep(0.26, 0.91, dir.y));  // zenith by 65
    float s = max(dot(dir, uSunDir), 0.0);
    // An oversize hard disc, 2.5 degrees, far above the bloom threshold, and two lobes of glow around it.
    color += sunDisc * (6.0 * smoothstep(0.99895, 0.99915, s) + 0.3 * pow(s, 200.0) + 0.12 * pow(s, 8.0));
    return mix(color, below, smoothstep(0.0, -0.12, dir.y));
}
`

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;

void main() {
    vDir = position;
    // Rotation only, so the dome is always centered on the eye, and pinned to the far plane so anything hides it.
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = p.xyww;
}
`

const SKY_FRAGMENT = /* glsl */ `
varying vec3 vDir;
${SKY_GLSL}
void main() {
    gl_FragColor = vec4(lvSky(normalize(vDir)), 1.0);
}
`

const LEVEL_PARS_VERTEX = /* glsl */ `
attribute vec4 aEdge;
attribute vec2 aBake;
varying vec3 vLvPos;
varying vec3 vLvNormal;
varying vec4 vLvEdge;
varying vec2 vLvBake;
`

// The level meshes sit at the origin with no rotation, so object space is world space.
const LEVEL_VERTEX = /* glsl */ `
vLvPos = position;
vLvNormal = normal;
vLvEdge = aEdge;
vLvBake = aBake;
`

const LEVEL_PARS_FRAGMENT = /* glsl */ `
uniform vec3 uMatColor[${MAT_COUNT}];
uniform float uMatRough[${MAT_COUNT}];
uniform vec3 uChalk;
uniform vec3 uMagenta;
uniform vec3 uSunColor;        // color times intensity
uniform vec4 uRunner;          // xyz: a wall-running actor, w: 0..1 glow
uniform vec4 uFlashPos[${FLASH_SLOTS}];   // xyz, radius
uniform vec3 uFlashColor[${FLASH_SLOTS}]; // color times strength
varying vec3 vLvPos;
varying vec3 vLvNormal;
varying vec4 vLvEdge;
varying vec2 vLvBake;
${SKY_GLSL}

// Coverage of lines \`width\` periods wide at every integer of uv, per axis, filtered over the pixel's footprint: at
// a grazing angle or far away the grid becomes its average tone and never moire (Ben Golus's "pristine grid").
vec2 lvGrid(vec2 uv, float width) {
    vec4 d = vec4(dFdx(uv), dFdy(uv));
    vec2 footprint = vec2(length(d.xz), length(d.yw));
    vec2 drawn = clamp(vec2(width), footprint, vec2(0.5));
    vec2 aa = max(footprint, vec2(1e-6)) * 1.5;
    vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
    vec2 line = 1.0 - smoothstep(drawn - aa, drawn + aa, g);
    line *= clamp(vec2(width) / drawn, 0.0, 1.0);
    return mix(line, vec2(width), clamp(footprint * 2.0 - 1.0, 0.0, 1.0));
}

// Coverage of the strip within \`width\` meters of a free edge. Thinner than a pixel, it dims and does not flicker.
float lvStrip(float edge, float width) {
    float aa = max(fwidth(edge), 1e-5);
    float drawn = max(width, aa);
    return (1.0 - smoothstep(drawn - aa, drawn + aa, edge)) * clamp(width / drawn, 0.0, 1.0);
}

float lvHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
`

// After <color_fragment>: everything the surface is, before any light touches it.
const LEVEL_SURFACE = /* glsl */ `
vec3 lvN = normalize(vLvNormal);
vec3 lvA = abs(lvN);
// The grid is projected along the face's dominant axis: on a flat brush face that is one clean projection, and on a
// ramp the floor's lines carry on up the slope.
vec2 lvUv = lvA.x > lvA.y && lvA.x > lvA.z ? vLvPos.zy : (lvA.y >= lvA.z ? vLvPos.xz : vLvPos.xy);
vec3 lvToEye = cameraPosition - vLvPos;
float lvDist = length(lvToEye);
int lvMat = int(vLvBake.y + 0.5);
float lvAo = clamp(vLvBake.x, 0.0, 1.0);
float lvEdge = min(min(vLvEdge.x, vLvEdge.y), min(vLvEdge.z, vLvEdge.w));

// 2 cm lines every meter that are gone by 60 m, 4 cm lines every 4 m that never quite go.
vec2 lvMinor2 = lvGrid(lvUv, 0.02) * (1.0 - smoothstep(25.0, 60.0, lvDist));
vec2 lvMajor2 = lvGrid(lvUv * 0.25, 0.01) * (1.0 - 0.6 * smoothstep(60.0, 140.0, lvDist));
float lvMinor = max(lvMinor2.x, lvMinor2.y);
float lvMajor = max(lvMajor2.x, lvMajor2.y);

vec3 lvAlbedo = uMatColor[lvMat];
float lvRough = uMatRough[lvMat];
vec3 lvGlow = vec3(0.0);
// One value per 4 m bay: plates of slightly different fire, 3 percent either way.
lvAlbedo *= 0.97 + 0.06 * lvHash(floor(lvUv * 0.25) + float(lvMat) * 17.0);

if (lvMat == ${MAT_FLOOR}) {
    lvAlbedo *= 1.0 - 0.3 * lvMajor - 0.16 * lvMinor;
    // Anti-slip studs every 25 cm: the texture that streams past your feet and tells you how fast you are going.
    vec2 stud = lvUv * 4.0;
    float studPx = max(fwidth(stud.x), fwidth(stud.y));
    float studs = 1.0 - smoothstep(0.1 - studPx, 0.1 + studPx, length(fract(stud) - 0.5));
    lvAlbedo *= 1.0 - 0.1 * studs * (1.0 - smoothstep(0.08, 0.35, studPx));
    lvAlbedo *= 1.0 + 0.1 * lvStrip(lvEdge, 0.04);
} else if (lvMat == ${MAT_WALL}) {
    lvAlbedo *= 1.0 - 0.22 * lvMajor - 0.11 * lvMinor;
    lvAlbedo *= 1.0 + 0.08 * lvStrip(lvEdge, 0.03);
} else if (lvMat == ${MAT_TRIM}) {
    // Dark stock, so its lines are lighter than it is, and every free edge wears a chalk strip: step on this.
    lvAlbedo *= 1.0 + 0.5 * lvMajor + 0.25 * lvMinor;
    float lip = lvStrip(lvEdge, 0.05);
    lvAlbedo = mix(lvAlbedo, uChalk * 0.8, lip);
    lvGlow += uChalk * (0.3 * lip);
} else if (lvMat == ${MAT_ACCENT}) {
    lvAlbedo *= 1.0 - 0.22 * lvMajor - 0.1 * lvMinor;
    // Hazard tape along every free edge: 30 cm of diagonal bars.
    float bar = (lvUv.x + lvUv.y) * 2.0;
    float barPx = max(fwidth(bar), 1e-5);
    float bars = smoothstep(0.25 - barPx, 0.25 + barPx, abs(fract(bar) - 0.5));
    bars = mix(bars, 0.5, clamp(barPx * 2.0 - 0.5, 0.0, 1.0));
    lvAlbedo = mix(lvAlbedo, mix(lvAlbedo * 0.14, lvAlbedo * 1.12, bars), lvStrip(lvEdge, 0.3));
} else if (lvMat == ${MAT_PANEL}) {
    // Rungs: the vertical lines only. They strobe past as you run, and light up under whoever is on the wall.
    float rung = lvGrid(lvUv, 0.10).x * (1.0 - 0.7 * smoothstep(40.0, 90.0, lvDist));
    float border = lvStrip(lvEdge, 0.04);
    float near = uRunner.w * (1.0 - smoothstep(0.0, ${RUNNER_REACH_M.toFixed(1)}, distance(vLvPos, uRunner.xyz)));
    vec3 hue = lvAlbedo;
    lvAlbedo = mix(hue * 0.4 * (1.0 + 0.6 * rung - 0.25 * lvMinor2.y), uChalk * 0.8, border);
    // 0.2 holds the hue in shadow and leaves the field dark, so the rungs (0.7) are the brightest thing on the
    // wall and their strobe is what shows speed. Under the runner they sit right at the bloom threshold and no
    // higher: the wall fills half the view during a run, and anything hotter floods the frame.
    float lit = 0.2 * (1.0 + 2.5 * rung) + near * (0.15 + 1.6 * rung);
    lvGlow += hue * lit * (1.0 - border) + uChalk * (0.5 * border);
} else if (lvMat == ${MAT_BEAM}) {
    lvAlbedo *= 1.0 + 0.6 * lvMajor + 0.3 * lvMinor;
    // Magenta along every edge, so a beam is two bright lines from any side, brighter inside rope range.
    // 4 cm and no wider, and 3.0 at most: magenta's luminance is 0.29, so 3.0 stays under the bloom threshold. Above
    // it the bloom of both lines fills the face between them and the iron reads as a magenta slab.
    float trim = lvStrip(lvEdge, 0.04);
    float inRange = 1.0 - smoothstep(${(GRAPPLE_RANGE_M - 2).toFixed(1)}, ${GRAPPLE_RANGE_M.toFixed(1)}, lvDist);
    lvAlbedo = mix(lvAlbedo, uMagenta * 0.5, trim);
    // Dimmed inside 10 m: hanging 2 m under a beam its trim covers a large part of the view and would flood it.
    lvGlow += uMagenta * (trim * mix(2.0, 3.0, inRange) * mix(0.35, 1.0, smoothstep(3.0, 10.0, lvDist)));
}
diffuseColor.rgb = lvAlbedo;
`

const LEVEL_ROUGHNESS = 'roughnessFactor = lvRough;'
const LEVEL_GLOW = 'totalEmissiveRadiance += lvGlow;'

// After <aomap_fragment>: baked occlusion on the fill, the sun's bounce, and the flash lights.
const LEVEL_LIGHT = /* glsl */ `
reflectedLight.indirectDiffuse *= lvAo * (1.0 + ${FLOOR_SKY.toFixed(2)} * max(lvN.y, 0.0));
reflectedLight.indirectSpecular *= lvAo;
vec2 lvAway = -normalize(uSunDir.xz + vec2(1e-5));
float lvBack = max(dot(lvN.xz, lvAway), 0.0) * ${BOUNCE.toFixed(2)} * lvAo;
reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunColor * (lvBack * RECIPROCAL_PI);
for (int i = 0; i < ${FLASH_SLOTS}; i++) {
    vec3 toFlash = uFlashPos[i].xyz - vLvPos;
    float flashDist = length(toFlash);
    float reach = max(1.0 - flashDist / uFlashPos[i].w, 0.0);
    // Wrapped, so a wall that only grazes the flash still catches some of it.
    float facing = 0.3 + 0.7 * max(dot(lvN, toFlash / max(flashDist, 1e-3)), 0.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * uFlashColor[i] * (reach * reach * facing);
}
`

// After <fog_fragment>: the roof is not a lit surface at all. Sky seen through glass, and the lattice that holds it.
const LEVEL_SKYLIGHT = /* glsl */ `
if (lvMat == ${MAT_SKYLIGHT}) {
    // 22 cm frames around 4 m bays, and a hairline glazing bar every meter that is only there up close.
    vec2 bay = lvGrid(lvUv * 0.25, 0.055);
    vec2 pane = lvGrid(lvUv, 0.03) * (0.5 * (1.0 - smoothstep(20.0, 45.0, lvDist)));
    float lattice = max(max(bay.x, bay.y), max(pane.x, pane.y));
    vec3 glass = lvSky(normalize(-lvToEye)) * 0.92;
    gl_FragColor.rgb = mix(glass, uMatColor[${MAT_SKYLIGHT}] * 1.4, lattice);
}
`

// ---- geometry -----------------------------------------------------------------------------------------------------

const SPLIT_EPS = 1e-6

/**
 * Splits a convex polygon (a flat x, y, z list) by the plane coordinate[axis] = value. Either side may come back
 * empty. Points on the plane go to both sides, so the two parts share them exactly.
 */
function splitPolygon(poly: number[], axis: number, value: number, below: number[], above: number[]): void {
    below.length = 0
    above.length = 0
    let anyBelow = false
    let anyAbove = false
    const n = poly.length / 3
    for (let i = 0; i < n; i++) {
        const a = i * 3
        const b = ((i + 1) % n) * 3
        const da = poly[a + axis] - value
        const db = poly[b + axis] - value
        const sa = da > SPLIT_EPS ? 1 : da < -SPLIT_EPS ? -1 : 0
        const sb = db > SPLIT_EPS ? 1 : db < -SPLIT_EPS ? -1 : 0
        if (sa <= 0) below.push(poly[a], poly[a + 1], poly[a + 2])
        if (sa >= 0) above.push(poly[a], poly[a + 1], poly[a + 2])
        if (sa < 0) anyBelow = true
        if (sa > 0) anyAbove = true
        if (sa * sb < 0) {
            const t = da / (da - db)
            const p = [
                poly[a] + (poly[b] - poly[a]) * t,
                poly[a + 1] + (poly[b + 1] - poly[a + 1]) * t,
                poly[a + 2] + (poly[b + 2] - poly[a + 2]) * t,
            ]
            p[axis] = value
            below.push(p[0], p[1], p[2])
            above.push(p[0], p[1], p[2])
        }
    }
    if (!anyBelow) below.length = 0
    if (!anyAbove) above.length = 0
}

/** Cuts every polygon at each multiple of `cell` along one world axis. */
function sliceAlong(polys: number[][], axis: number, cell: number): number[][] {
    const out: number[][] = []
    for (const poly of polys) {
        let min = Infinity
        let max = -Infinity
        for (let i = axis; i < poly.length; i += 3) {
            if (poly[i] < min) min = poly[i]
            if (poly[i] > max) max = poly[i]
        }
        let rest = poly
        for (let k = Math.floor(min / cell + SPLIT_EPS) + 1; k * cell < max - SPLIT_EPS && rest.length >= 9; k++) {
            const below: number[] = []
            const above: number[] = []
            splitPolygon(rest, axis, k * cell, below, above)
            if (below.length >= 9) out.push(below)
            rest = above
        }
        if (rest.length >= 9) out.push(rest)
    }
    return out
}

function polygonArea(poly: number[]): number {
    let ax = 0
    let ay = 0
    let az = 0
    for (let i = 3; i + 3 < poly.length; i += 3) {
        const ux = poly[i] - poly[0]
        const uy = poly[i + 1] - poly[1]
        const uz = poly[i + 2] - poly[2]
        const vx = poly[i + 3] - poly[0]
        const vy = poly[i + 4] - poly[1]
        const vz = poly[i + 5] - poly[2]
        ax += uy * vz - uz * vy
        ay += uz * vx - ux * vz
        az += ux * vy - uy * vx
    }
    return 0.5 * Math.sqrt(ax * ax + ay * ay + az * az)
}

function insideBrush(b: Brush, x: number, y: number, z: number): boolean {
    const tol = 1e-4
    if (x < b.mins.x - tol || x > b.maxs.x + tol) return false
    if (y < b.mins.y - tol || y > b.maxs.y + tol) return false
    if (z < b.mins.z - tol || z > b.maxs.z + tol) return false
    const planes = b.planes
    for (let i = 0; i + 3 < planes.length; i += 4) {
        if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z - planes[i + 3] > tol) return false
    }
    return true
}

/** A rectangular face: a corner, two unit edges and their lengths. Only rectangles have edges worth lighting. */
type Rect = { o: Vec3; u: Vec3; v: Vec3; w: number; h: number }

function faceRect(poly: Vec3[]): Rect | null {
    if (poly.length !== 4) return null
    const [p0, p1, p2, p3] = poly
    const u = v3(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z)
    const v = v3(p3.x - p0.x, p3.y - p0.y, p3.z - p0.z)
    const w = Math.hypot(u.x, u.y, u.z)
    const h = Math.hypot(v.x, v.y, v.z)
    if (w < 1e-6 || h < 1e-6) return null
    if (Math.abs(u.x * v.x + u.y * v.y + u.z * v.z) > 1e-6 * w * h) return null
    // The fourth corner closes the parallelogram.
    if (Math.hypot(p0.x + u.x + v.x - p2.x, p0.y + u.y + v.y - p2.y, p0.z + u.z + v.z - p2.z) > 1e-6) return null
    return { o: p0, u: v3(u.x / w, u.y / w, u.z / w), v: v3(v.x / h, v.y / h, v.z / h), w, h }
}

type MeshData = { position: number[]; normal: number[]; edge: number[]; bake: number[]; index: number[] }

const newMeshData = (): MeshData => ({ position: [], normal: [], edge: [], bake: [], index: [] })

function toGeometry(data: MeshData): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3))
    geometry.setAttribute('aEdge', new THREE.Float32BufferAttribute(data.edge, 4))
    geometry.setAttribute('aBake', new THREE.Float32BufferAttribute(data.bake, 2))
    geometry.setIndex(data.index)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
}

/** What a build produced, kept on the meshes' userData for tools and for the curious. */
export type LevelViewStats = { triangles: number; vertices: number; cells: number; culled: number; aoRays: number }

type Built = { solid: THREE.BufferGeometry; roof: THREE.BufferGeometry | null; stats: LevelViewStats }

function buildLevelGeometry(level: Level): Built {
    const brushes = level.brushes
    const drawn: boolean[] = brushes.map((b) => (b.flags & SURF_NODRAW) === 0)

    // What you can see bounds what a camera can ever stand in.
    const lo = v3(Infinity, Infinity, Infinity)
    const hi = v3(-Infinity, -Infinity, -Infinity)
    for (let i = 0; i < brushes.length; i++) {
        if (!drawn[i]) continue
        const b = brushes[i]
        lo.x = Math.min(lo.x, b.mins.x)
        lo.y = Math.min(lo.y, b.mins.y)
        lo.z = Math.min(lo.z, b.mins.z)
        hi.x = Math.max(hi.x, b.maxs.x)
        hi.y = Math.max(hi.y, b.maxs.y)
        hi.z = Math.max(hi.z, b.maxs.z)
    }

    // A roof is a slab over most of the level, above its middle. It is drawn as glass and does not block the sun:
    // a hall whose lid cast a shadow would have no light in it at all.
    const footprint = (hi.x - lo.x) * (hi.z - lo.z)
    const roof: boolean[] = brushes.map((b, i) => {
        if (!drawn[i] || b.mins.y < (lo.y + hi.y) * 0.5) return false
        return (b.maxs.x - b.mins.x) * (b.maxs.z - b.mins.z) >= 0.5 * footprint
    })

    // Occlusion probes see what is drawn and opaque: not clip brushes, not glass.
    const solidIndex: number[] = []
    for (let i = 0; i < brushes.length; i++) if (drawn[i] && !roof[i]) solidIndex.push(i)
    const aoWorld = buildCollision(solidIndex.map((i) => brushes[i]))
    const trace = makeTrace()
    const rayFrom = v3()
    const rayTo = v3()

    // A fixed fan of cosine-weighted directions, the same for every vertex with the same normal. Neighbors then
    // differ only by what is really around them, and the bake has no noise to hide.
    const fan = new Float64Array(AO_RAYS * 3)
    for (let i = 0; i < AO_RAYS; i++) {
        const t = (i + 0.5) / AO_RAYS
        const phi = i * 2.399963229728653 // the golden angle
        const r = Math.sqrt(t)
        fan[i * 3] = r * Math.cos(phi)
        fan[i * 3 + 1] = r * Math.sin(phi)
        fan[i * 3 + 2] = Math.sqrt(1 - t)
    }

    const stats: LevelViewStats = { triangles: 0, vertices: 0, cells: 0, culled: 0, aoRays: 0 }

    function occlusion(px: number, py: number, pz: number, n: Vec3, t: Vec3, b: Vec3): number {
        rayFrom.x = px + n.x * AO_LIFT_M
        rayFrom.y = py + n.y * AO_LIFT_M
        rayFrom.z = pz + n.z * AO_LIFT_M
        let blocked = 0
        for (let i = 0; i < AO_RAYS; i++) {
            const dx = fan[i * 3]
            const dy = fan[i * 3 + 1]
            const dz = fan[i * 3 + 2]
            rayTo.x = rayFrom.x + (t.x * dx + b.x * dy + n.x * dz) * AO_RANGE_M
            rayTo.y = rayFrom.y + (t.y * dx + b.y * dy + n.y * dz) * AO_RANGE_M
            rayTo.z = rayFrom.z + (t.z * dx + b.z * dy + n.z * dz) * AO_RANGE_M
            traceRay(aoWorld, trace, rayFrom, rayTo)
            // A probe that starts inside something is a vertex buried in it. It has no light of its own to
            // measure: the cell it belongs to decides, from the corners that are in the open.
            if (trace.startSolid) return AO_BURIED
            // Squared: what is close blocks, what is 3 m away hardly does.
            blocked += (1 - trace.fraction) * (1 - trace.fraction)
        }
        stats.aoRays += AO_RAYS
        // The exponent deepens corners without touching open ground (1 stays 1).
        return Math.pow(1 - blocked / AO_RAYS, AO_CONTRAST)
    }

    // What a buried corner must hold so that the cell, interpolating from the open corner `to` down to it, passes
    // through the right value where the edge between them enters the solid. A crease crosses the 1 m cells at any
    // height; without this every cell shades it differently and a sawtooth runs along each ramp and step.
    function creaseFill(cell: number[], from: number, to: number, aoOpen: number, n: Vec3, t: Vec3, b: Vec3): number {
        const bx = cell[from * 3]
        const by = cell[from * 3 + 1]
        const bz = cell[from * 3 + 2]
        const ox = cell[to * 3]
        const oy = cell[to * 3 + 1]
        const oz = cell[to * 3 + 2]
        const lengthM = Math.hypot(bx - ox, by - oy, bz - oz)
        rayFrom.x = ox + n.x * AO_LIFT_M
        rayFrom.y = oy + n.y * AO_LIFT_M
        rayFrom.z = oz + n.z * AO_LIFT_M
        rayTo.x = bx + n.x * AO_LIFT_M
        rayTo.y = by + n.y * AO_LIFT_M
        rayTo.z = bz + n.z * AO_LIFT_M
        traceRay(aoWorld, trace, rayFrom, rayTo)
        if (trace.startSolid || trace.fraction >= 1 || lengthM < 1e-4) return aoOpen * AO_BURIED_SHARE
        const crease = trace.fraction
        // Measured a little short of the crease, where the probes still start in the open.
        const at = Math.max(0, crease - AO_CREASE_BACK_M / lengthM)
        const aoCrease = occlusion(ox + (bx - ox) * at, oy + (by - oy) * at, oz + (bz - oz) * at, n, t, b)
        if (aoCrease === AO_BURIED) return aoOpen * AO_BURIED_SHARE
        // The line through the open corner and the crease, carried on to the buried corner. It may go below zero
        // there: that end is inside the solid and never drawn.
        const fill = aoOpen + (Math.min(aoCrease, aoOpen) - aoOpen) / Math.max(crease, AO_CREASE_MIN)
        return Math.max(fill, AO_FILL_MIN)
    }

    function insideAnySolid(x: number, y: number, z: number): boolean {
        for (let k = 0; k < solidIndex.length; k++) {
            if (insideBrush(brushes[solidIndex[k]], x, y, z)) return true
        }
        return false
    }

    const solid = newMeshData()
    const glass = newMeshData()
    const nearBrushes: number[] = []
    const real = [false, false, false, false]
    const cellIndex: number[] = []
    const cellAo: number[] = []
    const cellWhere: string[] = []
    const cellFill: number[] = []

    for (let bi = 0; bi < brushes.length; bi++) {
        if (!drawn[bi]) continue
        const brush = brushes[bi]
        const isRoof = roof[bi]
        const mat = isRoof ? MAT_SKYLIGHT : Math.min(Math.max(brush.mat | 0, 0), MAT_SKYLIGHT - 1)
        // A panel's border and a beam's trim run around the whole face, inside corners included.
        const allEdges = mat === MAT_PANEL || mat === MAT_BEAM
        const out = isRoof ? glass : solid

        for (const poly of brushPolygons(brush)) {
            // Newell's normal: exact for a planar polygon whatever its vertex count.
            const n = v3()
            for (let i = 0; i < poly.length; i++) {
                const p = poly[i]
                const q = poly[(i + 1) % poly.length]
                n.x += (p.y - q.y) * (p.z + q.z)
                n.y += (p.z - q.z) * (p.x + q.x)
                n.z += (p.x - q.x) * (p.y + q.y)
            }
            const len = Math.hypot(n.x, n.y, n.z)
            if (len < 1e-9) continue
            n.x /= len
            n.y /= len
            n.z /= len
            // Only the underside of a roof is ever seen.
            if (isRoof && n.y > -0.5) continue

            const flat: number[] = []
            const fmin = [Infinity, Infinity, Infinity]
            const fmax = [-Infinity, -Infinity, -Infinity]
            for (const p of poly) {
                flat.push(p.x, p.y, p.z)
                fmin[0] = Math.min(fmin[0], p.x)
                fmin[1] = Math.min(fmin[1], p.y)
                fmin[2] = Math.min(fmin[2], p.z)
                fmax[0] = Math.max(fmax[0], p.x)
                fmax[1] = Math.max(fmax[1], p.y)
                fmax[2] = Math.max(fmax[2], p.z)
            }

            // A face on the hull of the level, looking out: no eye inside the level can see it, and whatever it
            // would shade lies outside too.
            const lim = 1e-4
            if (
                (n.x > 0.999 && fmin[0] > hi.x - lim) ||
                (n.x < -0.999 && fmax[0] < lo.x + lim) ||
                (n.y > 0.999 && fmin[1] > hi.y - lim) ||
                (n.y < -0.999 && fmax[1] < lo.y + lim) ||
                (n.z > 0.999 && fmin[2] > hi.z - lim) ||
                (n.z < -0.999 && fmax[2] < lo.z + lim)
            ) {
                continue
            }

            // Brushes that touch this face (they may bury or repeat part of it), and whether anything at all is
            // close enough to occlude it.
            nearBrushes.length = 0
            let occluders = false
            for (let k = 0; k < solidIndex.length; k++) {
                const j = solidIndex[k]
                if (j === bi) continue
                const o = brushes[j]
                const gapX = Math.max(o.mins.x - fmax[0], fmin[0] - o.maxs.x)
                const gapY = Math.max(o.mins.y - fmax[1], fmin[1] - o.maxs.y)
                const gapZ = Math.max(o.mins.z - fmax[2], fmin[2] - o.maxs.z)
                const gap = Math.max(gapX, gapY, gapZ)
                if (gap <= 0.05) nearBrushes.push(j)
                if (gap <= AO_RANGE_M + AO_LIFT_M) occluders = true
            }
            // The brush itself can shade its own face only if it is not convex, and it is.
            const bakeAo = occluders && !isRoof

            const rect = isRoof ? null : faceRect(poly)
            // Tangent frame for the probe fan, fixed by the normal alone.
            const helper = Math.abs(n.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)
            const tangent = v3(
                helper.y * n.z - helper.z * n.y,
                helper.z * n.x - helper.x * n.z,
                helper.x * n.y - helper.y * n.x,
            )
            const tl = Math.hypot(tangent.x, tangent.y, tangent.z)
            tangent.x /= tl
            tangent.y /= tl
            tangent.z /= tl
            const bitangent = v3(
                n.y * tangent.z - n.z * tangent.y,
                n.z * tangent.x - n.x * tangent.z,
                n.x * tangent.y - n.y * tangent.x,
            )

            // Cut along the two world axes the face is least perpendicular to.
            const ax = Math.abs(n.x)
            const ay = Math.abs(n.y)
            const az = Math.abs(n.z)
            const major = ax > ay && ax > az ? 0 : ay >= az ? 1 : 2
            const cells = sliceAlong(sliceAlong([flat], (major + 1) % 3, CELL_M), (major + 2) % 3, CELL_M)

            const vertexOf = new Map<string, number>()
            const aoOf = new Map<string, number>()
            const fillOf = new Map<string, number>()

            for (const cell of cells) {
                if (polygonArea(cell) < 1e-6) continue
                const count = cell.length / 3

                // Buried: every corner, lifted off the face, is inside one other brush. Repeated: every corner,
                // pushed under the face, is inside an earlier brush, so that brush draws this patch.
                let dropped = false
                for (let k = 0; k < nearBrushes.length && !dropped; k++) {
                    const j = nearBrushes[k]
                    const other = brushes[j]
                    let buried = true
                    let repeated = j < bi
                    for (let i = 0; i < count && (buried || repeated); i++) {
                        const x = cell[i * 3]
                        const y = cell[i * 3 + 1]
                        const z = cell[i * 3 + 2]
                        if (buried && !insideBrush(other, x + n.x * SKIN_M, y + n.y * SKIN_M, z + n.z * SKIN_M)) {
                            buried = false
                        }
                        if (repeated && !insideBrush(other, x - n.x * SKIN_M, y - n.y * SKIN_M, z - n.z * SKIN_M)) {
                            repeated = false
                        }
                    }
                    dropped = buried || repeated
                }
                if (dropped) {
                    stats.culled++
                    continue
                }
                stats.cells++

                // Which of the face's four edges are free where this cell meets them: nothing solid carries on
                // flush past the edge (a seam between two floor brushes is not an edge) and nothing rises from it
                // (an inside corner is not one either).
                let mask = 0
                if (rect !== null) {
                    let cx = 0
                    let cy = 0
                    let cz = 0
                    let minU = Infinity
                    let maxU = -Infinity
                    let minV = Infinity
                    let maxV = -Infinity
                    for (let i = 0; i < count; i++) {
                        const x = cell[i * 3]
                        const y = cell[i * 3 + 1]
                        const z = cell[i * 3 + 2]
                        cx += x / count
                        cy += y / count
                        cz += z / count
                        const u = (x - rect.o.x) * rect.u.x + (y - rect.o.y) * rect.u.y + (z - rect.o.z) * rect.u.z
                        const v = (x - rect.o.x) * rect.v.x + (y - rect.o.y) * rect.v.y + (z - rect.o.z) * rect.v.z
                        minU = Math.min(minU, u)
                        maxU = Math.max(maxU, u)
                        minV = Math.min(minV, v)
                        maxV = Math.max(maxV, v)
                    }
                    const cu = (cx - rect.o.x) * rect.u.x + (cy - rect.o.y) * rect.u.y + (cz - rect.o.z) * rect.u.z
                    const cv = (cx - rect.o.x) * rect.v.x + (cy - rect.o.y) * rect.v.y + (cz - rect.o.z) * rect.v.z
                    real[0] = minU < EDGE_REACH_M
                    real[1] = rect.w - maxU < EDGE_REACH_M
                    real[2] = minV < EDGE_REACH_M
                    real[3] = rect.h - maxV < EDGE_REACH_M
                    for (let e = 0; e < 4; e++) {
                        if (!real[e] || allEdges) continue
                        // The point of the edge nearest the cell, then a step out of the face.
                        const eu = e === 0 ? -PROBE_M : e === 1 ? rect.w + PROBE_M : cu
                        const ev = e === 2 ? -PROBE_M : e === 3 ? rect.h + PROBE_M : cv
                        const x = rect.o.x + rect.u.x * eu + rect.v.x * ev
                        const y = rect.o.y + rect.u.y * eu + rect.v.y * ev
                        const z = rect.o.z + rect.u.z * eu + rect.v.z * ev
                        const under = insideAnySolid(x - n.x * PROBE_M, y - n.y * PROBE_M, z - n.z * PROBE_M)
                        const over = insideAnySolid(x + n.x * PROBE_M, y + n.y * PROBE_M, z + n.z * PROBE_M)
                        real[e] = !under && !over
                    }
                    mask = (real[0] ? 1 : 0) | (real[1] ? 2 : 0) | (real[2] ? 4 : 0) | (real[3] ? 8 : 0)
                }

                cellIndex.length = 0
                cellAo.length = 0
                cellWhere.length = 0
                let openSum = 0
                let openCount = 0
                for (let i = 0; i < count; i++) {
                    const x = cell[i * 3]
                    const y = cell[i * 3 + 1]
                    const z = cell[i * 3 + 2]
                    const where = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`
                    let ao = 1
                    if (bakeAo) {
                        const known = aoOf.get(where)
                        if (known === undefined) {
                            ao = occlusion(x, y, z, n, tangent, bitangent)
                            aoOf.set(where, ao)
                        } else {
                            ao = known
                        }
                    }
                    if (ao !== AO_BURIED) {
                        openSum += ao
                        openCount++
                    }
                    cellAo.push(ao)
                    cellWhere.push(where)
                }
                if (openCount < count) {
                    const flat = openCount > 0 ? (openSum / openCount) * AO_BURIED_SHARE : AO_BURIED_ALONE
                    for (let i = 0; i < count; i++) {
                        cellFill[i] = AO_BURIED
                        if (cellAo[i] !== AO_BURIED) continue
                        // One value per buried point, whichever cell meets it first: its neighbors share the vertex.
                        let fill = fillOf.get(cellWhere[i])
                        if (fill === undefined) {
                            let sum = 0
                            let edges = 0
                            for (let side = -1; side <= 1; side += 2) {
                                const j = (i + side + count) % count
                                if (cellAo[j] === AO_BURIED) continue
                                sum += creaseFill(cell, i, j, cellAo[j], n, tangent, bitangent)
                                edges++
                            }
                            fill = edges > 0 ? sum / edges : flat
                            fillOf.set(cellWhere[i], fill)
                        }
                        cellFill[i] = fill
                    }
                    for (let i = 0; i < count; i++) {
                        if (cellAo[i] === AO_BURIED) cellAo[i] = cellFill[i]
                    }
                }

                for (let i = 0; i < count; i++) {
                    const x = cell[i * 3]
                    const y = cell[i * 3 + 1]
                    const z = cell[i * 3 + 2]
                    const where = cellWhere[i]
                    const ao = cellAo[i]
                    // The same point with different free edges is a different vertex: the edge distances must not
                    // be interpolated between "3 cm" and "none".
                    const key = `${where}|${mask}`
                    let index = vertexOf.get(key)
                    if (index === undefined) {
                        index = out.position.length / 3
                        vertexOf.set(key, index)
                        out.position.push(x, y, z)
                        out.normal.push(n.x, n.y, n.z)
                        out.bake.push(ao, mat)
                        if (rect === null) {
                            out.edge.push(NO_EDGE, NO_EDGE, NO_EDGE, NO_EDGE)
                        } else {
                            const u = (x - rect.o.x) * rect.u.x + (y - rect.o.y) * rect.u.y + (z - rect.o.z) * rect.u.z
                            const v = (x - rect.o.x) * rect.v.x + (y - rect.o.y) * rect.v.y + (z - rect.o.z) * rect.v.z
                            out.edge.push(
                                (mask & 1) !== 0 ? u : NO_EDGE,
                                (mask & 2) !== 0 ? rect.w - u : NO_EDGE,
                                (mask & 4) !== 0 ? v : NO_EDGE,
                                (mask & 8) !== 0 ? rect.h - v : NO_EDGE,
                            )
                        }
                    }
                    cellIndex.push(index)
                }

                // A quad is split along the diagonal whose ends are lit more alike: the other one would draw a
                // crease through every occlusion gradient.
                if (count === 4 && Math.abs(cellAo[1] - cellAo[3]) < Math.abs(cellAo[0] - cellAo[2])) {
                    out.index.push(cellIndex[1], cellIndex[2], cellIndex[3], cellIndex[1], cellIndex[3], cellIndex[0])
                } else {
                    for (let i = 1; i + 1 < count; i++) out.index.push(cellIndex[0], cellIndex[i], cellIndex[i + 1])
                }
            }
        }
    }

    stats.triangles = (solid.index.length + glass.index.length) / 3
    stats.vertices = (solid.position.length + glass.position.length) / 3
    return { solid: toGeometry(solid), roof: glass.index.length > 0 ? toGeometry(glass) : null, stats }
}

// ---- the view -----------------------------------------------------------------------------------------------------

export function createLevelView(game: Game): System {
    const scene = game.scene
    const root = new THREE.Group()
    root.name = 'level'
    scene.add(root)

    const sunColor = new THREE.Color(SUN_COLOR)
    const uniforms = {
        uSunDir: { value: SUN_DIR },
        uMatColor: { value: PALETTE.map((hex) => new THREE.Color(hex)) },
        uMatRough: { value: ROUGHNESS.slice() },
        uChalk: { value: new THREE.Color(CHALK) },
        uMagenta: { value: new THREE.Color(MAGENTA) },
        uSunColor: { value: sunColor.clone().multiplyScalar(SUN_INTENSITY) },
        uRunner: { value: new THREE.Vector4(0, -1000, 0, 0) },
        uFlashPos: { value: [new THREE.Vector4(0, -1000, 0, 1), new THREE.Vector4(0, -1000, 0, 1)] },
        uFlashColor: { value: [new THREE.Color(0), new THREE.Color(0)] },
    }

    // One material for every brush face: what a face is comes from its vertices (docs/ART.md, "Level"), so the
    // whole level is one draw and one shader, and three still does the sun, its shadow and the fill.
    const material = new THREE.MeshStandardMaterial({ name: 'level', color: 0xffffff, metalness: 0, roughness: 1 })
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms)
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\n${LEVEL_PARS_VERTEX}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>\n${LEVEL_VERTEX}`)
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${LEVEL_PARS_FRAGMENT}`)
            .replace('#include <color_fragment>', `#include <color_fragment>\n${LEVEL_SURFACE}`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${LEVEL_ROUGHNESS}`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LEVEL_GLOW}`)
            .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${LEVEL_LIGHT}`)
            .replace('#include <fog_fragment>', `#include <fog_fragment>\n${LEVEL_SKYLIGHT}`)
    }
    material.customProgramCacheKey = () => 'level'

    const sun = new THREE.DirectionalLight(sunColor, SUN_INTENSITY)
    sun.name = 'level-sun'
    sun.target.name = 'level-sun-target'
    sun.castShadow = true
    sun.shadow.bias = -0.0003
    sun.shadow.normalBias = 0.05
    sun.shadow.radius = 1.5
    const fill = new THREE.HemisphereLight(FILL_SKY, FILL_GROUND, FILL_INTENSITY)
    fill.name = 'level-fill'
    root.add(sun, sun.target, fill)

    const sky = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.ShaderMaterial({
            name: 'sky',
            uniforms: { uSunDir: uniforms.uSunDir },
            vertexShader: SKY_VERTEX,
            fragmentShader: SKY_FRAGMENT,
            side: THREE.BackSide,
            depthWrite: false,
            fog: false,
            toneMapped: false,
        }),
    )
    sky.name = 'level-sky'
    sky.frustumCulled = false
    // After everything opaque: at the far plane it then only fills the pixels nothing else covered.
    sky.renderOrder = 1000
    root.add(sky)

    scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY)

    let solidMesh: THREE.Mesh | null = null
    let roofMesh: THREE.Mesh | null = null
    let builtFor: Level | null = null

    function shadowMapSize(): number {
        return game.settings.quality > 0 ? SHADOW_MAP_HIGH : SHADOW_MAP_LOW
    }

    /** Fits the sun's orthographic shadow camera around everything that casts, in the light's own frame. */
    function fitSun(geometry: THREE.BufferGeometry): void {
        const z = SUN_DIR
        const x = new THREE.Vector3(0, 1, 0).cross(z).normalize()
        const y = new THREE.Vector3().crossVectors(z, x)
        const min = new THREE.Vector3(Infinity, Infinity, Infinity)
        const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
        const p = new THREE.Vector3()
        const position = geometry.getAttribute('position')
        for (let i = 0; i < position.count; i++) {
            p.fromBufferAttribute(position, i)
            const lx = p.dot(x)
            const ly = p.dot(y)
            const lz = p.dot(z)
            min.set(Math.min(min.x, lx), Math.min(min.y, ly), Math.min(min.z, lz))
            max.set(Math.max(max.x, lx), Math.max(max.y, ly), Math.max(max.z, lz))
        }
        if (position.count === 0) {
            min.set(-1, -1, -1)
            max.set(1, 1, 1)
        }
        const cx = (min.x + max.x) * 0.5
        const cy = (min.y + max.y) * 0.5
        const cz = (min.z + max.z) * 0.5
        const depth = max.z - min.z
        sun.target.position.set(0, 0, 0).addScaledVector(x, cx).addScaledVector(y, cy).addScaledVector(z, cz)
        sun.position.copy(sun.target.position).addScaledVector(z, depth * 0.5 + SHADOW_MARGIN_M)
        const camera = sun.shadow.camera
        camera.left = -(max.x - min.x) * 0.5 - SHADOW_MARGIN_M
        camera.right = (max.x - min.x) * 0.5 + SHADOW_MARGIN_M
        camera.bottom = -(max.y - min.y) * 0.5 - SHADOW_MARGIN_M
        camera.top = (max.y - min.y) * 0.5 + SHADOW_MARGIN_M
        camera.near = 0.5
        camera.far = depth + SHADOW_MARGIN_M * 2
        camera.updateProjectionMatrix()
        sun.updateMatrixWorld()
        sun.target.updateMatrixWorld()
    }

    function applyShadowMapSize(): void {
        const size = shadowMapSize()
        if (sun.shadow.mapSize.x === size) return
        sun.shadow.mapSize.set(size, size)
        // three sizes the map when it creates it: drop the old one so the next update makes a new one.
        sun.shadow.map?.dispose()
        sun.shadow.map = null
        game.renderer.shadowMap.needsUpdate = true
    }

    function dropMeshes(): void {
        for (const mesh of [solidMesh, roofMesh]) {
            if (mesh === null) continue
            root.remove(mesh)
            mesh.geometry.dispose()
        }
        solidMesh = null
        roofMesh = null
    }

    function build(): void {
        // The world may not be there yet when the view is created; frame() comes back to this.
        const level = game.world?.level
        if (level === undefined) return
        dropMeshes()
        builtFor = level
        const built = buildLevelGeometry(level)

        solidMesh = new THREE.Mesh(built.solid, material)
        solidMesh.name = 'level-brushes'
        solidMesh.castShadow = true
        solidMesh.receiveShadow = true
        solidMesh.userData['stats'] = built.stats
        root.add(solidMesh)
        if (built.roof !== null) {
            // Glass: it is lit by nothing and lets the sun through.
            roofMesh = new THREE.Mesh(built.roof, material)
            roofMesh.name = 'level-roof'
            root.add(roofMesh)
        }

        fitSun(built.solid)
        // The only shadow render there is, until the next world (the renderer leaves shadows enabled).
        game.renderer.shadowMap.autoUpdate = false
        game.renderer.shadowMap.needsUpdate = true
    }

    // ---- flash lights and the runner ----

    const flashPeak = new Float64Array(FLASH_SLOTS)
    const flashAge = new Float64Array(FLASH_SLOTS)
    const flashLife = new Float64Array(FLASH_SLOTS).fill(1)
    const flashNow = new Float64Array(FLASH_SLOTS)
    const flashTint = [new THREE.Color(), new THREE.Color()]

    function addFlash(f: Flash, x: number, y: number, z: number, scale: number): void {
        // The newest flash takes the slot that has faded furthest.
        let slot = 0
        for (let i = 1; i < FLASH_SLOTS; i++) if (flashNow[i] < flashNow[slot]) slot = i
        flashPeak[slot] = f.strength * scale
        flashAge[slot] = 0
        flashLife[slot] = f.lifeS
        flashNow[slot] = flashPeak[slot]
        flashTint[slot].setHex(f.color)
        uniforms.uFlashPos.value[slot].set(x, y, z, f.radiusM * (0.5 + 0.5 * scale))
    }

    function onEvent(e: SimEvent): void {
        if (e.type === 'fire') {
            const f =
                e.weapon === WEAPON_STITCH
                    ? FLASH_STITCH
                    : e.weapon === WEAPON_KICKSHOT
                      ? FLASH_KICKSHOT
                      : e.weapon === WEAPON_THUMPER
                        ? FLASH_THUMPER
                        : e.weapon === WEAPON_LANCE
                          ? FLASH_LANCE
                          : null
            if (f === null) return
            const m = FLASH_MUZZLE_M
            // The Lance's flash grows with its charge; everything else is all or nothing.
            const scale = e.weapon === WEAPON_LANCE ? 0.4 + 0.6 * e.charge : 1
            addFlash(f, e.origin.x + e.dir.x * m, e.origin.y + e.dir.y * m, e.origin.z + e.dir.z * m, scale)
        } else if (e.type === 'explosion') {
            addFlash(FLASH_EXPLOSION, e.pos.x, e.pos.y, e.pos.z, 1)
        } else if (e.type === 'grappleAttach') {
            addFlash(FLASH_GRAPPLE, e.pos.x, e.pos.y, e.pos.z, 1)
        }
    }

    function frame(f: Frame): void {
        if (builtFor !== game.world?.level) build()

        for (let i = 0; i < FLASH_SLOTS; i++) {
            flashAge[i] += f.dt
            const left = Math.max(0, 1 - flashAge[i] / flashLife[i])
            flashNow[i] = flashPeak[i] * left * left
            uniforms.uFlashColor.value[i].copy(flashTint[i]).multiplyScalar(flashNow[i])
        }

        const runner = uniforms.uRunner.value
        const actor = game.world?.actors[game.localActor]
        const running = actor !== undefined && actor.alive && actor.wallRunning
        if (running) {
            const a = f.alpha
            runner.x = actor.prevPos.x + (actor.pos.x - actor.prevPos.x) * a
            runner.y = actor.prevPos.y + (actor.pos.y - actor.prevPos.y) * a + 1
            runner.z = actor.prevPos.z + (actor.pos.z - actor.prevPos.z) * a
        }
        // Fast on, slow off: the panel answers the instant you touch it and the glow trails behind you.
        const rate = f.dt / (running ? RUNNER_IN_S : RUNNER_OUT_S)
        runner.w = Math.min(1, Math.max(0, runner.w + (running ? rate : -rate)))
    }

    function onWorld(): void {
        flashPeak.fill(0)
        flashNow.fill(0)
        uniforms.uRunner.value.w = 0
        // A restart hands over a new world on the same level (main.ts shares it): nothing to rebuild then.
        if (builtFor !== game.world?.level) build()
    }

    function settingsChanged(): void {
        applyShadowMapSize()
    }

    sun.shadow.mapSize.set(shadowMapSize(), shadowMapSize())
    build()

    return { onEvent, frame, onWorld, settingsChanged }
}
