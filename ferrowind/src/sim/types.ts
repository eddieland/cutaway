// The shared contract of the headless simulation. Everything here is plain data: no three, no DOM, no classes.
// Rules for editing: add fields to the type your module owns (see NOTES.md, "Ownership") with a targeted edit;
// never rename or remove a field another module reads.

import type { Rng, Vec3 } from './math.ts'

export const TICK_HZ = 120
export const DT = 1 / TICK_HZ

// ---- input ---------------------------------------------------------------------------------------------------

export const BTN_JUMP = 1
export const BTN_CROUCH = 2 // slide when moving fast, crouch otherwise
export const BTN_FIRE = 4
export const BTN_GRAPPLE = 8

/** One tick of input for one actor. A human, a bot and a replay all drive the simulation with this and only this. */
export type InputCmd = {
    moveX: number // strafe, -1 (left) .. 1 (right)
    moveZ: number // -1 (back) .. 1 (forward)
    yaw: number // absolute view angles for this tick, radians
    pitch: number
    buttons: number // BTN_* bits
    select: number // weapon id to switch to, or -1 to keep
}

// ---- collision -------------------------------------------------------------------------------------------------

export const SURF_NOWALLRUN = 1
export const SURF_NOGRAPPLE = 2
export const SURF_NODRAW = 4 // collides, is not rendered (clip walls)

/** A convex solid: the intersection of half-spaces. A point p is inside when n.p <= d for every plane. */
export type Brush = {
    planes: number[] // nx, ny, nz, d per plane, normals pointing out
    mins: Vec3
    maxs: Vec3
    mat: number // palette / material index, meaning belongs to the level and the renderer
    flags: number // SURF_* bits
}

export type Trace = {
    fraction: number // 0..1 of the move completed
    endpos: Vec3
    normal: Vec3 // surface normal at the hit (zero when fraction is 1)
    startSolid: boolean
    allSolid: boolean
    brush: number // index into the level's brushes, -1 for none
}

// ---- actors: the bodies that an InputCmd drives (the player, bots, ghosts) ------------------------------------------

export const HULL_RADIUS = 0.4 // half width of the box hull
export const HULL_HEIGHT = 1.8
export const HULL_HEIGHT_LOW = 1.0 // crouched or sliding
export const EYE_HEIGHT = 1.62
export const EYE_HEIGHT_LOW = 0.82

export const GRAPPLE_IDLE = 0
export const GRAPPLE_FLYING = 1
export const GRAPPLE_ATTACHED = 2

export const WEAPON_STITCH = 0 // rapid hitscan carbine: tight while you are fast, blooms when you stand
export const WEAPON_KICKSHOT = 1 // shotgun whose recoil throws you backward: an air brake, a jump, a boost
export const WEAPON_THUMPER = 2 // concussion launcher: slow heavy rocket, splash knockback, rocket jumps
export const WEAPON_LANCE = 3 // charged rail: damage scales with your own speed
export const WEAPON_COUNT = 4

export type Actor = {
    id: number // index in world.actors
    name: string
    team: number
    alive: boolean
    health: number
    pos: Vec3 // feet center
    prevPos: Vec3 // position at the previous tick, for interpolation
    vel: Vec3
    yaw: number
    pitch: number
    prevYaw: number
    prevPitch: number
    eyeHeight: number // smoothed by the simulation
    prevEyeHeight: number
    prevButtons: number

    // movement (owned by sim/player.ts)
    onGround: boolean
    groundNormal: Vec3
    airTicks: number // ticks since last grounded, drives coyote time
    jumpBufferTicks: number
    airJumps: number // double jumps left
    crouched: boolean // hull is low
    sliding: boolean
    slideTicks: number
    slideBoostCooldown: number
    wallRunning: boolean
    wallNormal: Vec3
    wallSide: number // -1 wall on the left, 1 on the right, 0 none
    wallTicks: number
    wallCooldown: number
    lastWallBrush: number
    mantling: boolean
    mantleTicks: number
    mantleFrom: Vec3
    mantleTo: Vec3
    grapple: number // GRAPPLE_*
    grapplePoint: Vec3 // hook tip while flying, anchor while attached
    grappleDir: Vec3
    grappleLen: number
    grappleCapMps: number // total speed the pull may raise you to, set at attach from the anchor's elevation
    grappleEnemy: number // enemy id the hook is stuck in, or -1
    grappleCooldown: number
    grappleTicks: number // ticks attached: the pull ramps on it, and the HUD can show the time left
    grappleArmed: boolean // has closed on the anchor fast enough that passing it lets go
    grappleBlockedTicks: number // ticks in a row the line from eye to anchor was blocked
    grappleBufferTicks: number // a press this recent still fires when the cooldown ends
    moveButtons: number // buttons on the previous movement step: edges do not depend on who writes prevButtons
    knockbackTicks: number // while above 0: no ground friction, air-rule acceleration
    groundTicks: number // ticks in a row on the ground, for the lazy hop
    jumpedOff: boolean // left the ground by a jump, so there is no coyote jump
    fallSpeed: number // downward speed going into the last airborne move, m/s: becomes the land impact
    carrySpeed: number // best horizontal speed of the last few ticks: what a mantle hands back
    carryTicks: number
    wallCoyoteTicks: number // a wall-jump is still allowed while above 0
    wallAwayTicks: number // ticks in a row the wish direction pointed off the wall
    lastWallNormal: Vec3 // with lastWallDist: the plane of the last wall run, for the same-wall lockout
    lastWallDist: number
    mantleCooldown: number
    mantleDuration: number // ticks this mantle takes
    mantleSpeed: number // horizontal speed handed back when it ends, m/s
    mantleDir: Vec3 // and its direction

    // weapons (owned by sim/weapons.ts)
    weapon: number // WEAPON_* in hand; changes on the tick a switch starts
    pendingWeapon: number // the weapon being raised, -1 when not switching
    switchTicks: number // raise ticks left: no firing until 0
    ammo: number[]
    refireTicks: number // refire[weapon], mirrored for readers that want one number
    charge: number // 0..1, Lance
    bloom: number // 0..1 current spread
    // The six below start as [0, 0, 0, 0], 0, 0, 0, false, 0; weapons.ts fills them in if createActor did not.
    refire: number[] // ticks until each weapon may fire again: per weapon, so a switch never shortens one
    lanceState: number // LANCE_* in weapons.ts: idle, charging, committed (released early), locked (wants a release)
    chargeHeldTicks: number // Lance: ticks held at full charge, it fires by itself at the limit
    airBlasts: number // Kickshot blasts since last touching ground or a wall
    prevFire: boolean // fire button on the previous weapons step
    fireBufferTicks: number // a press this recent still fires when the weapon comes ready

    // bookkeeping
    lastHurtTick: number
    lastHurtDir: Vec3
    respawnTicks: number
    kills: number
    deaths: number
    score: number
}

// ---- enemies and targets (owned by sim/enemies.ts; Phase 1 only has the practice target) ------------------------

export const ENEMY_TARGET = 0 // practice drone: hovers, drifts, never attacks
export const ENEMY_STOKER = 1 // rusher and flanker
export const ENEMY_WARDEN = 2 // mid-range bolt shooter
export const ENEMY_BELLOWS = 3 // mortar that flushes you out of cover
export const ENEMY_MOTE = 4 // flying harasser

export type Enemy = {
    id: number // unique, never reused
    kind: number
    alive: boolean
    pos: Vec3 // feet center (flying kinds: bottom of the hit capsule)
    prevPos: Vec3
    vel: Vec3
    yaw: number
    prevYaw: number
    health: number
    maxHealth: number
    radius: number // hit capsule
    height: number
    state: number
    stateTicks: number
    flinchTicks: number
    home: Vec3 // where it was spawned: a target hovers around it and comes back to it
    seed: number // 0..1, drawn from world.rng at spawn: sets the phase of its own drift pattern
}

// ---- projectiles (owned by sim/weapons.ts) -----------------------------------------------------------------------

export const PROJ_THUMPER = 0
export const PROJ_BOLT = 1 // warden
export const PROJ_MORTAR = 2 // bellows
export const PROJ_MOTE = 3

export type Projectile = {
    id: number
    kind: number
    alive: boolean
    ownerActor: number // -1 when fired by an enemy
    ownerEnemy: number // -1 when fired by an actor
    team: number
    pos: Vec3
    prevPos: Vec3
    vel: Vec3
    lifeTicks: number // ticks left; it bursts where it is at 0
}

// ---- level ---------------------------------------------------------------------------------------------------

export type SpawnPoint = { pos: Vec3; yaw: number }

export type Level = {
    name: string
    brushes: Brush[]
    col: unknown // CollisionWorld, built by sim/collide.ts buildCollision(brushes)
    mins: Vec3
    maxs: Vec3
    killY: number // falling below this kills
    spawns: SpawnPoint[]
    targetSpawns: Vec3[]
}

// ---- events: what happened this tick, for presentation (sound, effects, HUD), bots and metrics ----------------

export type SimEvent =
    | { type: 'jump'; actor: number; kind: 'ground' | 'double' | 'wall' | 'slide'; speed: number }
    | { type: 'land'; actor: number; impact: number } // impact: downward speed in m/s
    | { type: 'slideStart'; actor: number; speed: number }
    | { type: 'slideEnd'; actor: number }
    | { type: 'wallrunStart'; actor: number; side: number }
    | { type: 'wallrunEnd'; actor: number }
    | { type: 'mantle'; actor: number; height: number }
    | { type: 'grappleFire'; actor: number }
    | { type: 'grappleAttach'; actor: number; pos: Vec3; enemy: number }
    | { type: 'grappleRelease'; actor: number; attached: boolean }
    | { type: 'fire'; actor: number; weapon: number; origin: Vec3; dir: Vec3; charge: number }
    | { type: 'tracer'; actor: number; weapon: number; from: Vec3; to: Vec3 }
    | { type: 'impact'; weapon: number; pos: Vec3; normal: Vec3; mat: number }
    | {
          type: 'hit'
          actor: number // attacker, -1 when not an actor
          weapon: number
          enemy: number // enemy id hit, or -1
          victim: number // actor id hit, or -1
          pos: Vec3
          dir: Vec3
          damage: number
          crit: boolean
          killed: boolean
      }
    | { type: 'explosion'; pos: Vec3; radius: number; actor: number }
    | { type: 'weaponSwitch'; actor: number; weapon: number }
    | { type: 'dryFire'; actor: number; weapon: number }
    | { type: 'chargeStart'; actor: number }
    | { type: 'enemySpawn'; enemy: number; kind: number; pos: Vec3 }
    | {
          type: 'enemyDie'
          enemy: number
          kind: number
          pos: Vec3
          dir: Vec3
          weapon: number
          actor: number
          crit: boolean
      }
    | { type: 'actorHurt'; actor: number; amount: number; dir: Vec3; health: number }
    | { type: 'actorDie'; actor: number; killer: number; weapon: number }
    | { type: 'actorSpawn'; actor: number }

// ---- world ---------------------------------------------------------------------------------------------------

export type World = {
    tick: number
    rng: Rng
    level: Level
    actors: Actor[]
    enemies: Enemy[]
    projectiles: Projectile[]
    nextId: number
    events: SimEvent[] // cleared at the start of every step
}
