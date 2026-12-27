import './style.css'
import './sparks.css'
import type { Course } from '../core/course.ts'
import { createForecast, needed } from '../core/flight.ts'
import type { Landing } from '../core/flight.ts'
import { createRescue } from '../core/lost.ts'
import type { Rescue } from '../core/lost.ts'
import { angleBetween, clamp, stepsFromRadians, vec } from '../core/math.ts'
import { BACK, FORWARD, JET, JUMP, LEFT, RESPAWN, RIGHT, SKI } from '../core/move.ts'
import type { Input } from '../core/move.ts'
import { makeBot, makeCourse, playBot } from '../core/play.ts'
import { copyRun, createRun, createRunner, record, replay } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { clonePreset, steppingOf } from '../core/settings.ts'
import type { Settings } from '../core/settings.ts'
import type { Haul } from '../core/sparks.ts'
import { createWitness } from '../core/why.ts'
import type { Witness } from '../core/why.ts'
import { createControllerReader, findController, LOOK_DEG_PER_S } from '../input/gamepad.ts'
import type { ControllerAction } from '../input/gamepad.ts'
import type { ButtonId } from '../input/pad.ts'
import { createHands, DRAG_DEG_PER_PX, DRAG_PITCH_SHARE, helpTurn } from '../input/steer.ts'
import type { PersonId } from '../ladder/people.ts'
import { againstBest, againstRival, NOT_KEPT, partName, partsOf, teacherOf } from './arrival.ts'
import type { Line, Other, Stretch } from './arrival.ts'
import { createBody, createFeet } from './body.ts'
import { isPreset, loadChoices, modeOf, saveChoices, saveMet, settingsOf } from './choices.ts'
import type { Against, Choices } from './choices.ts'
import { make, makeIconButton } from './dom.ts'
import { createFinishScreen } from './finish.ts'
import type { Arrival } from './finish.ts'
import { focused, layerNow, moveFocus, slide } from './focus.ts'
import { createHome } from './home.ts'
import { clockText, createHud, THE_BOT } from './hud.ts'
import { createLandingMark } from './landing.ts'
import { createLesson } from './lesson.ts'
import { MODES, PLACES } from './lists.ts'
import { restOf } from './moment.ts'
import { makeNoticeDoor } from './notice.ts'
import { beatAt, COUNT_IN_MS, createPauseScreen } from './pause.ts'
import { createPlaySheet } from './play-sheet.ts'
import { createRivals } from './rivals.ts'
import type { RivalRun, Row } from './rivals.ts'
import { createView } from './scene.ts'
import { createSettingsSheet } from './settings-sheet.ts'
import { createShownHands } from './shown-hands.ts'
import { createSound } from './sound.ts'
import { createSparks, sparkUse } from './sparks.ts'
import { loadSparkBest } from './spark-store.ts'
import { boardKey, loadBest, loadTouch, saveBest, saveTouch } from './store.ts'
import { besideOf, BOT, fastestOf, labelOf, sameOrFastest, surfersOf, timeOf } from './surfers.ts'
import type { Surfer } from './surfers.ts'
import { createTouchLayer } from './touch.ts'
import { createWatchBar } from './watch-bar.ts'
import { noteText } from './words.ts'
import type { Hand } from './words.ts'

const params = new URLSearchParams(location.search)

/** What Play starts: as it was left the last time, unless the address says otherwise. */
const choices = loadChoices(loadTouch())
const courseAsked = PLACES.find(({ id }) => id === params.get('course'))
if (courseAsked !== undefined) {
    choices.course = courseAsked.id
}
const presetAsked = params.get('preset')
if (isPreset(presetAsked)) {
    choices[presetAsked === 'ski' ? 'ski' : 'surf'] = clonePreset(presetAsked)
}
choices.mode = params.has('sparks') ? sparkUse(params.get('sparks')) : choices.mode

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
const sparks = createSparks(view.scene, element('hud'), sound)
const landingMark = createLandingMark(view.scene)

interface Rival extends RivalRun {
    who: Against
    /** It starts its clock with the player's, however long it takes before the line. */
    waits: boolean
}
type Bot = (run: Run) => Input
/** What the first screen has chosen, while another course is only watched or taken over in. */
type Chosen = Pick<Choices, 'course' | 'mode'>

/** Everything that belongs to the course being played. Made again when the course or a setting changes. */
interface Session {
    course: Course
    settings: Settings
    run: Run
    step: (run: Run, input: Input) => void
    /** Where the player is going. Null where nothing helps: the strafe assist is the one slider for all help. */
    forecast: ((run: Run, input: Input) => Landing | null) | null
    /** Sees why a run falls. */
    witness: Witness
    /** Sees that a run is lost, long before the fall is called, and puts the player back. */
    rescue: Rescue
    inputs: number[]
    /**
     * Where the player took over from whoever they watched. Every restart comes back to it, and nothing that is kept
     * comes out of such a run: no best time, no practice for the others.
     */
    from: { run: Run; yaw: number; haul: Haul; chosen: Chosen } | null
    /** The run to race: found once, then replayed from its inputs at every restart. */
    rival: Rival | null
    ghost: { run: Run; next: () => boolean } | null
    /** Who plays in the player's place, and how to make them again for the next run. */
    bot: Bot | null
    makeBot: (() => Bot) | null
    wallMs: number
}

/** The run of whoever was chosen from the board, on the board they were chosen on. Fetched when Play needs it. */
let chased: { id: PersonId; board: string; timeMs: number | null; run: RivalRun } | null = null
const boardNow = (): string => boardKey(choices.course, settingsOf(choices))
const rowOf = (who: Against): Row | undefined =>
    rivals.rows(choices.course, settingsOf(choices)).find(({ id }) => id === who)
/**
 * Whose ghost it will be, and the only place that says so. Somebody without a run here cannot come: then it is the
 * player's own best, and until there is one the bot.
 */
const againstNow = (): Against => {
    const { against } = choices
    if (against === 'nobody' || against === 'bot' || (rowOf(against)?.timeMs ?? null) !== null) {
        return against
    }
    return loadBest(choices.course, settingsOf(choices)) === null ? 'bot' : 'best'
}

/** The bot's first clean run here. It is the one to race, to be compared with and to watch: some of its others fall. */
const botRun = (settings: Settings): { inputs: number[]; splitsMs: number[] } => {
    let found: { inputs: number[]; splitsMs: number[] } = { inputs: [], splitsMs: [] }
    for (let seed = 1; seed <= 12; seed += 1) {
        const inputs: number[] = []
        const run = playBot(choices.course, settings, 'expert', seed, { limitS: 120, inputs })
        found = { inputs, splitsMs: run.splitsMs }
        if (run.phase === 'finished' && run.falls === 0) {
            break
        }
    }
    return found
}

const findRival = (settings: Settings): Rival | null => {
    if (sparks.use() !== null) {
        // Only your own best with these lights. The bot's ghost would be one more light among them.
        const own = sparks.best(settings)
        return own === null ? null : { who: 'best', label: 'your best', waits: false, ...own }
    }
    const against = againstNow()
    if (against === 'nobody') {
        return null
    }
    if (chased !== null && chased.id === against && chased.board === boardNow()) {
        return { ...chased.run, who: chased.id, waits: true }
    }
    const best = against === 'bot' ? null : loadBest(choices.course, settings)
    if (best !== null) {
        return { who: 'best', label: 'your best', inputs: best.inputs, splitsMs: best.splitsMs, waits: false }
    }
    // Nobody has finished yet: the bot shows the way.
    return { who: 'bot', label: THE_BOT, waits: false, ...botRun(settings) }
}

const makeGhost = ({
    course,
    settings,
    rival,
    from,
}: Pick<Session, 'course' | 'settings' | 'rival' | 'from'>): Session['ghost'] => {
    if (rival === null) {
        return null
    }
    const run = from === null ? createRun(course, settings) : copyRun(from.run)
    const next = replay(rival.inputs, createRunner(course, settings), run)
    while (rival.waits && run.phase === 'ready' && next()) {
        // Up to the line, where it waits.
    }
    return { run, next }
}

/** With `raced` false nobody races it: a scene to look at, or a run to watch, has no use for a ghost. */
const makeSession = (makeBotNow: Session['makeBot'], raced: boolean): Session => {
    const settings = structuredClone(settingsOf(choices))
    const course = makeCourse(choices.course, settings)
    view.showCourse(course)
    hud.setCourse(course)
    const run = createRun(course, settings)
    sparks.begin(modeOf(choices), course, run)
    const rival = raced ? findRival(settings) : null
    return {
        course,
        settings,
        run,
        step: createRunner(course, settings),
        forecast: settings.difficulty.strafeAssist > 0 ? createForecast(course, settings) : null,
        witness: createWitness(course, settings),
        rescue: createRescue(course, settings),
        inputs: [],
        from: null,
        rival,
        ghost: makeGhost({ course, settings, rival, from: null }),
        bot: makeBotNow?.() ?? null,
        makeBot: makeBotNow,
        wallMs: steppingOf(settings).wallMs,
    }
}

const botAsked = params.get('bot')
const seedAsked = Number(params.get('seed') ?? 1)
const skillAsked = botAsked === 'beginner' || botAsked === 'regular' ? botAsked : 'expert'
/** The bot that shows how it is done, sparks included. */
const makeGuide = (): Bot => sparks.steer(makeBot(settingsOf(choices), skillAsked, seedAsked))

/** Plays a run from the board, step by step. */
const playerOf = ({ inputs }: Pick<RivalRun, 'inputs'>): Bot => {
    const steps: Input[] = []
    for (let i = 0; i + 2 < inputs.length; i += 3) {
        const input = { yaw: inputs[i + 1] ?? 0, keys: inputs[i + 2] ?? 0 }
        for (let n = inputs[i] ?? 0; n > 0; n -= 1) {
            steps.push(input)
        }
    }
    return ({ tick }) => steps[tick] ?? { yaw: steps.at(-1)?.yaw ?? 0, keys: 0 }
}
let session = makeSession(makeGuide, false)
/** Who is watched, and what the first screen gets back afterwards. Null while nobody is. */
let viewing: { who: Against; chosen: Chosen; stretch: Stretch | null } | null = null
/** A course that is only watched is not chosen. */
const chosenNow = (): Chosen => viewing?.chosen ?? session.from?.chosen ?? { course: choices.course, mode: choices.mode }
const keep = (): void => saveChoices({ ...choices, ...chosenNow() })
/** What there is to see in the hands of whoever is watched. */
const lesson = createLesson()
/** Alien's keys change up to ninety times a second. Drawn, they would teach the wrong thing. */
const canShow = (): boolean => viewing !== null && viewing.who !== 'alien'
/**
 * Whose run from the board it is. The camera then looks where they go and not where they look: Alien's view jumps
 * at every step, and nobody could watch that.
 */
let watched: string | null = null
let watchedAbout = ''
/** Whose run is really playing. The bar can already name the next one, who is still on the way. */
let watchedWho: Against = 'bot'

const LEVEL = -0.12
const DEGREE = Math.PI / 180
let yaw = 0
let pitch = LEVEL
/** Held on the keyboard and the mouse. */
let keys = 0
/** What the last step was given, whichever hand it came from. */
let sent = 0
let sentYaw = 0
let playing = false
/** What is left of the count before a run goes on. Nobody can hold the right key the moment a screen goes away. */
let countInMs = 0
/** How long the run has been over. One that is watched starts again by itself. */
let overMs = 0
/** The world comes to rest behind the finish, in the air, and does not fall on under the words. */
const GLIDE_MS = 1300
const OVER_SHOWN_MS = 4000
/** Whether this run has gone on for long enough to count as practice for everybody. */
let counted = false
const COUNTS_AFTER_MS = 5000
let owedMs = 0
let widen = 0
const feet = createFeet()
const before = vec(0, 0, 0)
const velocityBefore = vec(0, 0, 0)
const ghostBefore = vec(0, 0, 0)
const eye = vec(0, 0, 0)
const still = matchMedia('(prefers-reduced-motion: reduce)')
const body = createBody(() => still.matches)
const ghostAt = vec(0, 0, 0)

const restart = (): void => {
    const { from } = session
    session.run = from === null ? createRun(session.course, session.settings) : copyRun(from.run)
    session.inputs = []
    session.ghost = makeGhost(session)
    session.bot = session.makeBot?.() ?? null
    counted = false
    countInMs = from === null ? 0 : COUNT_IN_MS
    overMs = 0
    // There is little to say about the bot. The others get a moment for the words about them.
    lesson.begin(viewing?.who === 'bot' ? 900 : 3000, (viewing?.stretch?.section ?? 0) > 0)
    finish.show(null)
    sparks.restart(session.run, from?.haul)
    view.clearGhost()
    landingMark.clear()
    session.witness.begin()
    session.rescue.begin()
    feet.begin(session.run.mover.onRamp)
    body.begin()
    sound.begin()
    hud.clear()
    hands.reset()
    owedMs = 0
    if (hand() !== 'keys') {
        pitch = LEVEL
    }
    const { run, bot, step } = session
    while (bot !== null && run.tick < (viewing?.stretch?.from ?? 0)) {
        // On to the ramp that was asked for.
        const input = bot(run)
        step(run, input)
        yaw = (input.yaw / 65_536) * 2 * Math.PI
    }
    if (run.tick > 0 && watched !== null) {
        yaw = Math.atan2(-run.mover.velocity.x, -run.mover.velocity.z)
    }
    // Where it stands until the first step.
    Object.assign(before, run.mover.position)
    Object.assign(ghostBefore, before)
    if (from !== null) {
        ;({ yaw } = from)
        hands.carryOn()
    }
}

// What the player steers with. The keyboard and the mouse always work; touch and a controller add to them.
// Not asked whether it hovers too: some phones say they do.
let byTouch = matchMedia('(pointer: coarse)').matches
let controllerUsed = false
const readController = createControllerReader()
const hands = createHands()
const controller = (): ReturnType<typeof findController> => {
    try {
        return findController(navigator.getGamepads?.() ?? [])
    } catch {
        // A page that embeds this one can forbid it.
        return null
    }
}
const hand = (): Hand => {
    if ((byTouch || controllerUsed) && controller() !== null) {
        return 'gamepad'
    }
    return byTouch ? (choices.touch.oneThumb ? 'thumb' : 'touch') : 'keys'
}
let controllerKeys = 0

/** The keys for one step, from everything the player can hold. */
const keysHeld = (run: Run): number => {
    const now = hand()
    if (now === 'keys') {
        return keys
    }
    const held = { keys: touch.pad.keys() | controllerKeys, touching: touch.pad.touching() }
    return keys | hands.keysFor(run, held, now === 'thumb', yaw)
}

/** Into the front of a ramp, as it sounds: this much of the speed is gone in one step. */
const HIT_SHARE = 0.6
/** What a step does to the body and the ears. */
const feel = (run: Run): void => {
    const touchdown = feet.after(run, velocityBefore, session.wallMs)
    if (!playing) {
        return
    }
    if (touchdown !== null) {
        body.land(touchdown)
        // Lights to collect have notes of their own.
        sound.land(sparks.use() === null ? touchdown : { ...touchdown, isTransfer: false, clean: 0 })
        return
    }
    const { velocity } = run.mover
    const was = Math.hypot(velocityBefore.x, velocityBefore.z)
    if (run.news !== 'fall' && was > 300 && Math.hypot(velocity.x, velocity.z) < was * HIT_SHARE) {
        body.land({ impact: was / 2, isTransfer: false, clean: 0 })
        sound.hit()
    }
}

const WATCH_EASE_MS = 90
/** One step of the simulation, and what follows from it. */
const tick = (yawNow: number): void => {
    const { run, ghost, rival } = session
    if (run.placed !== null) {
        yaw = (run.placed / 65_536) * 2 * Math.PI
    }
    const input = session.bot?.(run) ?? {
        yaw: stepsFromRadians(run.placed === null ? yawNow : yaw),
        keys: keysHeld(run),
    }
    sent = input.keys
    sentYaw = input.yaw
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
        const { x, z } = run.mover.velocity
        const looks = watched === null || Math.hypot(x, z) < 60
        const goal = looks ? (input.yaw / 65_536) * 2 * Math.PI : Math.atan2(-x, -z)
        yaw += angleBetween(yaw, goal) * (watched === null ? 1 : Math.min(1, session.wallMs / WATCH_EASE_MS))
    }
    if (session.bot === null && session.rescue.presses(run, input)) {
        // An input like any other, so it is in the recording, and a best run plays back as it was.
        input.keys |= RESPAWN
    }
    record(session.inputs, input)
    Object.assign(velocityBefore, run.mover.velocity)
    session.step(run, input)
    feel(run)
    const fall = session.witness.after(run, input, session.rescue.isLost())
    if (session.bot === null) {
        session.rescue.after(run)
    }
    if (canShow() && choices.showsHow) {
        lesson.after(run, input)
    }
    sparks.after(run)
    if (run.placed !== null) {
        Object.assign(before, run.mover.position)
        yaw = (run.placed / 65_536) * 2 * Math.PI
    }
    if (ghost !== null) {
        Object.assign(ghostBefore, ghost.run.mover.position)
        if (rival?.waits !== true || (run.phase !== 'ready' && run.news !== 'start')) {
            ghost.next()
        }
    }
    /** The player's own run, from the platform. */
    const own = session.bot === null && session.from === null
    if (!counted && own && run.timeMs > COUNTS_AFTER_MS) {
        counted = true
        rivals.playerRan(choices.course)
    }
    if (run.news === 'checkpoint' || run.news === 'finish') {
        const split = run.splitsMs.at(-1) ?? 0
        const theirs = rival?.splitsMs[run.splitsMs.length - 1]
        hud.split(split, theirs === undefined ? null : split - theirs, rival?.label ?? '')
        // On ramps the landing says it.
        if (run.news === 'checkpoint' && session.settings.ski !== null) {
            sound.chime(587)
        }
    }
    if (run.news === 'fall') {
        sound.begin()
        sound.chime(147)
        if (run.phase === 'ready') {
            restart()
        }
        hud.fell(fall, hand(), run.section)
    }
    if (run.news === 'finish') {
        arrive(run)
    }
}

/** What the finish says of the last run that got there. */
let arrived: Arrival | null = null
/** Over the line: what counts is kept, and the screen says how it went. */
const arrive = (run: Run): void => {
    const { rival, course, settings, from } = session
    const { timeMs, splitsMs } = run
    // A chord that opens, and with a best it goes on up.
    sound.chime(440)
    sound.chime(660)
    if (viewing !== null || session.bot !== null) {
        hud.finish(run)
        return
    }
    const timed = sparks.use() === null
    const previous = timed ? loadBest(choices.course, settings) : null
    const isBest = timed
        ? from === null && (previous === null || timeMs < previous.timeMs)
        : sparks.finish(run, session.inputs, from === null)
    if (isBest) {
        sound.chime(880)
        const inputs = [...session.inputs]
        if (timed) {
            saveBest({ course: choices.course, settings, timeMs, splitsMs, inputs })
        }
        // It is the one to beat from the next restart, storage or no storage.
        if (choices.against === 'best' || againstNow() === 'best' || !timed) {
            session.rival = { who: 'best', label: 'your best', inputs, splitsMs, waits: false }
        }
    }
    const raced: Other | null =
        timed && rival !== null && rival.who !== 'best' && rival.splitsMs.length === splitsMs.length ? rival : null
    const row = timed && from === null ? rivals.next(choices.course, settings, timeMs) : null
    const ahead: Other | null = row?.id ? { who: row.id, label: row.name, splitsMs: row.splitsMs } : null
    const own: Other | null = previous && { who: 'best', label: 'your best run', splitsMs: previous.splitsMs }
    const learned = timed ? teacherOf(run, [raced, ahead, own]) : null
    const against = raced ?? ahead
    const lines: Line[] = timed
        ? [
              from === null
                  ? againstBest(timeMs, previous?.timeMs ?? null)
                  : NOT_KEPT,
              ...(against === null ? [] : [againstRival(timeMs, against)]),
          ]
        : sparks.said(isBest, from === null)
    letGo()
    arrived = {
        course,
        timeMs,
        lines,
        parts: learned?.parts ?? partsOf(splitsMs, run.fallsBySection, null),
        learned,
    }
    finish.show(arrived)
    // The mouse is needed for the buttons.
    if (document.pointerLockElement) {
        document.exitPointerLock()
    }
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** Turn the view by a drag or a stick, in radians, with whatever help the settings give a coarse hand. */
const turnBy = (left: number, up: number): void => {
    if (playing && countInMs === 0 && session.bot === null && !finish.shown()) {
        yaw += helpTurn(sparks.helped(session.run), yaw, left)
        pitch = clamp(pitch + up, -0.9, 0.7)
    }
}

const readHands = (elapsedMs: number): void => {
    const drag = touch.pad.takeDrag()
    const perPx = DRAG_DEG_PER_PX * choices.touch.dragSpeed * DEGREE
    turnBy(-drag.x * perPx, -drag.y * perPx * DRAG_PITCH_SHARE)

    const connected = controller()
    controllerKeys = 0
    if (connected !== null) {
        const { keys: pushed, look, actions, used } = readController(
            connected,
            session.settings.ski !== null,
            !playing || viewing !== null || finish.shown(),
        )
        controllerUsed ||= used
        controllerKeys = pushed
        // The slider sits at 2.2 for a mouse, so that is this stick's normal speed too.
        const turned = (LOOK_DEG_PER_S * (choices.sensitivity / 2.2) * DEGREE * Math.min(elapsedMs, 120)) / 1000
        turnBy(-look.x * turned, -look.y * turned * DRAG_PITCH_SHARE)
        for (const action of actions) {
            act(action)
        }
    }
    showHand()
}

const SCREENS = ['home', 'pause', 'watch', 'finish', 'corners']
/** A press on a controller while nobody plays. What is on top gets it: under a dialog nothing may start a run. */
const actInMenu = (action: ControllerAction): void => {
    if (finish.shown() && !finish.settled()) {
        return
    }
    const layer = layerNow(SCREENS.map(element))
    const dialog = layer.find((one) => one instanceof HTMLDialogElement)
    const on = focused(layer)
    if (playing && dialog === undefined && (action === 'back' || action === 'menu')) {
        leave()
    } else if (action === 'back' || (action === 'menu' && dialog !== undefined)) {
        dialog?.close()
    } else if (action === 'up' || action === 'down') {
        moveFocus(layer, action === 'up' ? -1 : 1)
    } else if (action === 'left' || action === 'right') {
        const by = action === 'left' ? -1 : 1
        if (dialog === undefined && !home.hidden()) {
            home.turn(by)
        } else if (!slide(on, by)) {
            moveFocus(layer, by)
        }
    } else if (action === 'confirm' && on !== null) {
        on.click()
    } else if (playing && dialog === undefined && action === 'restart') {
        if (finish.shown()) {
            again()
        } else {
            restart()
        }
    } else if (!playing && dialog === undefined && (action === 'confirm' || action === 'menu')) {
        if (pauseScreen.shown()) {
            resume()
        } else {
            void play()
        }
    } else if (dialog === undefined && action === 'restart' && pauseScreen.shown()) {
        again()
    }
}

const act = (action: ControllerAction): void => {
    if (!playing || viewing !== null || finish.shown()) {
        actInMenu(action)
    } else if (action === 'restart') {
        onceMore()
    } else if (action === 'menu') {
        pause()
    } else if (action === 'checkpoint') {
        keys |= RESPAWN
    }
}

let shown = ''
let shownHand: Hand = hand()
/** Buttons, words and menu follow the hand: a controller that connects takes the buttons away, and gives them back. */
const showHand = (): void => {
    const now = hand()
    const skiing = session.settings.ski !== null
    const visible = playing || peeking
    const watching = viewing !== null
    const over = session.run.phase === 'finished'
    const shows = choices.showsHow && canShow()
    const state = JSON.stringify([now, skiing, visible, watching, over, shows, choices.touch])
    if (state === shown) {
        return
    }
    const before = shownHand
    shown = state
    shownHand = now
    document.documentElement.dataset['hand'] = now
    const { size, opacity, oneThumb, dragSpeed } = choices.touch
    const buttons = visible && !watching && !over && (now === 'touch' || now === 'thumb')
    element('pad').hidden = !visible || watching || over || now === 'keys'
    shownHands.show(visible && shows ? { hand: now, skiing, size, dragSpeed } : null)
    touch.show(buttons ? { size, opacity, oneThumb, skiing } : null)
    if (visible && !buttons) {
        // Another hand plays, and a button nobody sees must not answer. In a pause the fingers keep theirs.
        touch.pad.setButtons([])
    }
    if (!playing) {
        // Drawn again only for another hand: a slider must not be swapped out under a finger.
        if (before !== now) {
            settingsSheet.refresh()
        }
    } else if (before === 'gamepad' && controller() === null && !watching) {
        // The controller went away in the middle of a run.
        interrupt()
    }
}

/** Behind the finish the world gets slower, and rests. */
const paceNow = (): number => clamp(1 - overMs / GLIDE_MS, 0, 1)

/** While the game counts in, no step has sent what the hands hold now. */
const keysNow = (): number => (countInMs > 0 ? keysHeld(session.run) : sent)

/** Not over the lights to collect, which show the way by themselves, and not for Alien, who shows nobody how. */
const landingNow = (): Landing | null => {
    const { forecast, run } = session
    const teaches = playing && sparks.use() === null && viewing?.who !== 'alien'
    if (!teaches || forecast === null) {
        return null
    }
    // Over somebody else's run the camera looks where they go, and not where they look.
    return forecast(run, { yaw: session.bot === null ? stepsFromRadians(yaw) : sentYaw, keys: keysNow() })
}

/** The side of the ramp that comes next: 1 is a face that looks to the right. */
const nextSide = ({ course, settings, lineIndex }: Run): number => {
    if (settings.ski !== null) {
        return 0
    }
    for (let i = lineIndex; i < course.line.length; i += 1) {
        const side = course.line[i]?.side ?? 0
        if (side !== 0) {
            return side
        }
    }
    return 0
}

/** How much the face beside the player looks to the right of the picture, -1 to 1: the next one's, in the air. */
const facing = (run: Run): number => {
    const { rampNormal, onGround } = run.mover
    if (feet.isDown()) {
        return rampNormal.x * Math.cos(yaw) - rampNormal.z * Math.sin(yaw)
    }
    return onGround ? 0 : nextSide(run) * 0.7
}

const frame = (elapsedMs: number): void => {
    readHands(elapsedMs)
    if (playing && countInMs > 0) {
        countInMs = Math.max(0, countInMs - Math.min(elapsedMs, 120))
        if (countInMs === 0 && hand() === 'keys' && document.pointerLockElement === null) {
            // Browsers refuse the mouse for a second after Esc.
            captureMouse()
        }
    } else if (playing) {
        if (session.run.phase === 'finished') {
            overMs += elapsedMs
        }
        owedMs += Math.min(elapsedMs, 120) * paceNow()
        while (owedMs >= session.wallMs) {
            tick(yaw)
            owedMs -= session.wallMs
        }
        if (viewing !== null) {
            if (viewing.stretch !== null && (session.run.tick >= viewing.stretch.to || overMs > GLIDE_MS)) {
                rewind()
            } else if (viewing.stretch === null && overMs > OVER_SHOWN_MS) {
                restart()
            }
        }
    } else if (!home.hidden()) {
        showOff(elapsedMs)
    }
    const { run, ghost, rival } = session
    const { mover } = run
    const part = clamp(owedMs / session.wallMs, 0, 1)
    eye.x = mix(before.x, mover.position.x, part)
    eye.y = mix(before.y, mover.position.y, part) + session.settings.engine.eyeHeight
    eye.z = mix(before.z, mover.position.z, part)
    const pace = paceNow()
    const v = vec(mover.velocity.x * pace, mover.velocity.y * pace, mover.velocity.z * pace)
    const speed = Math.hypot(v.x, v.z)
    // Speed is felt in three places: the picture widens, leans into the ramp, and the wind draws lines.
    const ease = 1 - Math.exp(-elapsedMs / 140)
    widen = mix(widen, clamp((speed - 300) / 2000, 0, 1) * 24, ease)
    const onto = facing(run)
    body.move(elapsedMs * pace, onto, feet.isDown())
    eye.y -= body.now.drop
    if (ghost !== null) {
        ghostAt.x = mix(ghostBefore.x, ghost.run.mover.position.x, part)
        ghostAt.y = mix(ghostBefore.y, ghost.run.mover.position.y, part)
        ghostAt.z = mix(ghostBefore.z, ghost.run.mover.position.z, part)
    }
    const apart = Math.hypot(ghostAt.x - eye.x, ghostAt.y - eye.y, ghostAt.z - eye.z)
    const landing = landingNow()
    landingMark.draw(landing, view.camera, elapsedMs)
    const kick = sparks.draw(view.camera, v, elapsedMs)
    view.draw({
        eye,
        yaw,
        pitch,
        roll: body.now.roll,
        fovDeg: choices.fovDeg + widen + kick,
        push: body.now.push,
        velocity: v,
        // Too close, it would be all you see.
        ghost: ghost !== null && apart > 150 ? ghostAt : null,
    })
    const now = hand()
    const shows = choices.showsHow && canShow()
    if (shows) {
        shownHands.draw(lesson.keys(), lesson.takeTurn(), elapsedMs)
    }
    const note = shows ? lesson.note() : null
    const wanted = hud.update(run, {
        keys: keysNow(),
        watching: session.bot === null ? null : (watched ?? THE_BOT),
        about: watchedAbout,
        note: viewing === null ? null : note === null ? '' : noteText(now, note),
        ghost: rival?.label ?? '',
        hand: now,
        goes: hands.goes(),
        countIn: beatAt(countInMs),
        light: session.forecast === null || sparks.use() !== null ? null : landing === null ? 0 : needed(landing),
        highIsFine: sparks.use() === 'dare',
    })
    if (now === 'touch' || now === 'thumb') {
        const lit = new Set<ButtonId>()
        for (const [id, bit] of LIGHTS) {
            if ((wanted & bit) !== 0) {
                lit.add(id)
            }
        }
        touch.light(lit)
    }
    const moving = playing && countInMs === 0 && run.phase !== 'finished'
    sound.update(moving ? Math.hypot(v.x, v.y, v.z) : 0, moving && feet.isDown(), -onto)
}

const LIGHTS: [ButtonId, number][] = [
    ['left', LEFT],
    ['right', RIGHT],
    ['ski', SKI],
    ['jet', JET],
]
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

/** Forget what is held. Not for a pause: a thumb or a key that stays down goes on holding after it. */
const letGo = (): void => {
    keys = 0
    touch.pad.release()
}

type Stage = 'run' | 'pause' | 'home'
let stageNow: Stage | null = null
let stageSince = -Infinity
/** The second press of a double press lands on a screen that has only just come. It was meant for the last one. */
const SETTLED_MS = 400
const SAME_SPOT_PX = 40
/** Where the press was that changed the screen. A press somewhere else is meant, however soon it comes. */
let stagePress = { x: -Infinity, y: -Infinity }
let lastPress = stagePress
for (const type of ['pointerdown', 'pointerup'] as const) {
    document.addEventListener(
        type,
        ({ clientX: x, clientY: y }) => {
            lastPress = { x, y }
        },
        { capture: true },
    )
}
for (const id of ['home', 'corners', 'watch']) {
    element(id).addEventListener(
        'click',
        (event) => {
            // A key or a controller presses what has the focus, which nobody hits by accident.
            const away = Math.hypot(event.clientX - stagePress.x, event.clientY - stagePress.y)
            // When it was made: on a busy phone it can wait longer than that before it gets here.
            if (event.detail !== 0 && away < SAME_SPOT_PX && event.timeStamp - stageSince < SETTLED_MS) {
                event.stopPropagation()
            }
        },
        { capture: true },
    )
}
const newScreen = (): void => {
    stageSince = performance.now()
    stagePress = lastPress
}
/** One of three is on the screen: the run, the pause screen over it, or the first screen. */
const showStage = (stage: Stage): void => {
    if (stage !== stageNow) {
        // Nothing was pressed before the first one.
        if (stageNow !== null) {
            newScreen()
        }
        stageNow = stage
    }
    playing = stage === 'run'
    if (stage === 'home') {
        letGo()
    }
    if (stage !== 'run') {
        finish.show(null)
    }
    element('corners').hidden = stage === 'run'
    home.show(stage === 'home')
    watchBar.show(stage === 'run' && viewing !== null)
    pauseScreen.show(stage === 'pause', clockText(session.run.timeMs))
    element('hud').hidden = stage === 'home'
}

const goHome = (): void => {
    asked += 1
    home.wait(null)
    Object.assign(choices, chosenNow())
    viewing = null
    session.from = null
    showStage('home')
    lookAt()
    practice()
}

/** The finish that somebody was watched from. */
let cameFrom: { session: Session; arrived: Arrival; yaw: number; pitch: number; chosen: Chosen } | null = null
/** Back to where the player was: to their finish, when they only had a look at a ramp from there. */
const leave = (): void => {
    if (viewing === null || cameFrom === null) {
        goHome()
        return
    }
    asked += 1
    const { course, mode } = cameFrom.chosen
    Object.assign(choices, { course, mode })
    viewing = null
    watched = null
    watchedAbout = ''
    ;({ session, arrived, yaw, pitch } = cameFrom)
    view.showCourse(session.course)
    hud.setCourse(session.course)
    sparks.begin(modeOf(choices), session.course, session.run)
    view.clearGhost()
    Object.assign(before, session.run.mover.position)
    Object.assign(ghostBefore, session.ghost?.run.mover.position ?? before)
    overMs = GLIDE_MS
    owedMs = 0
    newScreen()
    showStage('run')
    finish.show(arrived, true)
    // It can be the dark moment between two times of the ramp.
    fadeIn()
}

/** The run stands still, whatever the reason. A run that is over has nothing to go back to: that is the way home. */
const pause = (): void => {
    if (!playing) {
        return
    }
    if (session.run.phase === 'finished') {
        goHome()
    } else {
        showStage('pause')
    }
    // Last, and only where there is one: an iPhone has no pointer lock, nor the function that lets go of it.
    if (document.pointerLockElement) {
        document.exitPointerLock()
    }
}

/** Something other than the player stopped the play. A result on the screen may stay there. */
const interrupt = (): void => {
    if (session.run.phase !== 'finished') {
        pause()
    }
}

/** Raw counts where the browser has them; some refuse the option, so ask again without it. */
const lockPointer = async (): Promise<void> => {
    try {
        await canvas.requestPointerLock({ unadjustedMovement: true })
    } catch {
        await canvas.requestPointerLock()
    }
}

/** Never on touch: iPhones have no pointer lock. */
const captureMouse = (): void => {
    lockPointer().catch(() => {
        // No lock (an embedded page, or too soon after Esc): the mouse still steers, up to the edge of the window.
    })
}

/** To the start because the player pressed something: with one thumb that is already the way off the platform. */
const onceMore = (): void => {
    // Whoever is on their way to be watched comes too late.
    asked += 1
    restart()
    if (hand() === 'thumb' && viewing === null) {
        hands.go()
    }
}

/** The player pressed Play. */
const start = (): void => {
    watched = null
    watchedAbout = ''
    choices.met = true
    saveMet()
    session = makeSession(null, true)
    onceMore()
    pitch = LEVEL
    begin()
}
/** Whoever was chosen first has their run played again, which takes a moment. */
const play = async (): Promise<void> => {
    if (home.waits()) {
        return
    }
    asked += 1
    const mine = asked
    const { against } = choices
    const board = boardNow()
    /** After a wait: nothing else was asked for in the meantime, and nothing is in the way. */
    const goesOn = (): boolean => {
        if (mine !== asked) {
            return false
        }
        home.wait(null)
        return stillWanted(board) && choices.against === against && document.querySelector('dialog[open]') === null
    }
    if (modeOf(choices) === null && against === 'alien' && rowOf(against)?.timeMs === null) {
        // Chosen the last time, and Play was pressed before Alien's runs were here.
        home.wait('Alien gets ready')
        await rivals.ready(against, choices.course, settingsOf(choices))
        if (!goesOn()) {
            return
        }
    }
    const row = modeOf(choices) === null ? rowOf(against) : undefined
    if (row?.id && row.timeMs !== null) {
        if (chased?.id !== row.id || chased.board !== board || chased.timeMs !== row.timeMs) {
            home.wait(`${row.name} gets ready`)
            const run = await rivals.runOf(row.id, choices.course, structuredClone(settingsOf(choices)))
            if (!goesOn()) {
                return
            }
            chased = run === null ? null : { id: row.id, board, timeMs: row.timeMs, run }
        }
    }
    start()
}

const begin = (): void => {
    sound.start()
    if (viewing === null) {
        // Whoever watches may want to see the others next.
        rivals.rest()
    }
    showStage('run')
    fadeIn()
    if (hand() === 'keys' && viewing === null) {
        captureMouse()
    }
}

/** Back into the run that stands still, exactly where it was, after a count: at once, nobody has a hand on it yet. */
const resume = (): void => {
    const { phase, mover } = session.run
    const stands = phase === 'ready' && mover.onGround && Math.hypot(mover.velocity.x, mover.velocity.z) < 1
    countInMs = session.bot === null && !stands ? COUNT_IN_MS : 0
    begin()
}
const again = (): void => {
    letGo()
    onceMore()
    begin()
}
const finish = createFinishScreen(element('finish'), {
    again: () => again(),
    leave: goHome,
    watch: (who, section) => watch(who, section),
})
const pauseScreen = createPauseScreen(element('pause'), { resume, restart: again, leave: () => leave() })

const touch = createTouchLayer(element('pad'), (button) => {
    // The finger that was on one when the pause came lifts under the pause screen.
    if (playing && (button === 'restart' || button === 'menu')) {
        act(button)
    }
})

/** While a button setting moves, the menu steps back to show the buttons. */
let peeking = false
let peekTimer: ReturnType<typeof setTimeout> | undefined
const PEEK_MS = 900
const peek = (): void => {
    saveTouch(choices.touch)
    peeking = true
    document.documentElement.classList.add('peek')
    clearTimeout(peekTimer)
    peekTimer = setTimeout(() => {
        peeking = false
        document.documentElement.classList.remove('peek')
    }, PEEK_MS)
}

const rivals = createRivals(() => {
    home.refresh()
    playSheet.refresh()
})
/** Whether what was pressed can still start: a run takes a moment to come, and the player goes on pressing. */
const stillWanted = (board: string): boolean =>
    board === boardNow() &&
    modeOf(choices) === null &&
    !home.hidden() &&
    !document.hidden

/** Counts what was asked for. Whoever comes back from a wait and finds a higher number is too late. */
let asked = 0
const surfersNow = (): Surfer[] => surfersOf(rivals.rows(choices.course, settingsOf(choices)))
const sayWatched = (time: string | null = null): void => {
    const surfers = surfersNow()
    const one = surfers.find(({ who }) => who === viewing?.who) ?? BOT
    watchBar.say({
        name: one.name,
        help: canShow() ? choices.showsHow : null,
        time: time ?? (one.who === fastestOf(surfers)?.who ? `${one.time}, fastest` : one.time),
        // The ramp first: on a small phone the end of it does not fit.
        place: `${viewing?.stretch == null ? '' : `${partName(session.course, viewing.stretch.section)}, `}${
            PLACES.find(({ id }) => id === choices.course)?.name ?? ''
        }`,
    })
}
/** The view needs a moment before a ramp to see where it comes from, and one after it to see where it leads. */
const LEAD_MS = 1300
const AFTER_MS = 1100
/** When the one who is watched is at a section. Their whole run is played for it, which takes a few milliseconds. */
const stretchOf = (section: number): Stretch | null => {
    const { course, settings, step, wallMs, makeBot } = session
    const run = createRun(course, settings)
    const bot = makeBot?.() ?? null
    let from = -1
    while (bot !== null && run.phase !== 'finished' && run.tick * wallMs < 150_000) {
        step(run, bot(run))
        if (from === -1 && run.phase === 'running' && run.section >= section) {
            from = run.tick
        }
        if (run.section > section) {
            break
        }
    }
    const steps = (ms: number): number => Math.round(ms / wallMs)
    return from === -1 ? null : { section, from: Math.max(0, from - steps(LEAD_MS)), to: run.tick + steps(AFTER_MS) }
}
/** The same ramp again, through the dark, for as long as somebody looks at it. */
const rewind = (): void => {
    if (veil.classList.contains('dark')) {
        return
    }
    veil.classList.add('dark')
    const seen = viewing
    setTimeout(() => {
        // Whatever else was asked for in the meantime brings its own light.
        if (viewing === seen && seen !== null) {
            restart()
            fadeIn()
        }
    }, FADE_MS)
}

/** Somebody's run on the chosen course, or one ramp of it, with nobody's hands on it. */
const watch = async (who: Against, section: number | null = null): Promise<void> => {
    asked += 1
    const mine = asked
    // Play may still wait for its rival. It is this now.
    home.wait(null)
    const settings = structuredClone(settingsOf(choices))
    const own = who === 'best' ? loadBest(choices.course, settings) : null
    let run: Pick<RivalRun, 'inputs'> | null = own
    if (who !== 'bot' && who !== 'best' && who !== 'nobody') {
        const board = boardNow()
        const opening = playSheet.opening()
        run = await rivals.runOf(who, choices.course, settings)
        // Who closed the sheet in the meantime, or went on, does not want to watch any more.
        const gone = board !== boardNow() || playSheet.opening() !== opening || document.hidden
        if (mine !== asked || (viewing === null && gone)) {
            return
        }
    }
    const one = run === null ? BOT : (surfersNow().find((other) => other.who === who) ?? BOT)
    if (viewing === null) {
        const back = finish.shown() && arrived !== null
        cameFrom = back && arrived !== null ? { session, arrived, yaw, pitch, chosen: { ...choices } } : null
    }
    viewing = { who: one.who, chosen: chosenNow(), stretch: null }
    if (one !== BOT) {
        // Lights are for whoever collects them.
        choices.mode = null
    }
    choices.met = true
    saveMet()
    // With lights to collect it goes for them, and makes its way up as it goes.
    const played = one === BOT && modeOf(choices) === null ? botRun(settings) : run
    session = makeSession(played === null ? makeGuide : () => playerOf(played), false)
    watched = one === BOT ? null : labelOf(one)
    watchedAbout = one.about
    watchedWho = one.who
    viewing.stretch = section === null ? null : stretchOf(section)
    if (finish.shown()) {
        // The second press of a double press was not for the bar that comes.
        newScreen()
    }
    restart()
    sayWatched()
    // Only that one: the settings can be open over a pause.
    document.querySelector<HTMLDialogElement>('.plays[open]')?.close()
    rivals.practice(choices.course, settings)
    if (pauseScreen.shown()) {
        // Paused while the run was on its way: it stands at its start until the player goes on.
        showStage('pause')
    } else {
        begin()
    }
}
const watchSurfer = (by: 1 | -1): void => {
    if (viewing !== null) {
        const next = besideOf(surfersNow(), viewing.who, by)
        viewing.who = next.who
        sayWatched('gets ready')
        void watch(next.who, viewing.stretch?.section ?? null)
    }
}
/** The same surfer somewhere else, or the fastest there. */
const watchPlace = async (by: 1 | -1): Promise<void> => {
    if (viewing === null) {
        return
    }
    asked += 1
    const mine = asked
    const at = PLACES.findIndex(({ id }) => id === choices.course)
    choices.course = PLACES[(at + by + PLACES.length) % PLACES.length]?.id ?? choices.course
    // The ramp was one of the course they leave.
    viewing.stretch = null
    sayWatched('gets ready')
    await rivals.ready(viewing.who, choices.course, structuredClone(settingsOf(choices)))
    if (mine === asked && viewing !== null) {
        await watch(sameOrFastest(surfersNow(), viewing.who).who)
    }
}
/** From watching a course to playing it, with everything else as it was chosen. */
const playWatched = (): void => {
    if (viewing !== null) {
        choices.mode = viewing.chosen.mode
        viewing = null
        keep()
        goHome()
        void play()
    }
}
/** Their run goes on from here with the player's hands on it, and they go on as the ghost. */
const takeOver = (): void => {
    const { run, bot } = session
    if (viewing === null || bot === null || run.phase !== 'running') {
        // Before the line and after the finish there is nothing to take over but the course.
        playWatched()
        return
    }
    // Another surfer or course may be on its way. It is this run now, and this course.
    asked += 1
    choices.course = PLACES.find(({ id }) => id === session.course.spec.id)?.id ?? choices.course
    const label = watched ?? THE_BOT
    const taken = copyRun(run)
    // Their falls are not the player's.
    taken.falls = 0
    taken.fallsBySection.fill(0)
    const from = { run: taken, yaw, haul: sparks.haul(), chosen: viewing.chosen }
    session = {
        ...session,
        from,
        rival: { who: watchedWho, label, ...restOf(run, bot), waits: false },
        bot: null,
        makeBot: null,
    }
    viewing = null
    watched = null
    watchedAbout = ''
    letGo()
    restart()
    pitch = LEVEL
    begin()
}
const watchBar = createWatchBar(element('watch'), {
    leave: () => leave(),
    surfer: watchSurfer,
    place: (by) => void watchPlace(by),
    take: takeOver,
    play: playWatched,
    help: () => {
        choices.showsHow = !choices.showsHow
        lesson.begin(session.run.timeMs)
        keep()
        sayWatched()
    },
})

// Behind the first screen the bot surfs the chosen place, at half speed: it is a view, and nobody has to follow it.
const SHOW_PACE = 0.5
const FADE_MS = 260
/** Its view follows more slowly than a player's: this is to be looked at. */
const SHOW_EASE_MS = 240
const veil = element('veil')
let shownPlace = ''
let lookTimer: ReturnType<typeof setTimeout> | undefined
/** From dark to the picture. */
const fadeIn = (): void => {
    veil.classList.remove('dark')
}
const setScene = (): void => {
    const place = PLACES.find(({ id }) => id === choices.course)
    watched = null
    watchedAbout = ''
    session = makeSession(makeGuide, false)
    restart()
    shownPlace = placeNow()
    pitch = LEVEL
    const steps = ((place?.from ?? 0) * 1000) / session.wallMs
    for (let i = 0; i < steps; i += 1) {
        stepShow(1)
    }
    fadeIn()
}
const placeNow = (): string => JSON.stringify([boardNow(), modeOf(choices)])
/** Show the chosen place, through the dark. */
const lookAt = (): void => {
    veil.classList.add('dark')
    clearTimeout(lookTimer)
    lookTimer = setTimeout(() => {
        if (!home.hidden()) {
            setScene()
        }
    }, FADE_MS)
}
const stepShow = (ease: number): void => {
    const { run, bot } = session
    const input = bot?.(run)
    if (input === undefined) {
        return
    }
    Object.assign(before, run.mover.position)
    yaw += angleBetween(yaw, (input.yaw / 65_536) * 2 * Math.PI) * ease
    Object.assign(velocityBefore, run.mover.velocity)
    session.step(run, input)
    // It leans, and lands without a sound.
    feet.after(run, velocityBefore, session.wallMs)
}
const showOff = (elapsedMs: number): void => {
    const { run } = session
    if (still.matches || veil.classList.contains('dark')) {
        return
    }
    owedMs += Math.min(elapsedMs, 120) * SHOW_PACE
    while (owedMs >= session.wallMs) {
        owedMs -= session.wallMs
        stepShow(Math.min(1, session.wallMs / SHOW_EASE_MS))
        if (run.news === 'fall' || run.phase === 'finished') {
            // Round again.
            lookAt()
            return
        }
    }
}

/** Practice waits until the sliders rest. */
let choseTimer: ReturnType<typeof setTimeout> | undefined
const CHOSE_MS = 400
const practice = (): void => {
    // With lights to collect, too: the board is behind Watch all the same.
    if (!playing && params.get('at') === null) {
        rivals.practice(choices.course, structuredClone(settingsOf(choices)))
    }
}
/** Something was chosen: keep it, and show it once the player rests. */
const chose = (): void => {
    keep()
    home.refresh()
    clearTimeout(choseTimer)
    choseTimer = setTimeout(() => {
        if (!home.hidden() && placeNow() !== shownPlace) {
            lookAt()
            practice()
        }
    }, CHOSE_MS)
}

/** What Play plays, in one line. */
const lineNow = (): string => {
    const mode = modeOf(choices)
    if (mode !== null) {
        const { name, about } = MODES.find(({ id }) => id === mode) ?? { name: 'Guide', about: 'Follow the lights.' }
        return `${name}: ${about.charAt(0).toLowerCase()}${about.slice(1)}`
    }
    const against = againstNow()
    if (against === 'bot') {
        return 'The bot shows the way'
    }
    if (against === 'nobody') {
        return 'Only you and the clock'
    }
    if (against === 'best') {
        return `Against your best, ${clockText(loadBest(choices.course, settingsOf(choices))?.timeMs ?? 0)}`
    }
    const row = rowOf(against)
    return row === undefined ? '' : `Against ${row.name}, ${timeOf(row)}`
}

const home = createHome(element('home'), {
    at: () => PLACES.findIndex(({ id }) => id === choices.course),
    travel: (to) => {
        choices.course = PLACES[to]?.id ?? choices.course
        keep()
        lookAt()
        practice()
    },
    line: lineNow,
    play: () => void play(),
    openPlays: () => playSheet.open('play'),
    openWatch: () => playSheet.open('watch'),
    isNew: () => !choices.met,
    watchFirst: () => void watch('bot'),
})
const playSheet = createPlaySheet(choices, {
    rows: () => {
        const settings = settingsOf(choices)
        return { rows: rivals.rows(choices.course, settings), next: rivals.next(choices.course, settings) }
    },
    against: againstNow,
    lights: () => {
        const mode = modeOf(choices)
        const best = mode === null ? null : loadSparkBest(mode, choices.course, settingsOf(choices))
        return best === null
            ? ''
            : mode === 'flow'
              ? `${best.longest} in a row`
              : `${best.taken} ${best.taken === 1 ? 'light' : 'lights'} in ${clockText(best.timeMs)}`
    },
    chose,
    play: () => void play(),
    watch,
})
const settingsSheet = createSettingsSheet(choices, {
    hand,
    inRun: () => pauseScreen.shown(),
    chose,
    touchChanged: peek,
})
const handsRoot = make('div')
handsRoot.id = 'shown-hands'
element('watch').prepend(handsRoot)
const shownHands = createShownHands(handsRoot, watchBar.bar)
// The same two corners on the first screen and on the pause screen.
element('corners').append(
    ...makeNoticeDoor(),
    make('span', 'Airstrafe', 'wordmark'),
    makeIconButton('M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0', 'Settings', 'icon settings-door', () =>
        settingsSheet.open(),
    ),
)

document.addEventListener('pointerlockchange', () => {
    // The finish lets go of it by itself.
    if (document.pointerLockElement === null && viewing === null) {
        interrupt()
    }
})
document.addEventListener('mousemove', (event) => {
    if (!playing || countInMs > 0 || session.bot !== null || finish.shown()) {
        return
    }
    // 0.022 degrees a count is what a sensitivity of 1 has meant in these games since Quake.
    const perCount = (0.022 * choices.sensitivity * Math.PI) / 180
    yaw -= event.movementX * perCount
    pitch = clamp(pitch - event.movementY * perCount, -1.5, 1.5)
})
// Which hand is at work, seen before anything uses it. A tap also fires made-up mouse events, but as a pointer it
// always says what it is.
document.addEventListener('pointerdown', ({ pointerType }) => {
    byTouch = pointerType === 'touch' || (byTouch && pointerType !== 'mouse')
})
document.addEventListener('pointermove', ({ pointerType, movementX, movementY }) => {
    // Not while a finger plays: a mouse on the same desk gets knocked.
    if (pointerType === 'mouse' && !touch.pad.touching() && Math.abs(movementX) + Math.abs(movementY) > 0) {
        byTouch = false
        controllerUsed = false
    }
})
// The first tap, click or key anywhere is what lets the sound start.
for (const type of ['touchend', 'click', 'keydown']) {
    document.addEventListener(type, () => sound.start(), { passive: true })
}
// Safari zooms on a pinch whatever the page asks for.
for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false })
}
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        letGo()
        interrupt()
        sound.rest()
    }
})
// The buttons move from under the thumbs.
matchMedia('(orientation: portrait)').addEventListener('change', () => {
    if (byTouch && session.bot === null) {
        interrupt()
    }
})
/** Keys while no run goes on. Sliders and dialogs have their own use for them, and nothing starts under a dialog. */
const keyInMenu = (event: KeyboardEvent): void => {
    const upOrDown = event.code === 'ArrowUp' || event.code === 'ArrowDown'
    const dialog = document.querySelector('dialog[open]')
    if (upOrDown && (dialog === null || dialog.classList.contains('sheet'))) {
        event.preventDefault()
        moveFocus(layerNow(SCREENS.map(element)), event.code === 'ArrowUp' ? -1 : 1)
        return
    }
    if (dialog !== null) {
        return
    }
    if (pauseScreen.shown()) {
        if (event.code === 'KeyR') {
            again()
        }
        return
    }
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault()
        home.turn(event.code === 'ArrowLeft' ? -1 : 1)
    } else if ((event.code === 'Enter' || event.code === 'Space') && document.activeElement === document.body) {
        void play()
    }
}
/**
 * Keys while somebody else surfs, or after a finish: the arrows go along the buttons, and the one that has the focus
 * takes the rest. A sheet over them has its own use for its keys, and nothing starts under it.
 */
const keyInWatch = (event: KeyboardEvent): void => {
    if (document.querySelector('dialog[open]') !== null) {
        keyInMenu(event)
        return
    }
    // What the player was steering with goes on for a moment, and a key that stays down goes on repeating.
    if (finish.shown() && (event.repeat || !finish.settled())) {
        event.preventDefault()
        return
    }
    const back = event.code === 'ArrowLeft' || event.code === 'ArrowUp'
    if (back || event.code === 'ArrowRight' || event.code === 'ArrowDown') {
        event.preventDefault()
        moveFocus(layerNow(SCREENS.map(element)), back ? -1 : 1)
    } else if (event.repeat) {
        event.preventDefault()
    } else if (event.code === 'Escape') {
        leave()
    } else if (event.code === 'Enter' && finish.shown() && document.activeElement === document.body) {
        again()
    } else if (event.code === 'KeyR') {
        if (viewing === null) {
            again()
        } else {
            restart()
        }
    } else if (event.code === 'KeyM') {
        sound.toggle()
    }
}
document.addEventListener('keydown', (event) => {
    if (playing && (viewing !== null || finish.shown())) {
        keyInWatch(event)
        return
    }
    // A key held through a pause, or through another window, only says so by repeating.
    const bit = playing || pauseScreen.shown() ? keyBit(event.code) : 0
    keys |= bit
    if (!playing) {
        if (!event.repeat) {
            keyInMenu(event)
        }
        return
    }
    if (bit !== 0) {
        event.preventDefault()
        byTouch = false
        controllerUsed = false
    }
    if (event.repeat) {
        return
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
        pause()
    }
})
document.addEventListener('keyup', (event) => {
    keys &= ~keyBit(event.code)
})
document.addEventListener('mousedown', (event) => {
    if (!playing || viewing !== null || finish.shown()) {
        return
    }
    if (event.button === 2) {
        keys |= session.settings.ski === null ? 0 : JET
    }
    if (hand() === 'keys' && session.bot === null && document.pointerLockElement === null) {
        captureMouse()
    }
})
document.addEventListener('mouseup', (event) => {
    if (event.button === 2) {
        keys &= ~JET
    }
})
document.addEventListener('contextmenu', (event) => event.preventDefault())
// Another window, or what a phone pulls down over the page: a notification, the control center. Some phones say only this.
globalThis.addEventListener('blur', () => {
    keys = 0
    interrupt()
})
globalThis.addEventListener('pagehide', interrupt)

// For pictures: ?bot=expert&at=12 plays the bot to 12 seconds and holds still.
const at = params.get('at')
if (at === null) {
    showStage('home')
    setScene()
    practice()
    let last = performance.now()
    const loop = (now: number): void => {
        if (playing || !home.hidden()) {
            view.keepPace(now - last)
        }
        frame(now - last)
        last = now
        document.documentElement.dataset['ready'] = '1'
        requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
} else {
    if (botAsked !== null) {
        session = makeSession(makeGuide, true)
    }
    playing = true
    const target = (Number(at) * 1000) / session.wallMs
    for (let i = 0; i < target; i += 1) {
        tick(yaw)
        if (i % 2 === 0) {
            const { velocity } = session.run.mover
            body.move(session.wallMs * 2, facing(session.run), feet.isDown())
            widen = mix(widen, clamp((Math.hypot(velocity.x, velocity.z) - 300) / 2000, 0, 1) * 24, 0.1)
        }
    }
    pitch = Number(params.get('pitch') ?? -0.16)
    playing = false
    for (let i = 0; i < 30; i += 1) {
        frame(16)
    }
    element('home').hidden = true
    element('corners').hidden = true
    fadeIn()
    document.documentElement.dataset['ready'] = '1'
}
