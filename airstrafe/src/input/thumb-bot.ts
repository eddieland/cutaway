import { createSurfer } from '../core/bot.ts'
import type { Skill, SkillId } from '../core/bot.ts'
import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians } from '../core/math.ts'
import { JET, LEFT, RIGHT } from '../core/move.ts'
import type { Input } from '../core/move.ts'
import { makeCourse } from '../core/play.ts'
import type { CourseId } from '../core/play.ts'
import { createRun, createRunner } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { steppingOf } from '../core/settings.ts'
import type { Settings } from '../core/settings.ts'
import { createSkierMind } from '../core/ski-bot.ts'
import { createPad, layoutPad } from './pad.ts'
import type { Button, ButtonId, Screen } from './pad.ts'
import { createHands, DRAG_DEG_PER_PX, helpTurn } from './steer.ts'

/**
 * The same player with a phone instead of a mouse. It never touches the view or the keys: it puts thumbs down, slides
 * them and lifts them, sixty times a second, on the buttons a player sees. What it does badly, on purpose: it turns
 * slower than a mouse, runs out of glass and has to lift, lets small errors be, lands beside buttons, and presses late.
 * Set by hand like the mouse player's limits, so read the results as a ranking.
 */
export interface Thumb extends Omit<Skill, 'mouseDegPerS'> {
    /** How fast it slides. */
    pxPerS: number
    /** How far to either side of where it rests it slides before it has to lift and start again. */
    strokePx: number
    /** Time off the glass when it does, or when it goes from one button to another. */
    liftMs: number
    /** It does not bother to correct less than this. */
    slackDeg: number
    /** Spread of where it lands around where it meant to. */
    scatterPx: number
}

export const THUMBS = {
    beginner: {
        name: 'beginner',
        reactionMs: 330,
        wobbleDeg: 5,
        misjudgeUnits: 50,
        keyDelayMs: 240,
        forwardHabit: 0,
        pxPerS: 450,
        strokePx: 80,
        liftMs: 170,
        slackDeg: 1.5,
        scatterPx: 18,
    },
    regular: {
        name: 'regular',
        reactionMs: 260,
        wobbleDeg: 2.8,
        misjudgeUnits: 28,
        keyDelayMs: 120,
        forwardHabit: 0,
        pxPerS: 900,
        strokePx: 100,
        liftMs: 120,
        slackDeg: 0.8,
        scatterPx: 12,
    },
    expert: {
        name: 'expert',
        reactionMs: 200,
        wobbleDeg: 1.2,
        misjudgeUnits: 12,
        keyDelayMs: 50,
        forwardHabit: 0,
        pxPerS: 1500,
        strokePx: 120,
        liftMs: 90,
        slackDeg: 0.4,
        scatterPx: 8,
    },
} satisfies Record<SkillId, Thumb>

const FRAME_MS = 1000 / 60
/** It looks again before it believes it missed a button. */
const NOTICE_MS = 350
/** Its two fingers. */
const PRESSING = 1
const TURNING = 2

export interface ThumbOptions {
    screen: Screen
    oneThumb: boolean
    /** What the player has in mind of the run, when that is not the course's own line. The game's help does not follow it. */
    mindful?: (run: Run) => Run
    /** What the game's help for thumbs steadies the view around, when that is not the course's own line either. */
    helped?: (run: Run) => Run
}

/** A small iPhone held sideways: the least room to play in. */
export const SMALL_PHONE: Screen = { width: 667, height: 331, safe: { top: 0, right: 0, bottom: 0, left: 0 } }

export const createThumbBot = (
    settings: Settings,
    skill: SkillId,
    seed: number,
    { screen, oneThumb, mindful = (run) => run, helped = (run) => run }: ThumbOptions = {
        screen: SMALL_PHONE,
        oneThumb: false,
    },
): ((run: Run) => Input) => {
    const thumb: Thumb = THUMBS[skill]
    const skiing = settings.ski !== null
    const mind = skiing ? createSkierMind(thumb, seed) : createSurfer(thumb, seed)
    // Its own dice: the head's stay the same whichever hand it has.
    const random = createRandom(seed + 7_000_001)
    const pad = createPad()
    const hands = createHands()
    const buttons = layoutPad(screen, { size: 1, skiing, oneThumb })
    pad.setButtons(buttons)
    const input: Input = { yaw: 0, keys: 0 }
    const home = { x: screen.width * 0.7, y: screen.height * 0.5 }
    let yaw = 0
    let nowMs = 0
    let frameMs = 0

    // The thumb that presses.
    let on: ButtonId | null = null
    let pressAtMs = 0
    // The thumb that turns.
    let x = home.x
    let from = home.x
    let speed = 0
    let down = false
    let landAtMs = 0
    let moving = false
    /** With one thumb on skis, the jet is under the thumb that turns. */
    let onJet = false

    const near = (at: number): number => at + gaussian(random) * thumb.scatterPx
    const buttonFor = (keys: number): Button | undefined => {
        // Before it has made up its mind, it keeps what it holds.
        const strafe = (keys & LEFT) !== 0 ? 'left' : (keys & RIGHT) !== 0 ? 'right' : on
        const id = skiing ? ((keys & JET) === 0 ? 'ski' : 'jet') : strafe
        return buttons.find((button) => button.id === id)
    }

    const press = (keys: number): void => {
        const wanted = buttonFor(keys)
        if (wanted === undefined || nowMs < pressAtMs) {
            return
        }
        if (on === null) {
            pad.down(PRESSING, near(wanted.x), near(wanted.y))
            on = wanted.id
            pressAtMs = pad.pressed().has(wanted.id) ? nowMs : nowMs + NOTICE_MS
        } else if (on !== wanted.id || !pad.pressed().has(wanted.id)) {
            pad.up(PRESSING)
            on = null
            pressAtMs = nowMs + thumb.liftMs
        }
    }

    const lift = (): void => {
        pad.up(TURNING)
        down = false
        moving = false
        speed = 0
        landAtMs = nowMs + thumb.liftMs
    }

    const turn = (off: number, jet: boolean): void => {
        if (down && onJet !== jet) {
            lift()
        }
        const offPx = (off * 180) / Math.PI / DRAG_DEG_PER_PX
        if (!down) {
            if (nowMs < landAtMs) {
                return
            }
            const target = jet ? buttons.find(({ id }) => id === 'jet') : undefined
            // It lands to the side it is about to leave, to have the whole stroke.
            const ahead = clamp(offPx, -thumb.strokePx / 2, thumb.strokePx / 2)
            x = near(target?.x ?? home.x + ahead)
            from = target?.x ?? home.x
            pad.down(TURNING, x, near(target?.y ?? home.y))
            down = true
            onJet = jet
            return
        }
        const slackPx = thumb.slackDeg / DRAG_DEG_PER_PX
        moving = Math.abs(offPx) > (moving ? slackPx * 0.4 : slackPx)
        // To the left is up in yaw and down in x. The faster it slides, the less it slides where it meant to.
        const wanted = moving ? clamp(-offPx * 7, -thumb.pxPerS, thumb.pxPerS) * (1 + gaussian(random) * 0.15) : 0
        speed += (wanted - speed) * 0.35
        x += (speed * FRAME_MS) / 1000
        pad.move(TURNING, x, home.y)
        const reached = Math.abs(x - from) > thumb.strokePx && Math.sign(x - from) === Math.sign(speed)
        if (reached || x < 8 || x > screen.width - 8) {
            lift()
        }
    }

    return (run) => {
        const { wallMs } = steppingOf(run.settings)
        if (run.placed !== null || run.tick === 0) {
            yaw = ((run.placed ?? 0) / 65_536) * 2 * Math.PI
        }
        const { goal, keys } = mind(mindful(run))
        nowMs += wallMs
        frameMs += wallMs
        while (frameMs >= FRAME_MS) {
            frameMs -= FRAME_MS
            if (!oneThumb) {
                // On the platform it already holds what the first ramp wants.
                const first = run.phase === 'ready' && !skiing
                press(first ? (run.course.line.find((point) => point.side !== 0)?.side === 1 ? LEFT : RIGHT) : keys)
            }
            turn(goal === null ? 0 : angleBetween(yaw, goal), oneThumb && skiing && (keys & JET) !== 0)
            yaw += helpTurn(helped(run), yaw, (-pad.takeDrag().x * DRAG_DEG_PER_PX * Math.PI) / 180)
        }
        input.keys = hands.keysFor(run, { keys: pad.keys(), touching: pad.touching() }, oneThumb, yaw)
        input.yaw = stepsFromRadians(yaw)
        return input
    }
}

/** Let a thumb play a whole run, headless. */
export const playThumb = (
    id: CourseId,
    settings: Settings,
    skill: SkillId,
    seed: number,
    options: ThumbOptions,
    limitS = 240,
): Run => {
    const course = makeCourse(id, settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const bot = createThumbBot(settings, skill, seed, options)
    const most = (limitS * 1000) / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        step(run, bot(run))
    }
    return run
}
