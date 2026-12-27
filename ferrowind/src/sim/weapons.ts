// The four weapons, projectiles and every way health is lost. Numbers come from docs/FEEL.md section 3: change one
// there first. Each weapon is also a movement tool, and those hooks live here: the Stitch tightens with the
// shooter's speed, the Kickshot throws its shooter, the Thumper is the rocket jump, the Lance pays for speed.
//
// Teams: actors on the same team never damage each other and their shots pass through each other. A free-for-all
// gives every actor its own team number. Enemy constructs are not actors and have no team.

import type { CollisionWorld } from './collide.ts'
import { makeTrace, traceRay } from './collide.ts'
import type { Vec3 } from './math.ts'
import {
    lerp,
    rngNext,
    saturate,
    v3,
    v3addScaled,
    v3clone,
    v3copy,
    v3cross,
    v3len,
    v3normalize,
    v3set,
    viewDir,
    yawRight,
} from './math.ts'
import { applyKnockback, eyePos } from './player.ts'
import type { Actor, Enemy, InputCmd, Projectile, World } from './types.ts'
import {
    BTN_FIRE,
    DT,
    HULL_HEIGHT,
    HULL_HEIGHT_LOW,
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
} from './types.ts'

// ---- tables --------------------------------------------------------------------------------------------------------

/** What the HUD, the audio and the viewmodel need to know about a weapon, and what the firing code shares. */
export type WeaponDef = {
    id: number
    name: string
    ammo: number // carried at spawn (Phase 1: generous, no pickups yet)
    intervalTicks: number // shot to next shot; for the Lance, the recovery after a shot before it charges again
    chargeTicks: number // hold time to full charge; 0 for the weapons that fire on the press and repeat while held
    raiseTicks: number // switch time: ticks from selecting it to the first shot
    damage: number // per hit: one Stitch round, one Kickshot pellet, a direct shell, a full Lance charge
    pellets: number
    spreadMinDeg: number // cone half-angle at its tightest
    spreadMaxDeg: number // and at its widest (Stitch: standing at full bloom; Kickshot: the outer ring)
    critMul: number // on the top quarter of a capsule; 1 means no crit
    rangeM: number
    knockback: number // m/s given to what it hits, divided by an enemy's mass (Lance: at full charge)
}

export const WEAPONS: WeaponDef[] = [
    {
        id: WEAPON_STITCH,
        name: 'Stitch',
        ammo: 120,
        intervalTicks: 9,
        chargeTicks: 0,
        raiseTicks: 18,
        damage: 10,
        pellets: 1,
        spreadMinDeg: 0.15,
        spreadMaxDeg: 3.6,
        critMul: 1.5,
        rangeM: 300,
        knockback: 0.4,
    },
    {
        id: WEAPON_KICKSHOT,
        name: 'Kickshot',
        ammo: 24,
        intervalTicks: 90,
        chargeTicks: 0,
        raiseTicks: 24,
        damage: 12,
        pellets: 10,
        spreadMinDeg: 3.6,
        spreadMaxDeg: 3.6,
        critMul: 1,
        rangeM: 300,
        knockback: 0.9,
    },
    {
        id: WEAPON_THUMPER,
        name: 'Thumper',
        ammo: 12,
        intervalTicks: 96,
        chargeTicks: 0,
        raiseTicks: 28,
        damage: 100,
        pellets: 1,
        spreadMinDeg: 0,
        spreadMaxDeg: 0,
        critMul: 1,
        rangeM: 0,
        knockback: 10,
    },
    {
        id: WEAPON_LANCE,
        name: 'Lance',
        ammo: 12,
        intervalTicks: 84,
        chargeTicks: 72,
        raiseTicks: 28,
        damage: 110,
        pellets: 1,
        spreadMinDeg: 0,
        spreadMaxDeg: 0,
        critMul: 1.5,
        rangeM: 300,
        knockback: 8,
    },
]

/** The Stitch is a laser at speed and a hose standing still: the cone is a function of the shooter's 3D speed. */
export const STITCH = {
    speedLoose: 3, // m/s: at or below this the cone is at its widest
    speedTight: 14, // m/s: at or above this it is a laser
    coneLooseDeg: 0.6, // first shot
    coneTightDeg: 0.15,
    bloomLooseDeg: 3.0, // added at full bloom
    bloomTightDeg: 0.6,
    bloomPerShot: 0.16,
    bloomDecayPerS: 1.4,
}

/** The Kickshot is a shotgun and a thruster: a fixed pattern that can be learned, a recoil that moves the shooter. */
export const KICKSHOT = {
    innerCount: 3,
    innerDeg: 1.5,
    outerCount: 6,
    outerDeg: 3.6,
    jitterDeg: 0.25,
    falloffStartM: 8, // full damage up to here
    falloffEndM: 25, // linear down to falloffMin here, flat beyond
    falloffMin: 0.35,
    kickGround: 3.0, // m/s along minus the view direction
    kickAir: 7.0, // the first blast of an airtime, and a blast from the ground aimed below jumpPitchDeg
    kickAirRepeat: 4.2, // every further blast before touching ground or a wall
    brakeKeep: 0.4, // share kept of the part of a kick that opposes the shooter's own horizontal velocity
    boostCapMps: 16, // a kick adds horizontal speed only up to this; a shooter already faster keeps what they have
    jumpPitchDeg: -45,
}

/** The Thumper is the rocket jump: its own blast pushes the shooter harder than anyone else and costs little. */
export const THUMPER = {
    speed: 30, // m/s, not inherited from the shooter
    gravity: 4,
    lifeTicks: 480,
    shellRadiusM: 0.1, // direct hits are tested against capsules grown by this
    splashDamage: 80,
    splashRadiusM: 3.5,
    directUp: 4, // m/s upward added to a direct hit's knockback: pops the target up for a follow-up
    selfKnockback: 12,
    selfDamageScale: 0.25,
    selfDamageMax: 20,
}

/** The Lance charges while fire is held and pays for the shooter's speed on the tick it fires. */
export const LANCE = {
    damageMin: 40, // at zero charge; WEAPONS[WEAPON_LANCE].damage at full
    chargeMin: 0.2, // a tap keeps charging to here, then fires: never a dead click
    holdTicks: 240, // a full charge fires by itself after this
    speedMin: 8, // m/s: no bonus at or below
    speedSpan: 12, // full bonus at speedMin + speedSpan
    speedBonus: 0.75,
    beamRadiusM: 0.08,
    pierce: 4,
}

export const LANCE_IDLE = 0
export const LANCE_CHARGING = 1
export const LANCE_COMMITTED = 2 // released before chargeMin: charges on to it, then fires
export const LANCE_LOCKED = 3 // fired by itself with the button held: wants a release before it charges again

export type ProjectileDef = {
    speed: number // m/s at launch, for whoever fires it
    gravity: number
    lifeTicks: number
    radiusM: number
    damage: number // direct hit
    splashDamage: number
    splashRadiusM: number // 0: no blast
    knockback: number
    directUp: number
    weapon: number // the id its events carry: a WEAPON_*, or -1 for an enemy's shot
}

/** Indexed by PROJ_*. The enemy kinds are starting values for the enemies phase, which owns their tuning. */
export const PROJECTILES: ProjectileDef[] = []
PROJECTILES[PROJ_THUMPER] = {
    speed: THUMPER.speed,
    gravity: THUMPER.gravity,
    lifeTicks: THUMPER.lifeTicks,
    radiusM: THUMPER.shellRadiusM,
    damage: WEAPONS[WEAPON_THUMPER].damage,
    splashDamage: THUMPER.splashDamage,
    splashRadiusM: THUMPER.splashRadiusM,
    knockback: WEAPONS[WEAPON_THUMPER].knockback,
    directUp: THUMPER.directUp,
    weapon: WEAPON_THUMPER,
}
PROJECTILES[PROJ_BOLT] = {
    speed: 18,
    gravity: 0,
    lifeTicks: 360,
    radiusM: 0.15,
    damage: 12,
    splashDamage: 0,
    splashRadiusM: 0,
    knockback: 1.5,
    directUp: 0,
    weapon: -1,
}
PROJECTILES[PROJ_MORTAR] = {
    speed: 16,
    gravity: 14,
    lifeTicks: 720,
    radiusM: 0.2,
    damage: 20,
    splashDamage: 30,
    splashRadiusM: 4,
    knockback: 8,
    directUp: 0,
    weapon: -1,
}
PROJECTILES[PROJ_MOTE] = {
    speed: 24,
    gravity: 0,
    lifeTicks: 300,
    radiusM: 0.12,
    damage: 6,
    splashDamage: 0,
    splashRadiusM: 0,
    knockback: 0.8,
    directUp: 0,
    weapon: -1,
}

/** The crit zone of a capsule: its top quarter (an enemy's head, an actor's head and shoulders). */
const CRIT_ZONE = 0.75
/** An enemy stops what it was doing for 150 ms when hurt. */
const FLINCH_TICKS = 18
/** An empty weapon clicks on every press, and at this pace while fire stays held. */
const DRY_FIRE_TICKS = 48
/** A fire press this early still shoots when the weapon comes ready: a tap just before the refire ends counts. */
const FIRE_BUFFER_TICKS = 10
/** Summed hitscan pushes on an actor below this are added quietly: Stitch fire must not suspend ground friction. */
const SHOVE_MIN = 2.0
const DEG = Math.PI / 180

// ---- public helpers ------------------------------------------------------------------------------------------------

/** The Stitch's cone half-angle in degrees. The HUD draws its crosshair from this, so the crosshair is honest. */
export function stitchConeDeg(speed: number, bloom: number): number {
    const s = saturate((speed - STITCH.speedLoose) / (STITCH.speedTight - STITCH.speedLoose))
    const still = lerp(STITCH.coneLooseDeg, STITCH.coneTightDeg, s)
    return still + bloom * lerp(STITCH.bloomLooseDeg, STITCH.bloomTightDeg, s)
}

/** Lance damage for a charge (0..1) and the shooter's 3D speed in m/s. */
export function lanceDamage(charge: number, speed: number): number {
    const base = lerp(LANCE.damageMin, WEAPONS[WEAPON_LANCE].damage, charge)
    return base * (1 + LANCE.speedBonus * saturate((speed - LANCE.speedMin) / LANCE.speedSpan))
}

/** Share of a Kickshot pellet's damage left at a distance. */
export function kickshotFalloff(distM: number): number {
    const t = saturate((distM - KICKSHOT.falloffStartM) / (KICKSHOT.falloffEndM - KICKSHOT.falloffStartM))
    return lerp(1, KICKSHOT.falloffMin, t)
}

/** Every weapon field back to its spawn state: Stitch in hand, full ammo, nothing charged, every timer clear. */
export function resetActorWeapons(a: Actor): void {
    a.weapon = WEAPON_STITCH
    a.pendingWeapon = -1
    a.switchTicks = 0
    if (a.ammo === undefined || a.ammo.length !== WEAPON_COUNT) a.ammo = [0, 0, 0, 0]
    for (let i = 0; i < WEAPON_COUNT; i++) a.ammo[i] = WEAPONS[i].ammo
    a.refireTicks = 0
    a.charge = 0
    a.bloom = 0
    resetWeaponTimers(a)
}

function resetWeaponTimers(a: Actor): void {
    if (a.refire === undefined || a.refire.length !== WEAPON_COUNT) a.refire = [0, 0, 0, 0]
    for (let i = 0; i < WEAPON_COUNT; i++) a.refire[i] = 0
    a.lanceState = LANCE_IDLE
    a.chargeHeldTicks = 0
    a.airBlasts = 0
    a.prevFire = false
    a.fireBufferTicks = 0
}

/** Adds a projectile to the world, reusing a dead slot so a long fight does not grow the list. */
export function spawnProjectile(
    w: World,
    kind: number,
    pos: Vec3,
    vel: Vec3,
    ownerActor: number,
    ownerEnemy: number,
    team: number,
): Projectile {
    const list = w.projectiles
    let p: Projectile | undefined
    for (let i = 0; i < list.length; i++) {
        if (!list[i].alive) {
            p = list[i]
            break
        }
    }
    if (p === undefined) {
        p = {
            id: 0,
            kind: 0,
            alive: false,
            ownerActor: -1,
            ownerEnemy: -1,
            team: 0,
            pos: v3(),
            prevPos: v3(),
            vel: v3(),
            lifeTicks: 0,
        }
        list.push(p)
    }
    p.id = w.nextId++
    p.kind = kind
    p.alive = true
    p.ownerActor = ownerActor
    p.ownerEnemy = ownerEnemy
    p.team = team
    v3copy(p.pos, pos)
    v3copy(p.prevPos, pos)
    v3copy(p.vel, vel)
    p.lifeTicks = PROJECTILES[kind].lifeTicks
    return p
}

// ---- scratch -------------------------------------------------------------------------------------------------------

const tr = makeTrace()
const eye = v3()
const aim = v3()
const basisRight = v3()
const basisUp = v3()
const shotDir = v3()
const rayEnd = v3()
const hitPos = v3()
const impulse = v3()
const center = v3()
const probe = v3()
const blastDir = v3()
const flightDir = v3()
const segEnd = v3()

// The result of findTarget.
const TARGET_NONE = 0
const TARGET_ENEMY = 1
const TARGET_ACTOR = 2
let targetKind = TARGET_NONE
let targetIndex = -1 // index into world.enemies or world.actors
let targetT = 0
let targetCrit = false

// What the Lance has already passed through this shot, as kind * PIERCE_KEY + index.
const PIERCE_KEY = 1 << 20
const pierced = new Int32Array(16)
let piercedCount = 0

// The target a shell hit directly takes the direct damage and is left out of the blast.
let blastSkipKind = TARGET_NONE
let blastSkipIndex = -1

// Where and how the hit being resolved landed, for the event damageActor emits (its signature carries neither).
let actorHitKnown = false
let actorHitCrit = false
const actorHitPos = v3()

// Hitscan pushes on actors, summed over one trigger pull (x, y, z per actor) so ten pellets are one shove.
const shove: number[] = []
let shoved = false

const colOf = (w: World): CollisionWorld => w.level.col as CollisionWorld

/** Knockback is an impulse; an enemy's mass scales with its health so the big ones stand their ground. */
const enemyMass = (e: Enemy): number => Math.max(0.5, e.maxHealth / 100)

// ---- hit tests -----------------------------------------------------------------------------------------------------

/**
 * Distance along a unit ray to a vertical capsule standing on (cx, baseY, cz), or -1. Zero when the ray starts
 * inside, so a point-blank shot still lands.
 */
function rayCapsule(
    o: Vec3,
    d: Vec3,
    maxT: number,
    cx: number,
    baseY: number,
    cz: number,
    r: number,
    h: number,
): number {
    // The capsule is a segment between two sphere centers, swept by r. A capsule shorter than it is wide is a sphere.
    let y0 = baseY + r
    let y1 = baseY + h - r
    if (y1 < y0) y0 = y1 = baseY + h * 0.5
    const px = o.x - cx
    const pz = o.z - cz
    const r2 = r * r
    const flat2 = px * px + pz * pz

    const nearY = o.y < y0 ? y0 : o.y > y1 ? y1 : o.y
    if (flat2 + (o.y - nearY) * (o.y - nearY) <= r2) return 0

    // The first entry into a union of convex shapes is the earliest entry into any of them: side, then the two caps.
    let best = Infinity
    const a = d.x * d.x + d.z * d.z
    if (a > 1e-12) {
        const b = px * d.x + pz * d.z
        const disc = b * b - a * (flat2 - r2)
        if (disc >= 0) {
            const t = (-b - Math.sqrt(disc)) / a
            if (t >= 0) {
                const y = o.y + d.y * t
                if (y >= y0 && y <= y1) best = t
            }
        }
    }
    for (let i = 0; i < 2; i++) {
        const py = o.y - (i === 0 ? y0 : y1)
        const b = px * d.x + py * d.y + pz * d.z
        const disc = b * b - (flat2 + py * py - r2)
        if (disc < 0) continue
        const t = -b - Math.sqrt(disc)
        if (t >= 0 && t < best) best = t
    }
    return best <= maxT ? best : -1
}

function wasPierced(key: number): boolean {
    for (let i = 0; i < piercedCount; i++) if (pierced[i] === key) return true
    return false
}

/**
 * Finds the nearest living capsule along a unit ray within maxT and writes target*. Capsules are grown by `grow`
 * (the Lance's beam, a shell's radius). An actor's shot skips itself and its team; an enemy's shot (hitEnemies
 * false) skips enemies, so constructs never fight each other.
 */
function findTarget(
    w: World,
    selfActor: number,
    team: number,
    hitEnemies: boolean,
    o: Vec3,
    d: Vec3,
    maxT: number,
    grow: number,
): boolean {
    targetKind = TARGET_NONE
    targetIndex = -1
    let best = maxT
    if (hitEnemies) {
        const enemies = w.enemies
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i]
            if (!e.alive) continue
            if (piercedCount > 0 && wasPierced(TARGET_ENEMY * PIERCE_KEY + i)) continue
            const t = rayCapsule(o, d, best, e.pos.x, e.pos.y - grow, e.pos.z, e.radius + grow, e.height + grow * 2)
            if (t < 0 || (t === best && targetKind !== TARGET_NONE)) continue
            best = t
            targetKind = TARGET_ENEMY
            targetIndex = i
            targetCrit = o.y + d.y * t >= e.pos.y + e.height * CRIT_ZONE
        }
    }
    const actors = w.actors
    for (let i = 0; i < actors.length; i++) {
        const x = actors[i]
        if (!x.alive || x.id === selfActor || x.team === team) continue
        if (piercedCount > 0 && wasPierced(TARGET_ACTOR * PIERCE_KEY + i)) continue
        const h = x.crouched ? HULL_HEIGHT_LOW : HULL_HEIGHT
        const t = rayCapsule(o, d, best, x.pos.x, x.pos.y - grow, x.pos.z, HULL_RADIUS + grow, h + grow * 2)
        if (t < 0 || (t === best && targetKind !== TARGET_NONE)) continue
        best = t
        targetKind = TARGET_ACTOR
        targetIndex = i
        targetCrit = o.y + d.y * t >= x.pos.y + h * CRIT_ZONE
    }
    targetT = best
    return targetKind !== TARGET_NONE
}

// ---- damage --------------------------------------------------------------------------------------------------------

/** Health, flinch and death for an enemy. `pos` is where the hit landed, `dir` the way it was travelling. */
export function damageEnemy(
    w: World,
    e: Enemy,
    amount: number,
    dir: Vec3,
    pos: Vec3,
    weapon: number,
    attacker: number,
    crit: boolean,
): void {
    if (!e.alive || amount <= 0) return
    e.health -= amount
    e.flinchTicks = FLINCH_TICKS
    const killed = e.health <= 0
    w.events.push({
        type: 'hit',
        actor: attacker,
        weapon,
        enemy: e.id,
        victim: -1,
        pos: v3clone(pos),
        dir: v3clone(dir),
        damage: amount,
        crit,
        killed,
    })
    if (!killed) return
    e.health = 0
    e.alive = false
    w.events.push({
        type: 'enemyDie',
        enemy: e.id,
        kind: e.kind,
        pos: v3clone(e.pos),
        dir: v3clone(dir),
        weapon,
        actor: attacker,
        crit,
    })
    const by = attacker >= 0 ? w.actors[attacker] : undefined
    if (by !== undefined) {
        by.kills++
        by.score++
    }
}

/**
 * Health and death for an actor. Hurting yourself (attacker is the actor) is felt but is not a hit: no marker.
 * A kill is a point, taking your own life costs one.
 */
export function damageActor(w: World, a: Actor, amount: number, dir: Vec3, weapon: number, attacker: number): void {
    if (!a.alive || amount <= 0) return
    a.health -= amount
    a.lastHurtTick = w.tick
    v3copy(a.lastHurtDir, dir)
    const killed = a.health <= 0
    if (killed) a.health = 0
    w.events.push({ type: 'actorHurt', actor: a.id, amount, dir: v3clone(dir), health: a.health })
    if (attacker !== a.id) {
        const pos = v3clone(a.pos)
        if (actorHitKnown) v3copy(pos, actorHitPos)
        else pos.y += (a.crouched ? HULL_HEIGHT_LOW : HULL_HEIGHT) * 0.5
        w.events.push({
            type: 'hit',
            actor: attacker,
            weapon,
            enemy: -1,
            victim: a.id,
            pos,
            dir: v3clone(dir),
            damage: amount,
            crit: actorHitKnown && actorHitCrit,
            killed,
        })
    }
    if (!killed) return
    a.alive = false
    a.deaths++
    a.charge = 0
    a.lanceState = LANCE_IDLE
    w.events.push({ type: 'actorDie', actor: a.id, killer: attacker, weapon })
    const by = attacker >= 0 ? w.actors[attacker] : undefined
    if (by === a) a.score--
    else if (by !== undefined) {
        by.kills++
        by.score++
    }
}

/** True when a blast at `from` can see the capsule: its center first, then its head and its feet. */
function blastSees(col: CollisionWorld, from: Vec3, x: number, baseY: number, z: number, h: number): boolean {
    v3set(probe, x, baseY + h * 0.5, z)
    if (traceRay(col, tr, from, probe).fraction >= 1) return true
    probe.y = baseY + h - 0.1
    if (traceRay(col, tr, from, probe).fraction >= 1) return true
    probe.y = baseY + 0.1
    return traceRay(col, tr, from, probe).fraction >= 1
}

/**
 * A blast: damage and knockback fall linearly with the distance from `pos` to a target's center, and need a clear
 * line to it. Everything in range is thrown, the attacker included: its own weapon's self values apply (the
 * Thumper pushes its shooter harder and hurts it far less), which is what makes a rocket jump. Teammates are thrown
 * but not hurt. A blast with no actor behind it (attacker -1: an enemy's shell) leaves enemies alone.
 */
export function radiusDamage(
    w: World,
    pos: Vec3,
    radius: number,
    damage: number,
    knockback: number,
    weapon: number,
    attacker: number,
): void {
    const col = colOf(w)
    w.events.push({ type: 'explosion', pos: v3clone(pos), radius, actor: attacker })
    const skipKind = blastSkipKind
    const skipIndex = blastSkipIndex
    blastSkipKind = TARGET_NONE
    const by = attacker >= 0 ? w.actors[attacker] : undefined

    if (by !== undefined) {
        const enemies = w.enemies
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i]
            if (!e.alive || (skipKind === TARGET_ENEMY && skipIndex === i)) continue
            v3set(center, e.pos.x, e.pos.y + e.height * 0.5, e.pos.z)
            const dist = blastOffset(pos)
            if (dist >= radius || !blastSees(col, pos, e.pos.x, e.pos.y, e.pos.z, e.height)) continue
            const f = 1 - dist / radius
            v3addScaled(e.vel, e.vel, blastDir, (knockback * f) / enemyMass(e))
            damageEnemy(w, e, damage * f, blastDir, center, weapon, attacker, false)
        }
    }

    const selfDef = weapon === WEAPON_THUMPER ? THUMPER : undefined
    const actors = w.actors
    for (let i = 0; i < actors.length; i++) {
        const a = actors[i]
        if (!a.alive || (skipKind === TARGET_ACTOR && skipIndex === i)) continue
        const h = a.crouched ? HULL_HEIGHT_LOW : HULL_HEIGHT
        v3set(center, a.pos.x, a.pos.y + h * 0.5, a.pos.z)
        const dist = blastOffset(pos)
        if (dist >= radius || !blastSees(col, pos, a.pos.x, a.pos.y, a.pos.z, h)) continue
        const f = 1 - dist / radius
        const self = a === by
        const push = self && selfDef !== undefined ? selfDef.selfKnockback : knockback
        applyKnockback(a, v3addScaled(impulse, ZERO, blastDir, push * f))
        let amount = damage * f
        if (self) {
            if (selfDef !== undefined) amount = Math.min(amount * selfDef.selfDamageScale, selfDef.selfDamageMax)
        } else if (by !== undefined && by.team === a.team) amount = 0
        damageActor(w, a, amount, blastDir, weapon, attacker)
    }
}

const ZERO: Vec3 = v3()

/** Writes blastDir (from the blast toward `center`, straight up when they coincide) and returns the distance. */
function blastOffset(pos: Vec3): number {
    v3set(blastDir, center.x - pos.x, center.y - pos.y, center.z - pos.z)
    const dist = v3normalize(blastDir, blastDir)
    if (dist < 1e-6) v3set(blastDir, 0, 1, 0)
    return dist
}

// ---- hitscan -------------------------------------------------------------------------------------------------------

/** Applies one hitscan hit to the target findTarget just wrote. `at` is where it landed, `dir` the shot's way. */
function strike(w: World, a: Actor, def: WeaponDef, dir: Vec3, at: Vec3, damage: number, knockback: number): void {
    const amount = targetCrit ? damage * def.critMul : damage
    const crit = targetCrit && def.critMul > 1
    if (targetKind === TARGET_ENEMY) {
        const e = w.enemies[targetIndex]
        v3addScaled(e.vel, e.vel, dir, knockback / enemyMass(e))
        damageEnemy(w, e, amount, dir, at, def.id, a.id, crit)
        return
    }
    const x = w.actors[targetIndex]
    while (shove.length < w.actors.length * 3) shove.push(0)
    shove[targetIndex * 3] += dir.x * knockback
    shove[targetIndex * 3 + 1] += dir.y * knockback
    shove[targetIndex * 3 + 2] += dir.z * knockback
    shoved = true
    actorHitKnown = true
    actorHitCrit = crit
    v3copy(actorHitPos, at)
    damageActor(w, x, amount, dir, def.id, a.id)
    actorHitKnown = false
}

/** Hands out the pushes one trigger pull summed up. Small ones skip applyKnockback and its friction holiday. */
function flushShoves(w: World): void {
    if (!shoved) return
    shoved = false
    const actors = w.actors
    for (let i = 0; i < actors.length; i++) {
        const x = shove[i * 3]
        const y = shove[i * 3 + 1]
        const z = shove[i * 3 + 2]
        if (x === 0 && y === 0 && z === 0) continue
        shove[i * 3] = 0
        shove[i * 3 + 1] = 0
        shove[i * 3 + 2] = 0
        const target = actors[i]
        if (x * x + y * y + z * z >= SHOVE_MIN * SHOVE_MIN) applyKnockback(target, v3set(impulse, x, y, z))
        else v3set(target.vel, target.vel.x + x, target.vel.y + y, target.vel.z + z)
    }
}

function emitImpact(w: World, weapon: number): void {
    // A ray that starts inside a brush reports no face: there is nothing to mark.
    if (tr.brush < 0 || tr.allSolid) return
    const mat = w.level.brushes[tr.brush].mat
    w.events.push({ type: 'impact', weapon, pos: v3clone(tr.endpos), normal: v3clone(tr.normal), mat })
}

/** One round or pellet from the eye along `dir`: the nearest of the world and the capsules takes it. */
function shootRay(w: World, a: Actor, def: WeaponDef, dir: Vec3): void {
    v3addScaled(rayEnd, eye, dir, def.rangeM)
    traceRay(colOf(w), tr, eye, rayEnd)
    if (findTarget(w, a.id, a.team, true, eye, dir, tr.fraction * def.rangeM, 0)) {
        v3addScaled(hitPos, eye, dir, targetT)
        const scale = def.id === WEAPON_KICKSHOT ? kickshotFalloff(targetT) : 1
        w.events.push({ type: 'tracer', actor: a.id, weapon: def.id, from: v3clone(eye), to: v3clone(hitPos) })
        strike(w, a, def, dir, hitPos, def.damage * scale, def.knockback * scale)
        return
    }
    w.events.push({ type: 'tracer', actor: a.id, weapon: def.id, from: v3clone(eye), to: v3clone(tr.endpos) })
    if (tr.fraction < 1) emitImpact(w, def.id)
}

/** Writes shotDir: `aim` tilted by the tangent-plane offset (x along the view's right, y along its up). */
function offsetDir(x: number, y: number): Vec3 {
    shotDir.x = aim.x + basisRight.x * x + basisUp.x * y
    shotDir.y = aim.y + basisRight.y * x + basisUp.y * y
    shotDir.z = aim.z + basisRight.z * x + basisUp.z * y
    v3normalize(shotDir, shotDir)
    return shotDir
}

function fireStitch(w: World, a: Actor, def: WeaponDef): void {
    // Uniform in the disc: the square root keeps the center from being favored.
    const cone = Math.tan(stitchConeDeg(v3len(a.vel), a.bloom) * DEG) * Math.sqrt(rngNext(w.rng))
    const turn = rngNext(w.rng) * Math.PI * 2
    shootRay(w, a, def, offsetDir(Math.cos(turn) * cone, Math.sin(turn) * cone))
    a.bloom = Math.min(1, a.bloom + STITCH.bloomPerShot)
}

function firePellet(w: World, a: Actor, def: WeaponDef, ringDeg: number, turn: number): void {
    const ring = Math.tan(ringDeg * DEG)
    const jitter = Math.tan(KICKSHOT.jitterDeg * DEG) * Math.sqrt(rngNext(w.rng))
    const jitterTurn = rngNext(w.rng) * Math.PI * 2
    const x = Math.cos(turn) * ring + Math.cos(jitterTurn) * jitter
    const y = Math.sin(turn) * ring + Math.sin(jitterTurn) * jitter
    shootRay(w, a, def, offsetDir(x, y))
}

function fireKickshot(w: World, a: Actor, def: WeaponDef, pitch: number): void {
    // One at the center, a ring of three, a ring of six: a pattern that can be learned, turned by a seeded angle
    // so it never stamps the same holes twice.
    const turn = rngNext(w.rng) * Math.PI * 2
    firePellet(w, a, def, 0, 0)
    for (let i = 0; i < KICKSHOT.innerCount; i++) {
        firePellet(w, a, def, KICKSHOT.innerDeg, turn + (i * Math.PI * 2) / KICKSHOT.innerCount)
    }
    for (let i = 0; i < KICKSHOT.outerCount; i++) {
        firePellet(w, a, def, KICKSHOT.outerDeg, turn + ((i + 0.5) * Math.PI * 2) / KICKSHOT.outerCount)
    }

    // The gun kicks its shooter along minus the view: backward it is a boost, forward a soft brake, down a jump.
    // The first blast of an airtime is the big one, and boostCapMps below stops a held trigger chaining into a runaway.
    let kick = KICKSHOT.kickGround
    if (!a.onGround) {
        kick = a.airBlasts === 0 ? KICKSHOT.kickAir : KICKSHOT.kickAirRepeat
        a.airBlasts++
    } else if (pitch < KICKSHOT.jumpPitchDeg * DEG) {
        kick = KICKSHOT.kickAir
        a.airBlasts = 1
    }
    v3addScaled(impulse, ZERO, aim, -kick)
    // Shooting the way you are going must not cost the run: most of the kick against your own travel is dropped.
    const hs = Math.hypot(a.vel.x, a.vel.z)
    if (hs > 1) {
        const ux = a.vel.x / hs
        const uz = a.vel.z / hs
        const opp = impulse.x * ux + impulse.z * uz
        if (opp < 0) {
            impulse.x -= ux * opp * (1 - KICKSHOT.brakeKeep)
            impulse.z -= uz * opp * (1 - KICKSHOT.brakeKeep)
        }
    }
    // A boost is a way up to boostCapMps and never past it: the horizontal kick is cut to the share that fits under
    // the cap, or under the speed the shooter already had. The lift is not touched.
    const capMps = Math.max(hs, KICKSHOT.boostCapMps)
    const afterX = a.vel.x + impulse.x
    const afterZ = a.vel.z + impulse.z
    if (afterX * afterX + afterZ * afterZ > capMps * capMps) {
        // The largest share s with |vel + s * impulse| = cap. The kick is not zero here, or the test above fails.
        const qa = impulse.x * impulse.x + impulse.z * impulse.z
        const qb = 2 * (a.vel.x * impulse.x + a.vel.z * impulse.z)
        const qc = hs * hs - capMps * capMps
        const share = (-qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc))) / (2 * qa)
        impulse.x *= share
        impulse.z *= share
    }
    applyKnockback(a, impulse)
}

function fireThumper(w: World, a: Actor): void {
    // The shell leaves the eye at its own speed, whatever the shooter is doing: a shot at your feet at 20 m/s
    // still lands under you.
    spawnProjectile(w, PROJ_THUMPER, eye, v3addScaled(impulse, ZERO, aim, THUMPER.speed), a.id, -1, a.team)
}

function fireLance(w: World, a: Actor, def: WeaponDef): void {
    const charge = a.charge
    const damage = lanceDamage(charge, v3len(a.vel))
    const knockback = def.knockback * charge
    v3addScaled(rayEnd, eye, aim, def.rangeM)
    traceRay(colOf(w), tr, eye, rayEnd)
    const wallT = tr.fraction * def.rangeM
    // The beam stops at the world and runs through up to four bodies on the way, each taking the full hit.
    piercedCount = 0
    while (piercedCount < LANCE.pierce && findTarget(w, a.id, a.team, true, eye, aim, wallT, LANCE.beamRadiusM)) {
        pierced[piercedCount++] = targetKind * PIERCE_KEY + targetIndex
        v3addScaled(hitPos, eye, aim, targetT)
        strike(w, a, def, aim, hitPos, damage, knockback)
    }
    piercedCount = 0
    w.events.push({ type: 'tracer', actor: a.id, weapon: def.id, from: v3clone(eye), to: v3clone(tr.endpos) })
    if (tr.fraction < 1) emitImpact(w, def.id)
}

/** One trigger pull of the weapon in hand: ammo, the refire timer, the event, the shot. */
function fireWeapon(w: World, a: Actor, cmd: InputCmd): void {
    const def = WEAPONS[a.weapon]
    a.ammo[def.id]--
    a.refire[def.id] = def.intervalTicks
    a.fireBufferTicks = 0
    eyePos(a, eye)
    viewDir(aim, cmd.yaw, cmd.pitch)
    yawRight(basisRight, cmd.yaw)
    v3cross(basisUp, basisRight, aim)
    w.events.push({
        type: 'fire',
        actor: a.id,
        weapon: def.id,
        origin: v3clone(eye),
        dir: v3clone(aim),
        charge: def.id === WEAPON_LANCE ? a.charge : 0,
    })
    if (def.id === WEAPON_STITCH) fireStitch(w, a, def)
    else if (def.id === WEAPON_KICKSHOT) fireKickshot(w, a, def, cmd.pitch)
    else if (def.id === WEAPON_THUMPER) fireThumper(w, a)
    else fireLance(w, a, def)
    flushShoves(w)
}

// ---- the weapon step -----------------------------------------------------------------------------------------------

/** An empty weapon: a click on the press, and a slow click while the trigger stays down. */
function dryFire(w: World, a: Actor, pressed: boolean): void {
    const i = a.weapon
    if (!pressed && a.refire[i] > 0) return
    w.events.push({ type: 'dryFire', actor: a.id, weapon: i })
    if (a.refire[i] < DRY_FIRE_TICKS) a.refire[i] = DRY_FIRE_TICKS
    a.fireBufferTicks = 0
}

function stepLance(w: World, a: Actor, cmd: InputCmd, fire: boolean, pressed: boolean): void {
    const def = WEAPONS[WEAPON_LANCE]
    if (a.lanceState === LANCE_LOCKED && !fire) a.lanceState = LANCE_IDLE
    if (a.lanceState === LANCE_IDLE) {
        if (!fire && a.fireBufferTicks === 0) return
        if (a.ammo[WEAPON_LANCE] <= 0) {
            if (fire) dryFire(w, a, pressed)
            return
        }
        if (a.refire[WEAPON_LANCE] > 0) return
        // A press that was buffered and already let go is a tap: it charges to the minimum and fires.
        a.lanceState = fire ? LANCE_CHARGING : LANCE_COMMITTED
        a.charge = 0
        a.chargeHeldTicks = 0
        a.fireBufferTicks = 0
        w.events.push({ type: 'chargeStart', actor: a.id })
    }
    if (a.lanceState === LANCE_LOCKED) return

    if (a.lanceState === LANCE_CHARGING && !fire) {
        if (a.charge >= LANCE.chargeMin) {
            releaseLance(w, a, cmd, false)
            return
        }
        a.lanceState = LANCE_COMMITTED
    }
    a.charge += 1 / def.chargeTicks
    // Seventy-two additions of a seventy-second do not land on 1 exactly.
    if (a.charge > 1 - 1e-9) a.charge = 1
    if (a.lanceState === LANCE_COMMITTED) {
        if (a.charge >= LANCE.chargeMin) releaseLance(w, a, cmd, fire)
    } else if (a.charge >= 1 && ++a.chargeHeldTicks > LANCE.holdTicks) {
        releaseLance(w, a, cmd, true)
    }
}

function releaseLance(w: World, a: Actor, cmd: InputCmd, held: boolean): void {
    fireWeapon(w, a, cmd)
    a.charge = 0
    a.chargeHeldTicks = 0
    // "Fire repeats while held, except the Lance": a shot that left with the button down wants a fresh press.
    a.lanceState = held ? LANCE_LOCKED : LANCE_IDLE
}

/** One tick of an actor's weapons: timers, switching, charging and firing. Runs after the actor has moved. */
export function stepActorWeapons(w: World, a: Actor, cmd: InputCmd): void {
    // createActor belongs to the movement module; an actor it built before these fields existed gets them here.
    if (a.refire === undefined || a.fireBufferTicks === undefined) resetWeaponTimers(a)
    const fire = (cmd.buttons & BTN_FIRE) !== 0
    const pressed = fire && !a.prevFire
    a.prevFire = fire
    if (!a.alive) return

    const refire = a.refire
    for (let i = 0; i < WEAPON_COUNT; i++) if (refire[i] > 0) refire[i]--
    if (a.bloom > 0) a.bloom = Math.max(0, a.bloom - STITCH.bloomDecayPerS * DT)
    if (a.onGround || a.wallRunning) a.airBlasts = 0
    if (pressed) a.fireBufferTicks = FIRE_BUFFER_TICKS
    else if (a.fireBufferTicks > 0) a.fireBufferTicks--

    const select = cmd.select
    if (select >= 0 && select < WEAPON_COUNT && select !== a.weapon) {
        // The new weapon is in hand at once and takes its raise time to come up. Switching away drops a charge.
        a.weapon = select
        a.pendingWeapon = select
        a.switchTicks = WEAPONS[select].raiseTicks
        a.charge = 0
        a.chargeHeldTicks = 0
        a.lanceState = LANCE_IDLE
        w.events.push({ type: 'weaponSwitch', actor: a.id, weapon: select })
    } else if (a.switchTicks > 0 && --a.switchTicks === 0) {
        a.pendingWeapon = -1
    }

    if (a.switchTicks === 0) {
        if (a.weapon === WEAPON_LANCE) stepLance(w, a, cmd, fire, pressed)
        else if (fire || a.fireBufferTicks > 0) {
            if (a.ammo[a.weapon] <= 0) {
                if (fire) dryFire(w, a, pressed)
            } else if (refire[a.weapon] === 0) fireWeapon(w, a, cmd)
        }
    }
    a.refireTicks = refire[a.weapon]
}

// ---- projectiles ---------------------------------------------------------------------------------------------------

/** A projectile ends at `at`: the direct hit if findTarget wrote one, then the blast if its kind has one. */
function detonate(w: World, p: Projectile, def: ProjectileDef, at: Vec3, direct: boolean): void {
    p.alive = false
    v3copy(p.pos, at)
    blastSkipKind = TARGET_NONE
    if (direct) {
        const kind = targetKind
        const index = targetIndex
        v3addScaled(impulse, ZERO, flightDir, def.knockback)
        impulse.y += def.directUp
        if (kind === TARGET_ENEMY) {
            const e = w.enemies[index]
            v3addScaled(e.vel, e.vel, impulse, 1 / enemyMass(e))
            damageEnemy(w, e, def.damage, flightDir, at, def.weapon, p.ownerActor, false)
        } else {
            const x = w.actors[index]
            applyKnockback(x, impulse)
            actorHitKnown = true
            actorHitCrit = false
            v3copy(actorHitPos, at)
            damageActor(w, x, def.damage, flightDir, def.weapon, p.ownerActor)
            actorHitKnown = false
        }
        blastSkipKind = kind
        blastSkipIndex = index
    }
    if (def.splashRadiusM > 0) {
        radiusDamage(w, at, def.splashRadiusM, def.splashDamage, def.knockback, def.weapon, p.ownerActor)
    }
    blastSkipKind = TARGET_NONE
}

/** One tick for every projectile: gravity, a swept move against the world and the capsules, contact. */
export function stepProjectiles(w: World): void {
    const col = colOf(w)
    const list = w.projectiles
    // Only what was alive at the start: nothing here spawns, but the bound keeps that true by construction.
    const count = list.length
    for (let i = 0; i < count; i++) {
        const p = list[i]
        if (!p.alive) continue
        const def = PROJECTILES[p.kind]
        v3copy(p.prevPos, p.pos)
        // Trapezoidal like the player's gravity: an arc that does not depend on the tick rate.
        const vy = p.vel.y
        p.vel.y -= def.gravity * DT
        v3set(segEnd, p.pos.x + p.vel.x * DT, p.pos.y + (vy + p.vel.y) * 0.5 * DT, p.pos.z + p.vel.z * DT)
        v3set(flightDir, segEnd.x - p.pos.x, segEnd.y - p.pos.y, segEnd.z - p.pos.z)
        const len = v3normalize(flightDir, flightDir)
        traceRay(col, tr, p.pos, segEnd)
        const fromActor = p.ownerActor >= 0
        if (findTarget(w, p.ownerActor, p.team, fromActor, p.pos, flightDir, tr.fraction * len, def.radiusM)) {
            detonate(w, p, def, v3addScaled(hitPos, p.pos, flightDir, targetT), true)
        } else if (tr.fraction < 1) {
            emitImpact(w, def.weapon)
            // radiusDamage reuses the trace, so the contact point is copied out first.
            detonate(w, p, def, v3copy(hitPos, tr.endpos), false)
        } else {
            v3copy(p.pos, segEnd)
            if (--p.lifeTicks <= 0) detonate(w, p, def, p.pos, false)
        }
    }
}
