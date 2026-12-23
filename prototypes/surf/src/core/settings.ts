/**
 * Everything that changes how the game moves, as plain data. Lengths are engine units, speeds units per second.
 * Where each number comes from, and which were tuned here, is in docs/RESEARCH.md.
 */

/** What the engine is. A preset sets it, and no difficulty slider touches it. */
export interface Engine {
    /** The most speed the air may add toward the way you push, measured along that way. Not a cap on speed. */
    airSpeedCap: number
    runSpeed: number
    groundAccelerate: number
    friction: number
    stopSpeed: number
    jumpSpeed: number
    /** Per axis. */
    maxVelocity: number
    /** Rising faster than this, you are not on the ground, whatever is under you. */
    leaveGroundSpeed: number
    /** A surface whose normal points up less than this is too steep to stand on. */
    walkableNormalY: number
    hullRadius: number
    hullHeight: number
    eyeHeight: number
    /** Holding jump hops on the first tick on the ground. */
    autoHop: boolean
}

/** The old engines' faults, each its own switch. */
export interface Faults {
    /** The physics steps once per drawn frame, so `clientFps` sets the rate and the tick rate slider does nothing. */
    frameRatePhysics: boolean
    /** A step is a whole number of milliseconds, rounded down, so most frame rates play in slow motion. */
    wholeMilliseconds: boolean
    /** Coming to rest within 2 units of the ground, without touching it, throws the fall away: no boost from a slope. */
    landingLuck: boolean
    /** Touch the last bit of a floor and slide off within one tick, and you never landed: the fall is gone. */
    edgeBug: boolean
    /** The seam between two ramp pieces now and then answers as a wall. */
    rampBug: boolean
    /** Rising along a ramp, the air gives a quarter of its push. */
    quarterPush: boolean
    /** Jumping above 1.2 times the run speed cuts you to 0.8 of that. */
    hopSpeedCut: boolean
    /** For 1.3 s after a jump, you walk slower and the next jump is lower. */
    jumpFatigue: boolean
}

/** What the sliders move. */
export interface Difficulty {
    airAccelerate: number
    gravity: number
    /** Multiplies the width of every ramp. */
    rampWidth: number
    /** Degrees added to the slope of every ramp's face. */
    rampSteepnessDeg: number
    tickHz: number
    /** 0 to 1. While A or D is held in the air, your path bends toward where you look, and W is forgiven. */
    strafeAssist: number
    checkpoints: boolean
}

/**
 * The other way to move fast: friction off on contact, so that a hill turns height into speed, and a jetpack to buy the
 * height back. The numbers are tuned here, not sourced.
 */
export interface Ski {
    /** Upward push of the jetpack. It has to beat gravity to climb. */
    jetLift: number
    /** Sideways push of the jetpack toward the keys held, up to `jetPushSpeed` along them. */
    jetPush: number
    jetPushSpeed: number
    energy: number
    drainPerS: number
    rechargePerS: number
    /** How fast skiing bends toward the view, at a crawl. It fades with speed. */
    carveDegPerS: number
}

export interface Settings {
    preset: string
    engine: Engine
    faults: Faults
    difficulty: Difficulty
    /** Skis and a jetpack in place of surfing, or null. */
    ski: Ski | null
    /** The frame rate the player set, which drives the physics only under `frameRatePhysics`. */
    clientFps: number
}

const NO_FAULTS: Faults = {
    frameRatePhysics: false,
    wholeMilliseconds: false,
    landingLuck: false,
    edgeBug: false,
    rampBug: false,
    quarterPush: false,
    hopSpeedCut: false,
    jumpFatigue: false,
}

const ENGINE_16: Engine = {
    airSpeedCap: 30,
    runSpeed: 250,
    groundAccelerate: 5,
    friction: 4,
    stopSpeed: 75,
    jumpSpeed: 268.328,
    maxVelocity: 2000,
    leaveGroundSpeed: 180,
    walkableNormalY: 0.7,
    hullRadius: 16,
    hullHeight: 72,
    eyeHeight: 64,
    autoHop: false,
}

const ENGINE_SOURCE: Engine = { ...ENGINE_16, maxVelocity: 3500, leaveGroundSpeed: 140 }

export const PRESETS = {
    cs16: {
        preset: 'cs16',
        engine: ENGINE_16,
        faults: {
            ...NO_FAULTS,
            frameRatePhysics: true,
            wholeMilliseconds: true,
            landingLuck: true,
            edgeBug: true,
            hopSpeedCut: true,
            jumpFatigue: true,
        },
        difficulty: {
            airAccelerate: 100,
            gravity: 800,
            rampWidth: 1,
            rampSteepnessDeg: 0,
            tickHz: 100,
            strafeAssist: 0,
            checkpoints: true,
        },
        ski: null,
        clientFps: 100,
    },
    source: {
        preset: 'source',
        engine: ENGINE_SOURCE,
        faults: { ...NO_FAULTS, landingLuck: true, edgeBug: true, rampBug: true, quarterPush: true },
        difficulty: {
            airAccelerate: 150,
            gravity: 800,
            rampWidth: 1,
            rampSteepnessDeg: 0,
            tickHz: 200 / 3,
            strafeAssist: 0,
            checkpoints: true,
        },
        ski: null,
        clientFps: 100,
    },
    easy: {
        preset: 'easy',
        engine: { ...ENGINE_SOURCE, autoHop: true },
        faults: NO_FAULTS,
        difficulty: {
            airAccelerate: 400,
            gravity: 640,
            rampWidth: 1.35,
            rampSteepnessDeg: -3,
            tickHz: 128,
            strafeAssist: 0.6,
            checkpoints: true,
        },
        ski: null,
        clientFps: 100,
    },
    ski: {
        preset: 'ski',
        engine: { ...ENGINE_SOURCE, runSpeed: 300, autoHop: true },
        faults: NO_FAULTS,
        difficulty: {
            airAccelerate: 10,
            gravity: 640,
            rampWidth: 1,
            rampSteepnessDeg: 0,
            tickHz: 100,
            strafeAssist: 0,
            checkpoints: true,
        },
        ski: {
            jetLift: 1080,
            jetPush: 420,
            jetPushSpeed: 1000,
            energy: 100,
            drainPerS: 52,
            rechargePerS: 26,
            carveDegPerS: 55,
        },
        clientFps: 100,
    },
} satisfies Record<string, Settings>

export type PresetId = keyof typeof PRESETS

export const clonePreset = (id: PresetId): Settings => structuredClone(PRESETS[id])

export interface Stepping {
    /** Real time between two steps. */
    wallMs: number
    /** Game time one step advances. Shorter than `wallMs` under `wholeMilliseconds`. */
    stepMs: number
}

export const steppingOf = (settings: Settings): Stepping => {
    const rateHz = settings.faults.frameRatePhysics ? settings.clientFps : settings.difficulty.tickHz
    const wallMs = 1000 / rateHz
    return { wallMs, stepMs: settings.faults.wholeMilliseconds ? Math.max(1, Math.floor(wallMs + 1e-9)) : wallMs }
}
