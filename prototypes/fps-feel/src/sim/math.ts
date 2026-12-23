// Small allocation-free vector helpers and a seeded generator for the headless simulation.
// Conventions (shared by sim, bots and renderer): meters, seconds, radians. Y is up, right-handed (three.js).
// Yaw 0 looks down -Z, positive yaw turns left (counter-clockwise seen from above). Positive pitch looks up.

export type Vec3 = { x: number; y: number; z: number }

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })

export function v3set(out: Vec3, x: number, y: number, z: number): Vec3 {
    out.x = x
    out.y = y
    out.z = z
    return out
}

export function v3copy(out: Vec3, a: Vec3): Vec3 {
    out.x = a.x
    out.y = a.y
    out.z = a.z
    return out
}

export const v3clone = (a: Vec3): Vec3 => ({ x: a.x, y: a.y, z: a.z })

export function v3add(out: Vec3, a: Vec3, b: Vec3): Vec3 {
    out.x = a.x + b.x
    out.y = a.y + b.y
    out.z = a.z + b.z
    return out
}

export function v3sub(out: Vec3, a: Vec3, b: Vec3): Vec3 {
    out.x = a.x - b.x
    out.y = a.y - b.y
    out.z = a.z - b.z
    return out
}

export function v3scale(out: Vec3, a: Vec3, s: number): Vec3 {
    out.x = a.x * s
    out.y = a.y * s
    out.z = a.z * s
    return out
}

/** out = a + b * s */
export function v3addScaled(out: Vec3, a: Vec3, b: Vec3, s: number): Vec3 {
    out.x = a.x + b.x * s
    out.y = a.y + b.y * s
    out.z = a.z + b.z * s
    return out
}

export const v3dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z

export function v3cross(out: Vec3, a: Vec3, b: Vec3): Vec3 {
    const x = a.y * b.z - a.z * b.y
    const y = a.z * b.x - a.x * b.z
    const z = a.x * b.y - a.y * b.x
    out.x = x
    out.y = y
    out.z = z
    return out
}

export const v3lenSq = (a: Vec3): number => a.x * a.x + a.y * a.y + a.z * a.z
export const v3len = (a: Vec3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
/** Horizontal (XZ) length: the number a speedometer shows. */
export const v3lenXZ = (a: Vec3): number => Math.sqrt(a.x * a.x + a.z * a.z)

export function v3dist(a: Vec3, b: Vec3): number {
    const dx = a.x - b.x
    const dy = a.y - b.y
    const dz = a.z - b.z
    return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

export function v3distSq(a: Vec3, b: Vec3): number {
    const dx = a.x - b.x
    const dy = a.y - b.y
    const dz = a.z - b.z
    return dx * dx + dy * dy + dz * dz
}

/** Normalizes a into out and returns the original length (0 leaves out as zero). */
export function v3normalize(out: Vec3, a: Vec3): number {
    const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
    if (l > 1e-9) {
        const inv = 1 / l
        out.x = a.x * inv
        out.y = a.y * inv
        out.z = a.z * inv
    } else {
        out.x = 0
        out.y = 0
        out.z = 0
    }
    return l
}

export function v3lerp(out: Vec3, a: Vec3, b: Vec3, t: number): Vec3 {
    out.x = a.x + (b.x - a.x) * t
    out.y = a.y + (b.y - a.y) * t
    out.z = a.z + (b.z - a.z) * t
    return out
}

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const saturate = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Moves x toward target by at most maxDelta. */
export function approach(x: number, target: number, maxDelta: number): number {
    if (x < target) return Math.min(x + maxDelta, target)
    return Math.max(x - maxDelta, target)
}

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(a: number): number {
    const t = (a + Math.PI) % (Math.PI * 2)
    return (t < 0 ? t + Math.PI * 2 : t) - Math.PI
}

/** Shortest signed difference to - from, in (-PI, PI]. */
export const angleDelta = (from: number, to: number): number => wrapAngle(to - from)

/** Unit view direction for a yaw and pitch. */
export function viewDir(out: Vec3, yaw: number, pitch: number): Vec3 {
    const cp = Math.cos(pitch)
    out.x = -Math.sin(yaw) * cp
    out.y = Math.sin(pitch)
    out.z = -Math.cos(yaw) * cp
    return out
}

/** Horizontal forward (pitch ignored) for a yaw. */
export function yawForward(out: Vec3, yaw: number): Vec3 {
    out.x = -Math.sin(yaw)
    out.y = 0
    out.z = -Math.cos(yaw)
    return out
}

/** Horizontal right vector for a yaw. */
export function yawRight(out: Vec3, yaw: number): Vec3 {
    out.x = Math.cos(yaw)
    out.y = 0
    out.z = -Math.sin(yaw)
    return out
}

/** Yaw that looks along the horizontal direction (dx, dz). */
export const yawOf = (dx: number, dz: number): number => Math.atan2(-dx, -dz)
/** Pitch that looks along the direction (dx, dy, dz). */
export const pitchOf = (dx: number, dy: number, dz: number): number => Math.atan2(dy, Math.sqrt(dx * dx + dz * dz))

// Seeded generator (mulberry32). The state is one integer in a plain object, so a world can be copied or hashed.
export type Rng = { s: number }

export const rngMake = (seed: number): Rng => ({ s: seed >>> 0 || 0x9e3779b9 })

/** Uniform in [0, 1). */
export function rngNext(r: Rng): number {
    r.s = (r.s + 0x6d2b79f5) >>> 0
    let t = r.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const rngRange = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * rngNext(r)
export const rngInt = (r: Rng, n: number): number => Math.floor(rngNext(r) * n)
/** Roughly normal, mean 0, standard deviation 1 (sum of uniforms: cheap and deterministic). */
export const rngGauss = (r: Rng): number => (rngNext(r) + rngNext(r) + rngNext(r) + rngNext(r) - 2) * 1.7320508

/** FNV-1a style mix for hashing simulation state in determinism tests. */
export function hashMix(h: number, x: number): number {
    // Quantize to 1/1024 so harmless float noise below a millimeter still has to be exactly equal to pass.
    const q = Math.round(x * 1024) | 0
    h ^= q & 0xff
    h = Math.imul(h, 16777619)
    h ^= (q >>> 8) & 0xff
    h = Math.imul(h, 16777619)
    h ^= (q >>> 16) & 0xff
    h = Math.imul(h, 16777619)
    h ^= (q >>> 24) & 0xff
    h = Math.imul(h, 16777619)
    return h >>> 0
}
