// Boot, the frame loop, the world's lifecycle and the test hook.
//
// One requestAnimationFrame callback does everything, in this order (docs/FEEL.md, section 5):
//   1. input: the mouse has already written the view angles at event time; the gamepad is polled here
//   2. 0 to 8 simulation ticks of 1/120 s from an accumulator, each fed by a command sampled at that moment
//   3. after every tick, its events and then onTick go to every system (sound and effects start this frame)
//   4. every system's frame(): the camera is set from the live view angles and interpolated positions
//   5. one render
// Nothing else schedules work, and nothing in here allocates once the game is running.
//
// URL parameters: ?auto=1 starts in play with no menu and no pointer lock, ?seed=N seeds the world, ?quiet=1 keeps
// audio silent, ?manual=1 is auto with the clock handed to the test hook from the first frame.
//
// The test hook, window.__fps (see TestHook): advance(ticks, cmd?) steps the simulation synchronously and renders
// once. The first call takes the clock away from real time (set __fps.manual = false to give it back), so a capture
// shows exactly the ticks it asked for.

import { buildGym } from '../sim/level.ts'
import { DT, ENEMY_TARGET, WEAPON_KICKSHOT, WEAPON_LANCE, WEAPON_STITCH, WEAPON_THUMPER } from '../sim/types.ts'
import type { InputCmd, SimEvent, World } from '../sim/types.ts'
import { createWorld, makeCmd, stepWorld } from '../sim/world.ts'
import type { Frame, Game, System } from './api.ts'
import { createAudio } from './audio/audio.ts'
import { createHud } from './hud/hud.ts'
import { createInput } from './input.ts'
import { createCamera } from './render/camera.ts'
import { createEnemyView } from './render/enemies.ts'
import { createFx } from './render/fx.ts'
import { createLevelView } from './render/level.ts'
import { createRenderer } from './render/renderer.ts'
import { createViewmodel } from './render/viewmodel.ts'
import { loadSettings, saveSettings } from './settings.ts'

/** What capture, latency and smoke tools drive the game through. */
export type TestHook = {
    /** Resolves once the game has booted and drawn its first frame; rejects with the error when boot failed. */
    ready: Promise<void>
    game: Game
    /**
     * Steps the simulation `ticks` times, right now, then renders once. With `cmd`, every tick uses it (missing
     * fields are neutral, missing angles keep the view); without, ticks read the live input like a real frame does.
     */
    advance(ticks: number, cmd?: Partial<InputCmd>): void
    /** Runs every system's frame with a zero time step and renders: the current state, redrawn. */
    renderNow(): void
    /** Frames rendered since boot. */
    frames: number
    /** True once advance() owns the clock: real time no longer ticks or draws. Set false to hand it back. */
    manual: boolean
    /** Mouse counts and BTN_* bits through the same path as real input, below the pointer lock check. */
    injectMouse(dx: number, dy: number): void
    injectButton(buttons: number, down: boolean): void
}

const MAX_FRAME_S = 0.1 // a hitch or a background tab must not start a spiral of catch-up ticks
const MAX_TICKS_PER_FRAME = 8
// Summing 1/120 s steps drifts by a few ulps; without the slack an exact 60 Hz clock runs 1 tick, then 3.
const TICK_SLACK_S = 1e-9

// Delta snapping: requestAnimationFrame timestamps jitter around the true refresh period (some browsers round them
// to a millisecond), and an unsnapped loop beats (1, 3, 2, 2 ticks) even at a perfect frame rate. So frames are
// paid out as whole refresh periods, and the running difference from the real clock is paid back a little each
// frame: the loop is locked to the display's phase and never drifts from real time.
// FEEL.md asks to snap each delta within 0.3 ms of a multiple. Measured over 60 s of a 60 Hz clock: with 0.2 ms of
// stamp jitter that form beat on 11 frames and paced frames up to 0.40 ms off; with millisecond stamps it never
// snapped (2400 beat frames of 3600, 0.67 ms off). This form: no beat frames in either, at most 0.02 ms off.
const SNAP_SAMPLES = 30 // deltas measured before the first snap
const SNAP_MAX_MULTIPLE = 4
const SNAP_GAIN = 0.05 // share of the running error paid back per frame: jitter is cut twentyfold
const SNAP_HITCH_MS = 1 // a delta further than this from a whole period is a hitch, not jitter
const SNAP_LOST_MS = 3 // a running error this large means the lock is gone
const SNAP_GIVE_UP_FRAMES = 120 // this many more hitches than clean frames: the display changed, measure again

const CAP_SLACK_MS = 1

// Hit stop (docs/FEEL.md, 4.3): a scale on the simulation clock, in real seconds. The look, the camera and the HUD
// stay live, and headless runs count ticks, so nothing a bot or a trial clock measures can see it.
const STOP_LIGHT = 1 // ranks: a stop in progress yields only to a higher one
const STOP_HEAVY = 2
const STOP_DEATH = 3
const STOP_LIGHT_S = 0.045
const STOP_LIGHT_SCALE = 0.1
const STOP_HEAVY_S = 0.07
const STOP_HEAVY_SCALE = 0.05
const STOP_HEAVY_EXTENDED_S = 0.09
const STOP_DEATH_S = 0.4
const STOP_DEATH_SCALE = 0.25
const STOP_EASE_S = 0.03
const HEAVY_ENEMY_HEALTH = 400

function seedFrom(text: string | null): number {
    const n = text === null ? Number.NaN : Number.parseInt(text, 10)
    return Number.isFinite(n) ? n >>> 0 : 1
}

function boot(): TestHook {
    const params = new URLSearchParams(location.search)
    const manualStart = params.get('manual') === '1'
    const auto = manualStart || params.get('auto') === '1'
    const seed = seedFrom(params.get('seed'))

    const canvas = document.getElementById('game')
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('FERROWIND: the page has no <canvas id="game">')
    const hudRoot = document.getElementById('hud')
    if (hudRoot === null) throw new Error('FERROWIND: the page has no #hud element')

    // The level is immutable data, so restarts share it and the level view can tell that nothing has to be rebuilt.
    const level = buildGym()
    const makeWorld = (): World => createWorld({ seed, level, actors: [{ name: 'Runner', team: 0 }] })

    const cmd = makeCmd()
    const cmds: InputCmd[] = []
    const frame: Frame = { dt: 0, time: 0, alpha: 0 }

    // createRenderer runs first and fills in the renderer, both scenes and both cameras before any system reads
    // them. This cast is the one place that promise is taken on trust.
    const game = {
        canvas,
        hud: hudRoot,
        settings: loadSettings(),
        world: makeWorld(),
        localActor: 0,
        viewYaw: 0,
        viewPitch: 0,
        lastCmd: cmd,
        frame,
        paused: !auto,
        auto,
        quiet: params.get('quiet') === '1',
        timeScale: 1,
        rawMouse: false,
        kickPitch: 0,
        kickYaw: 0,
        kickRoll: 0,
        fxSpeed: 0,
        fxChroma: 0,
        saveSettings: () => void saveSettings(game.settings),
        applySettings,
        play,
        pause,
        restart: () => setWorld(makeWorld()),
        setWorld,
    } as Game

    const renderer = createRenderer(game)
    const input = createInput(game)
    const camera = createCamera(game)
    const levelView = createLevelView(game)
    const enemyView = createEnemyView(game)
    const viewmodel = createViewmodel(game)
    const fx = createFx(game)
    const audio = createAudio(game)
    const hud = createHud(game)

    const systems: System[] = [renderer, input, camera, levelView, enemyView, viewmodel, fx, audio, hud]
    // Input's frame runs before the ticks so that they sample this frame's stick; the rest run after them.
    const frameSystems: System[] = [renderer, camera, levelView, enemyView, viewmodel, fx, audio, hud]

    const hook: TestHook = {
        ready: Promise.resolve(),
        game,
        advance,
        renderNow,
        frames: 0,
        manual: manualStart,
        injectMouse: input.injectMouse,
        injectButton: input.injectButton,
    }

    // ---- world -------------------------------------------------------------------------------------------------

    /** Point the live view where the simulation put the actor: a spawn sets the look, the mouse owns it after. */
    function snapView(): void {
        const actor = game.world.actors[game.localActor]
        if (actor === undefined) return
        game.viewYaw = actor.yaw
        game.viewPitch = actor.pitch
    }

    /** Everything the loop itself keeps per world. Boot uses it too, where no system needs an onWorld yet. */
    function bindWorld(): void {
        const actors = game.world.actors
        cmds.length = 0
        // Only the local actor is driven from here; the others get a neutral command.
        for (let i = 0; i < actors.length; i++) cmds.push(i === game.localActor ? cmd : makeCmd())
        accumulatorS = 0
        clearHitStop()
        snapView()
    }

    function setWorld(world: World): void {
        game.world = world
        bindWorld()
        for (let i = 0; i < systems.length; i++) systems[i].onWorld?.()
    }

    function applySettings(): void {
        for (let i = 0; i < systems.length; i++) systems[i].settingsChanged?.()
    }

    // ---- play and pause ----------------------------------------------------------------------------------------

    function enterPlay(): void {
        if (!game.paused) return
        game.paused = false
        lastMs = -1 // the time spent in the menu is not a frame
        // This runs inside the click or the key that started play: the gesture a browser wants before it lets an
        // audio context make sound.
        audio.resume()
    }

    function play(): void {
        // Auto mode never waits for a lock: tools have no pointer. Everyone else starts when input grants one.
        if (game.auto) enterPlay()
        input.acquire()
    }

    function pause(): void {
        if (game.paused) return
        game.paused = true
        input.clear()
        input.release()
    }

    input.onGrant = enterPlay
    input.onLost = pause

    // ---- hit stop ----------------------------------------------------------------------------------------------

    let stopLeftS = 0
    let stopElapsedS = 0
    let stopScale = 1
    let stopRank = 0
    let stopExtended = false
    let stopFresh = false
    let easeLeftS = 0

    function clearHitStop(): void {
        stopLeftS = 0
        easeLeftS = 0
        stopFresh = false
        game.timeScale = 1
    }

    function startHitStop(rank: number, seconds: number, scale: number): void {
        if (stopLeftS > 0) {
            // Kills landing inside a stop (a Lance through four, a Kickshot through two) never restart it. A second
            // heavy kill stretches a heavy stop once; only a stop of a higher rank takes over.
            if (rank === STOP_HEAVY && stopRank === STOP_HEAVY && !stopExtended) {
                stopExtended = true
                stopLeftS = Math.max(stopLeftS, STOP_HEAVY_EXTENDED_S - stopElapsedS)
            }
            if (rank <= stopRank) return
        }
        stopLeftS = seconds
        stopElapsedS = 0
        stopScale = scale
        stopRank = rank
        stopExtended = false
        stopFresh = true
        easeLeftS = 0
    }

    /** Simulation seconds that pass in `dt` real seconds: the hold at the stop's scale, then a linear ease to 1. */
    function scaledTime(dt: number): number {
        let out = 0
        let left = dt
        if (stopLeftS > 0) {
            const t = left < stopLeftS ? left : stopLeftS
            out += t * stopScale
            stopLeftS -= t
            stopElapsedS += t
            left -= t
            if (stopLeftS <= 0) {
                stopLeftS = 0
                easeLeftS = STOP_EASE_S
            }
        }
        if (left > 0 && easeLeftS > 0) {
            const t = left < easeLeftS ? left : easeLeftS
            const from = 1 - easeLeftS / STOP_EASE_S
            const to = 1 - (easeLeftS - t) / STOP_EASE_S
            out += t * (stopScale + (1 - stopScale) * (from + to) * 0.5)
            easeLeftS -= t
            left -= t
        }
        if (stopLeftS > 0) game.timeScale = stopScale
        else if (easeLeftS > 0) game.timeScale = stopScale + (1 - stopScale) * (1 - easeLeftS / STOP_EASE_S)
        else game.timeScale = 1
        return out + left
    }

    function enemyMaxHealth(id: number): number {
        const enemies = game.world.enemies
        for (let i = 0; i < enemies.length; i++) if (enemies[i].id === id) return enemies[i].maxHealth
        return 0
    }

    /** The loop's own share of the events: where the view points after a spawn, and which kills stop the clock. */
    function ownEvent(e: SimEvent): void {
        switch (e.type) {
            case 'actorSpawn':
                if (e.actor === game.localActor) snapView()
                break
            case 'actorDie':
                if (e.actor === game.localActor) startHitStop(STOP_DEATH, STOP_DEATH_S, STOP_DEATH_SCALE)
                break
            case 'enemyDie':
                if (e.actor !== game.localActor || e.kind === ENEMY_TARGET) break
                if (e.weapon === WEAPON_LANCE || enemyMaxHealth(e.enemy) >= HEAVY_ENEMY_HEALTH) {
                    startHitStop(STOP_HEAVY, STOP_HEAVY_S, STOP_HEAVY_SCALE)
                } else if (e.weapon === WEAPON_KICKSHOT || e.weapon === WEAPON_THUMPER) {
                    startHitStop(STOP_LIGHT, STOP_LIGHT_S, STOP_LIGHT_SCALE)
                } else if (e.weapon !== WEAPON_STITCH) {
                    // Not a weapon this table knows (a later one, the level itself): the light stop is the safe read.
                    startHitStop(STOP_LIGHT, STOP_LIGHT_S, STOP_LIGHT_SCALE)
                }
                // The Stitch never stops the clock: an automatic that stutters on every kill feels broken.
                break
            default:
                break
        }
    }

    // ---- ticks and frames --------------------------------------------------------------------------------------

    let accumulatorS = 0

    /** One simulation step with whatever is in `cmd`, then its events and onTick to every system. */
    function tick(): void {
        const world = game.world
        stepWorld(world, cmds)
        const events = world.events
        for (let i = 0; i < events.length; i++) {
            const e = events[i]
            ownEvent(e)
            for (let s = 0; s < systems.length; s++) systems[s].onEvent?.(e)
        }
        for (let s = 0; s < systems.length; s++) systems[s].onTick?.()
    }

    function present(): void {
        for (let i = 0; i < frameSystems.length; i++) frameSystems[i].frame?.(frame)
        renderer.render()
        hook.frames++
    }

    function runFrame(dt: number): void {
        frame.dt = dt
        frame.time += dt
        input.frame(frame)
        if (!game.paused) {
            accumulatorS += scaledTime(dt)
            let ticks = 0
            while (accumulatorS >= DT - TICK_SLACK_S && ticks < MAX_TICKS_PER_FRAME) {
                accumulatorS -= DT
                input.sample(cmd)
                tick()
                ticks++
                // A stop that starts on this tick takes hold now: what is left of the frame runs at its scale
                // instead of slipping one more full-speed tick past the hit.
                if (stopFresh) {
                    stopFresh = false
                    if (accumulatorS > 0) accumulatorS = scaledTime(accumulatorS)
                }
            }
            // Out of budget: drop the backlog instead of chasing it.
            if (accumulatorS >= DT) accumulatorS -= Math.floor(accumulatorS / DT) * DT
        }
        const alpha = accumulatorS / DT
        frame.alpha = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha
        present()
    }

    const snapSamples = new Float64Array(SNAP_SAMPLES)
    let snapCount = 0
    let snapMisses = 0
    let snapErrorMs = 0 // real time minus paid-out time
    let snapTotalMs = 0 // real time and whole periods over every clean frame: their ratio is the refresh period,
    let snapPeriods = 0 // and it sharpens for as long as the game runs
    let refreshMs = 0

    function snapDelta(ms: number): number {
        if (refreshMs === 0) {
            // Still measuring. A hitch or the first frame after a pause is not the display's period.
            if (ms > 2 && ms < 50) snapSamples[snapCount++] = ms
            if (snapCount === SNAP_SAMPLES) {
                // The median only counts periods (a slow frame is two); the estimate is time over periods, which
                // stays true when stamps are rounded: the median of 16, 17, 17 ms is 2% off, their mean is not.
                snapSamples.sort()
                const median = snapSamples[SNAP_SAMPLES >> 1]
                snapTotalMs = 0
                snapPeriods = 0
                for (let i = 0; i < SNAP_SAMPLES; i++) {
                    const periods = Math.round(snapSamples[i] / median)
                    if (periods < 1) continue
                    snapTotalMs += snapSamples[i]
                    snapPeriods += periods
                }
                refreshMs = snapTotalMs / snapPeriods
                snapCount = 0
                snapMisses = 0
                snapErrorMs = 0
            }
            return ms
        }
        const multiple = Math.round(ms / refreshMs)
        if (multiple >= 1 && multiple <= SNAP_MAX_MULTIPLE) {
            const own = ms - multiple * refreshMs
            const error = snapErrorMs + own
            if (Math.abs(own) < SNAP_HITCH_MS && Math.abs(error) < SNAP_LOST_MS) {
                const payback = error * SNAP_GAIN
                const out = multiple * refreshMs + payback
                snapErrorMs = error - payback
                snapTotalMs += ms
                snapPeriods += multiple
                refreshMs = snapTotalMs / snapPeriods
                if (snapMisses > 0) snapMisses--
                return out
            }
        }
        // A hitch: hand over the real time, with whatever the snaps still owed.
        const real = ms + snapErrorMs
        snapErrorMs = 0
        if (++snapMisses > SNAP_GIVE_UP_FRAMES) refreshMs = 0
        return real > 0 ? real : 0
    }

    let lastMs = -1
    let nextFrameMs = 0

    function onAnimationFrame(nowMs: number): void {
        // Asked for first, so a system that throws costs one frame and not the loop.
        requestAnimationFrame(onAnimationFrame)
        if (hook.manual) {
            lastMs = -1
            return
        }
        const cap = game.settings.fpsCap
        if (cap > 0) {
            // requestAnimationFrame only offers the display's own beats; skipping against a running deadline makes
            // the average hit the cap instead of rounding down to a divisor of the refresh rate.
            if (nowMs + CAP_SLACK_MS < nextFrameMs) return
            const next = nextFrameMs + 1000 / cap
            nextFrameMs = next > nowMs ? next : nowMs
        }
        let dtMs = lastMs < 0 ? 0 : nowMs - lastMs
        lastMs = nowMs
        if (dtMs < 0) dtMs = 0
        const dt = dtMs > 0 ? snapDelta(dtMs) / 1000 : 0
        runFrame(dt > MAX_FRAME_S ? MAX_FRAME_S : dt)
    }

    // ---- test hook ---------------------------------------------------------------------------------------------

    function advance(ticks: number, over?: Partial<InputCmd>): void {
        hook.manual = true
        for (let i = 0; i < ticks; i++) {
            if (over === undefined) {
                input.sample(cmd)
            } else {
                // The view follows a scripted look, and the command carries the script's angles untouched, so a
                // scripted run here and the same script run headless step the simulation identically.
                if (over.yaw !== undefined) game.viewYaw = over.yaw
                if (over.pitch !== undefined) game.viewPitch = over.pitch
                cmd.moveX = over.moveX ?? 0
                cmd.moveZ = over.moveZ ?? 0
                cmd.yaw = over.yaw ?? Math.fround(game.viewYaw)
                cmd.pitch = over.pitch ?? Math.fround(game.viewPitch)
                cmd.buttons = over.buttons ?? 0
                cmd.select = over.select ?? -1
            }
            tick()
        }
        // A capture counts ticks, not real time: no hit stop, and the frame shows the newest tick exactly.
        clearHitStop()
        accumulatorS = 0
        frame.dt = ticks * DT
        frame.time += frame.dt
        frame.alpha = 1
        present()
    }

    function renderNow(): void {
        frame.dt = 0
        present()
    }

    // ---- page events -------------------------------------------------------------------------------------------

    function resize(): void {
        const width = window.innerWidth
        const height = window.innerHeight
        if (width === 0 || height === 0) return
        for (let i = 0; i < systems.length; i++) systems[i].resize?.(width, height)
    }

    function onVisibilityChange(): void {
        lastMs = -1
        // Tools run in auto mode and may never be the front tab: only a person's game pauses.
        if (document.hidden && !game.auto) pause()
    }

    function onBeforeUnload(e: BeforeUnloadEvent): void {
        // W is held for most of a run and the crouch habit lives on Control: Ctrl+W must ask before it closes a run.
        if (!game.paused && input.isLocked()) e.preventDefault()
    }

    window.addEventListener('resize', resize)
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('visibilitychange', onVisibilityChange)

    bindWorld()
    resize()
    // The first frame is drawn here, inside boot, so shader compilation is paid before anyone is playing.
    runFrame(0)
    requestAnimationFrame(onAnimationFrame)
    return hook
}

try {
    Object.assign(window, { __fps: boot() })
} catch (err) {
    // Tools await __fps.ready: give them the reason instead of a timeout. The page's own overlay shows the throw.
    const ready = Promise.reject(err)
    ready.catch(() => {})
    Object.assign(window, { __fps: { ready } })
    throw err
}
