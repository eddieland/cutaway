import './style.css'
import type { Course } from '../core/course.ts'
import { clamp, stepsFromRadians, vec } from '../core/math.ts'
import { BACK, FORWARD, JET, JUMP, LEFT, RESPAWN, RIGHT, SKI } from '../core/move.ts'
import type { Input } from '../core/move.ts'
import { makeBot, makeCourse, playBot } from '../core/play.ts'
import type { CourseId } from '../core/play.ts'
import { createRun, createRunner, record, replay } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { clonePreset, PRESETS, steppingOf } from '../core/settings.ts'
import type { PresetId, Settings } from '../core/settings.ts'
import { createHud } from './hud.ts'
import { createMenu } from './menu.ts'
import type { Choices } from './menu.ts'
import { createView } from './scene.ts'
import { createSound } from './sound.ts'
import { loadBest, saveBest } from './store.ts'

const params = new URLSearchParams(location.search)
const isPreset = (id: string | null): id is PresetId => id !== null && Object.hasOwn(PRESETS, id)
const COURSE_IDS: CourseId[] = ['first-light', 'long-water', 'open-hills']

const presetAsked = params.get('preset')
const choices: Choices = {
    course: COURSE_IDS.find((id) => id === params.get('course')) ?? 'first-light',
    settings: clonePreset(isPreset(presetAsked) ? presetAsked : 'easy'),
    sensitivity: 2.2,
    fovDeg: 95,
    showGhost: true,
}

const element = (id: string): HTMLElement => {
    const found = document.querySelector<HTMLElement>(`#${id}`)
    if (found === null) {
        throw new Error(`index.html has no #${id}`)
    }
    return found
}
const canvas = document.querySelector('canvas')
if (canvas === null) {
    throw new Error('index.html has no canvas')
}

const view = await createView(canvas, params.has('gl'))
const hud = createHud(element('hud'))
const sound = createSound()

interface Rival {
    label: string
    inputs: number[]
    splitsMs: number[]
}

/** Everything that belongs to the course being played. Made again when the course or a setting changes. */
interface Session {
    course: Course
    settings: Settings
    run: Run
    step: (run: Run, input: Input) => void
    inputs: number[]
    /** The run to race: found once, then replayed from its inputs at every restart. */
    rival: Rival | null
    ghost: { run: Run; next: () => boolean } | null
    bot: ((run: Run) => Input) | null
    wallMs: number
}

const findRival = (settings: Settings): Rival => {
    const best = loadBest(choices.course, settings)
    if (best !== null) {
        return { label: 'your best', inputs: best.inputs, splitsMs: best.splitsMs }
    }
    // Nobody has finished yet: the bot shows the way. Take its first clean run.
    let rival: Rival = { label: 'the bot', inputs: [], splitsMs: [] }
    for (let seed = 1; seed <= 12; seed += 1) {
        const inputs: number[] = []
        const run = playBot(choices.course, settings, 'expert', seed, { limitS: 120, inputs })
        rival = { label: 'the bot', inputs, splitsMs: run.splitsMs }
        if (run.phase === 'finished' && run.falls === 0) {
            break
        }
    }
    return rival
}

const makeGhost = ({ course, settings, rival }: Pick<Session, 'course' | 'settings' | 'rival'>): Session['ghost'] => {
    if (rival === null) {
        return null
    }
    const run = createRun(course, settings)
    return { run, next: replay(rival.inputs, createRunner(course, settings), run) }
}

const makeSession = (bot: Session['bot']): Session => {
    const settings = structuredClone(choices.settings)
    const course = makeCourse(choices.course, settings)
    view.showCourse(course)
    hud.setCourse(course)
    const rival = choices.showGhost ? findRival(settings) : null
    return {
        course,
        settings,
        run: createRun(course, settings),
        step: createRunner(course, settings),
        inputs: [],
        rival,
        ghost: makeGhost({ course, settings, rival }),
        bot,
        wallMs: steppingOf(settings).wallMs,
    }
}

const botAsked = params.get('bot')
const skillAsked = botAsked === 'beginner' || botAsked === 'regular' ? botAsked : 'expert'
let session = makeSession(
    botAsked === null ? null : makeBot(choices.settings, skillAsked, Number(params.get('seed') ?? 1)),
)

let yaw = 0
let pitch = -0.12
let keys = 0
let playing = false
let owedMs = 0
let roll = 0
let widen = 0
const before = vec(0, 0, 0)
const ghostBefore = vec(0, 0, 0)
const eye = vec(0, 0, 0)
const ghostAt = vec(0, 0, 0)

const restart = (): void => {
    const { bot } = session
    session.run = createRun(session.course, session.settings)
    session.inputs = []
    session.ghost = makeGhost(session)
    session.bot = bot === null ? null : makeBot(session.settings, skillAsked, 1)
    view.clearGhost()
    hud.clear()
    owedMs = 0
}

/** One step of the simulation, and what follows from it. */
const tick = (yawNow: number): void => {
    const { run, ghost, rival } = session
    if (run.placed !== null) {
        yaw = (run.placed / 65_536) * 2 * Math.PI
    }
    const input = session.bot?.(run) ?? { yaw: stepsFromRadians(run.placed === null ? yawNow : yaw), keys }
    Object.assign(before, run.mover.position)
    if (
        run.phase === 'ready' &&
        run.mover.onGround &&
        input.keys === 0 &&
        Math.hypot(run.mover.velocity.x, run.mover.velocity.z) < 1
    ) {
        // Standing on the platform is not part of the run, so it is not recorded and the ghost waits.
        run.mover.jumpHeld = false
        return
    }
    keys &= ~RESPAWN
    if (session.bot !== null) {
        yaw = (input.yaw / 65_536) * 2 * Math.PI
    }
    record(session.inputs, input)
    session.step(run, input)
    if (run.placed !== null) {
        Object.assign(before, run.mover.position)
        yaw = (run.placed / 65_536) * 2 * Math.PI
    }
    if (ghost !== null) {
        Object.assign(ghostBefore, ghost.run.mover.position)
        ghost.next()
    }
    if (run.news === 'checkpoint' || run.news === 'finish') {
        const split = run.splitsMs.at(-1) ?? 0
        const theirs = rival?.splitsMs[run.splitsMs.length - 1]
        hud.split(split, theirs === undefined ? null : split - theirs, rival?.label ?? '')
        sound.chime(run.news === 'finish' ? 880 : 587)
    }
    if (run.news === 'fall') {
        sound.chime(147)
        if (run.phase === 'ready') {
            restart()
        }
        hud.fell()
    }
    if (run.news === 'finish') {
        const previous = loadBest(choices.course, session.settings)
        const isBest = session.bot === null && (previous === null || run.timeMs < previous.timeMs)
        if (isBest) {
            const { settings, inputs } = session
            const { timeMs, splitsMs } = run
            saveBest({ course: choices.course, settings, timeMs, splitsMs, inputs: [...inputs] })
            // It is the one to beat from the next restart, storage or no storage.
            session.rival = { label: 'your best', inputs: [...inputs], splitsMs }
        }
        hud.finish(run, isBest)
    }
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

const frame = (elapsedMs: number): void => {
    if (playing) {
        owedMs += Math.min(elapsedMs, 120)
        while (owedMs >= session.wallMs) {
            tick(yaw)
            owedMs -= session.wallMs
        }
    }
    const { run, ghost, rival } = session
    const { mover } = run
    const part = clamp(owedMs / session.wallMs, 0, 1)
    eye.x = mix(before.x, mover.position.x, part)
    eye.y = mix(before.y, mover.position.y, part) + session.settings.engine.eyeHeight
    eye.z = mix(before.z, mover.position.z, part)
    const v = mover.velocity
    const speed = Math.hypot(v.x, v.z)
    // Speed is felt in three places: the picture widens, leans into the ramp, and the wind draws lines.
    const ease = 1 - Math.exp(-elapsedMs / 140)
    widen = mix(widen, clamp((speed - 300) / 2000, 0, 1) * 24, ease)
    const onto = mover.onRamp ? mover.rampNormal.x * Math.cos(yaw) - mover.rampNormal.z * Math.sin(yaw) : 0
    roll = mix(roll, -onto * 0.075, ease * 0.7)
    if (ghost !== null) {
        ghostAt.x = mix(ghostBefore.x, ghost.run.mover.position.x, part)
        ghostAt.y = mix(ghostBefore.y, ghost.run.mover.position.y, part)
        ghostAt.z = mix(ghostBefore.z, ghost.run.mover.position.z, part)
    }
    const apart = Math.hypot(ghostAt.x - eye.x, ghostAt.y - eye.y, ghostAt.z - eye.z)
    view.draw({
        eye,
        yaw,
        pitch,
        roll,
        fovDeg: choices.fovDeg + widen,
        velocity: v,
        // Too close, it would be all you see.
        ghost: ghost !== null && apart > 150 ? ghostAt : null,
    })
    hud.update(run, keys, session.bot !== null, rival?.label ?? '')
    sound.update(playing ? Math.hypot(v.x, v.y, v.z) : 0, playing && mover.onRamp)
}

const KEYS: Record<string, number> = {
    KeyW: FORWARD,
    ArrowUp: FORWARD,
    KeyS: BACK,
    ArrowDown: BACK,
    KeyA: LEFT,
    ArrowLeft: LEFT,
    KeyD: RIGHT,
    ArrowRight: RIGHT,
}
const keyBit = (code: string): number => {
    const skiing = session.settings.ski !== null
    if (code === 'Space') {
        return skiing ? SKI : JUMP
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
        return skiing ? JET : 0
    }
    return KEYS[code] ?? 0
}

const setPlaying = (on: boolean): void => {
    playing = on
    keys = 0
    menu.show(!on)
    element('hud').hidden = !on
}

/** Raw counts where the browser has them; some refuse the option, so ask again without it. */
const lockPointer = async (): Promise<void> => {
    try {
        await canvas.requestPointerLock({ unadjustedMovement: true })
    } catch {
        await canvas.requestPointerLock()
    }
}

const play = (bot: boolean): void => {
    session = makeSession(bot ? makeBot(choices.settings, skillAsked, 1) : null)
    restart()
    sound.start()
    setPlaying(true)
    lockPointer().catch(() => {
        // No lock (an embedded page): the mouse still steers, up to the edge of the window.
    })
}

const menu = createMenu(element('menu'), choices, play)

document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === null && playing) {
        setPlaying(false)
    }
})
document.addEventListener('mousemove', (event) => {
    if (!playing || session.bot !== null) {
        return
    }
    // 0.022 degrees a count is what a sensitivity of 1 has meant in these games since Quake.
    const perCount = (0.022 * choices.sensitivity * Math.PI) / 180
    yaw -= event.movementX * perCount
    pitch = clamp(pitch - event.movementY * perCount, -1.5, 1.5)
})
document.addEventListener('keydown', (event) => {
    if (!playing || event.repeat) {
        return
    }
    const bit = keyBit(event.code)
    if (bit !== 0) {
        event.preventDefault()
        keys |= bit
    }
    if (event.code === 'KeyR') {
        restart()
    }
    if (event.code === 'KeyT') {
        keys |= RESPAWN
    }
    if (event.code === 'KeyM') {
        sound.toggle()
    }
    if (event.code === 'Escape') {
        setPlaying(false)
    }
})
document.addEventListener('keyup', (event) => {
    keys &= ~keyBit(event.code)
})
document.addEventListener('mousedown', (event) => {
    if (playing && event.button === 2) {
        keys |= session.settings.ski === null ? 0 : JET
    }
})
document.addEventListener('mouseup', (event) => {
    if (event.button === 2) {
        keys &= ~JET
    }
})
document.addEventListener('contextmenu', (event) => event.preventDefault())
globalThis.addEventListener('blur', () => {
    keys = 0
})
globalThis.addEventListener('resize', () => view.resize())

// For pictures: ?bot=expert&at=12 plays the bot to 12 seconds and holds still.
const at = params.get('at')
if (at === null) {
    menu.show(true)
    element('hud').hidden = true
    let last = performance.now()
    const loop = (now: number): void => {
        frame(now - last)
        last = now
        document.documentElement.dataset['ready'] = '1'
        requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
} else {
    playing = true
    const target = (Number(at) * 1000) / session.wallMs
    for (let i = 0; i < target; i += 1) {
        tick(yaw)
        if (i % 2 === 0) {
            const { onRamp, velocity } = session.run.mover
            widen = mix(widen, clamp((Math.hypot(velocity.x, velocity.z) - 300) / 2000, 0, 1) * 24, 0.1)
            roll = mix(roll, onRamp ? roll : 0, 0.1)
        }
    }
    pitch = Number(params.get('pitch') ?? -0.16)
    playing = false
    for (let i = 0; i < 30; i += 1) {
        frame(16)
    }
    menu.show(false)
    document.documentElement.dataset['ready'] = '1'
}
