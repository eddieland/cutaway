/**
 * ONE CORNER, a prototype: drive a single corner until it is perfect.
 *
 *   show    the better driver laps the corner and the two rings move as its thumbs do; the first touch takes over
 *   drive   about ten seconds, with the best drive so far beside you as a car made of dots
 *   review  the camera rises, both lines are drawn, the tenths fall, and the coach says the one thing that costs most
 *
 *   ?corner=goat   open on another corner
 *   ?step=1        time stands still until `oneCorner.advance(ms)` is called: for a player that sees only screenshots
 *   ?gl=1          the WebGL 2 backend, which iPhones get anyway
 *   ?webgpu=1      WebGPU on an iPhone too
 *   ?offscreen=1   draw without showing it: the only way WebGPU runs on a machine with no GPU
 */
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'

import { ResolutionGovernor, createRng } from '@cutaway/core'
import type { Gfx } from '@cutaway/gfx'

import { Watch, openGfx, sayItFailed } from './begin.ts'
import betterFile from './better.json'
import { asBetterFile, betterDrive } from './better.ts'
import type { Better } from './better.ts'
import { slideOf } from './car-model.ts'
import { STEP_S, createCar, pedalLimits, placeCar, stepCar } from './car.ts'
import type { Car } from './car.ts'
import { coach } from './coach.ts'
import type { Hint } from './coach.ts'
import { HALF_ROAD_M, layCorner, placeOnRoad, readAt } from './corner.ts'
import type { Corner } from './corner.ts'
import { CORNERS } from './corners.ts'
import { Recorder, isOff, steerAlong } from './driver.ts'
import type { Drive } from './driver.ts'
import { LADDER_S, createFront, starsFor } from './front.ts'
import type { Front } from './front.ts'
import { Help } from './help.ts'
import { buildScene } from './scene.ts'
import type { CornerScene } from './scene.ts'
import { createSound } from './sound.ts'
import { createThumbs } from './thumbs.ts'

import './style.css'

const BETTER = asBetterFile(betterFile)
const GIVE_UP_M = 13
const KEEP = 'one-corner-1'
const KEEP_SWITCHES = 'one-corner-switches'

interface Memory {
    timesS: number[]
    bestS: number | null
    best: Drive | null
}

type Mode = 'show' | 'drive' | 'review'

/** What a script that plays the game can see and do. */
interface Probe {
    mode: Mode
    corner: string
    timeS: number
    s: number
    n: number
    speed: number
    hint: Hint | null
    backend: string
    frameMs: number
    readonly gfx: Gfx
    readonly advance: (ms: number) => Promise<void>
    readonly pick: (id: string) => void
    /** The thumbs the better driver would have at this place, -1 to 1: for a bot. */
    readonly wish: () => { steer: number; pedal: number }
}

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- only `var` declares a property of globalThis
    var oneCorner: Probe | undefined
}

/** Best times survive a reload; the ghost and the dots do not. */
function readBests(): Record<string, number> {
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(KEEP) ?? '{}')
        return typeof kept === 'object' && kept !== null
            ? Object.fromEntries(Object.entries(kept).filter((entry) => typeof entry[1] === 'number'))
            : {}
    } catch {
        return {}
    }
}

/** The long pedal is for thumbs: on a computer the short pad only mirrors the keys. */
function readSwitches(): { long: boolean; help: boolean } {
    const first = { long: matchMedia('(pointer: coarse)').matches, help: true }
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(KEEP_SWITCHES) ?? '{}')
        if (typeof kept === 'object' && kept !== null) {
            return {
                long: 'long' in kept ? kept.long === true : first.long,
                help: 'help' in kept ? kept.help === true : first.help,
            }
        }
    } catch {
        // A private window keeps nothing.
    }
    return first
}

/** The sentence in a word, for the road: what the thumb should do there. */
function signFor(hint: Hint): string {
    switch (hint.kind) {
        case 'brake': {
            return /too early/u.test(hint.text)
                ? 'brake here'
                : /more than|lock/u.test(hint.text)
                  ? 'brake less'
                  : 'brake'
        }
        case 'release': {
            return /all at once|too soon|too fast/u.test(hint.text) ? 'keep some brake' : 'faster here'
        }
        case 'gas': {
            return /too long|could give/u.test(hint.text) ? 'gas' : 'not yet'
        }
        case 'line': {
            return 'here'
        }
        case 'thumb': {
            return 'less thumb'
        }
        case 'none': {
            return ''
        }
    }
}

class Game {
    mode: Mode = 'show'
    hint: Hint | null = null
    corner: Corner
    view: CornerScene
    readonly car: Car = createCar()
    private better: Better
    private help: Help
    private readonly switches = readSwitches()
    private readonly limits = { gas: 1, brake: 1 }
    /** Per meter, how much pedal the help took away: the coach must not blame a thumb for it. */
    private readonly eased = new Float32Array(1024)
    private recorder: Recorder
    private readonly gfx: Gfx
    private readonly front: Front
    private readonly camera = new PerspectiveCamera(70, 1, 0.3, 2600)
    private readonly sound = createSound()
    private readonly thumbs
    private readonly memories = new Map<string, Memory>()
    private readonly bests = readBests()
    private readonly rng = createRng(77)
    private readonly ghostCar: Car = createCar()
    private readonly at = new Vector3()
    private readonly look = new Vector3()
    private readonly fromAt = new Vector3()
    private readonly fromLook = new Vector3()
    private readonly wantAt = new Vector3()
    private readonly wantLook = new Vector3()
    private readonly up = new Vector3(0, 1, 0)
    private readonly fromUp = new Vector3(0, 1, 0)
    private cameraYaw = 0
    private leftoverS = 0
    private spinM = 0
    private ghostM = 0
    private helped = false
    /** Seconds in this mode. */
    private sinceS = 0
    private thinking: Generator<undefined, Hint> | null = null
    private ladderStep = 0
    private gapFrom = 0
    private gapTo = 0
    private counted = false
    private newBest = false
    private changing = false
    private shake = 0
    /** Seconds in the grass or standing still. */
    private lostS = 0

    constructor(gfx: Gfx, surface: HTMLElement, first: string) {
        this.gfx = gfx
        this.camera.name = 'chase-camera'
        this.thumbs = createThumbs(surface, () => this.touched())
        this.front = createFront(
            surface,
            (id) => this.pick(id),
            (which) => this.flip(which),
        )
        const spec = CORNERS.find((one) => one.id === first) ?? CORNERS[0]
        if (spec === undefined) {
            throw new Error('no corners')
        }
        this.corner = layCorner(spec)
        this.better = betterDrive(BETTER, this.corner)
        this.help = new Help(this.corner)
        this.showSwitches()
        this.view = buildScene(this.corner)
        this.recorder = new Recorder(this.corner)
        this.front.ink(spec.id)
        this.begin('show')
    }

    get memory(): Memory {
        const id = this.keepAs(this.corner.spec.id)
        const known = this.memories.get(id) ?? { timesS: [], bestS: this.bests[id] ?? null, best: null }
        this.memories.set(id, known)
        return known
    }

    /** Times driven with help are kept apart from times driven alone. */
    private keepAs(id: string): string {
        return this.switches.help ? `${id}+` : id
    }

    private showSwitches(): void {
        this.thumbs.setLong(this.switches.long)
        this.front.switches(this.switches.long, this.switches.help)
    }

    private flip(which: 'pedal' | 'help'): void {
        if (which === 'pedal') {
            this.switches.long = !this.switches.long
        } else {
            this.switches.help = !this.switches.help
        }
        try {
            localStorage.setItem(KEEP_SWITCHES, JSON.stringify(this.switches))
        } catch {
            // A private window keeps nothing.
        }
        this.showSwitches()
    }

    pick(id: string): void {
        const spec = CORNERS.find((one) => one.id === id)
        if (spec === undefined || this.changing) {
            return
        }
        this.sound.wake()
        if (id === this.corner.spec.id) {
            this.begin('drive')
            return
        }
        this.changing = true
        void this.front.wipe(() => {
            this.view.dispose()
            this.corner = layCorner(spec)
            this.better = betterDrive(BETTER, this.corner)
            this.help = new Help(this.corner)
            this.view = buildScene(this.corner)
            this.front.ink(id)
            this.changing = false
            this.begin('show')
        })
    }

    touched(): void {
        this.sound.wake()
        if (this.changing || this.mode === 'drive') {
            return
        }
        // A thumb still coming down from the last drive is not a wish for the next one.
        if (this.mode === 'review' && this.sinceS < 0.45) {
            return
        }
        this.begin('drive')
    }

    resize(widthCss: number, heightCss: number): void {
        this.camera.aspect = widthCss / Math.max(1, heightCss)
        this.camera.updateProjectionMatrix()
    }

    setDots(pixelRatio: number): void {
        this.view.inks.dotPx.value = 4.6 * pixelRatio
    }

    quiet(): void {
        this.sound.quiet()
    }

    frame(dtS: number, drawn = true): void {
        const { car, corner, view } = this
        this.sinceS += dtS
        if (this.mode === 'review') {
            this.review(dtS)
        } else {
            const showing = this.mode === 'show'
            const auto = showing || !this.thumbs.pedalUsed
            this.thumbs.frame(dtS, showing || auto ? { steer: showing ? car.steer : 0, pedal: car.pedal } : null)
            // The first moments of a drive are slow, so that both thumbs can land.
            const pace = showing ? 1 : 0.3 + 0.7 * Math.min(1, this.sinceS / 0.8)
            this.leftoverS = Math.min(this.leftoverS + dtS * pace, 0.12)
            while (this.leftoverS >= STEP_S) {
                this.leftoverS -= STEP_S
                const pedal = auto ? this.betterPedal() : this.easedPedal()
                this.helped ||= auto && !showing && car.s > corner.spec.turnInM - 40
                const thumb = showing ? steerAlong(car, corner, this.better.n) : this.thumbs.steer
                stepCar(car, corner, thumb, pedal)
                this.spinM += car.speed * STEP_S
                if (this.recorder.note(car)) {
                    this.finish(false)
                    break
                }
                this.lostS = Math.abs(car.n) > 5.9 || car.speed < 4 ? this.lostS + STEP_S : 0
                if (Math.abs(car.n) > GIVE_UP_M || this.lostS > 0.75) {
                    this.finish(true)
                    break
                }
            }
        }
        if (this.mode === 'drive') {
            pedalLimits(car, corner, this.limits)
            this.thumbs.markLimits(this.limits.gas, this.limits.brake)
        }
        const off = MathUtils.clamp((Math.abs(car.n) - HALF_ROAD_M - 0.3) / 1.2, 0, 1)
        this.sound.drive(car, off, this.mode === 'drive')
        if (this.mode !== 'review') {
            this.dress(off, dtS)
            this.moveGhost()
            const best = this.memory.best
            const delta = best === null || car.s < 30 ? null : car.timeS - readAt(best.at, car.s)
            this.front.setClock(car.timeS, car.speed, this.mode === 'drive' ? delta : null)
        }
        const height = this.heightUnder(car)
        view.car.pose(car, height, readAt(corner.grade, car.s), this.bankUnder(car), this.spinM)
        view.car.root.position.x +=
            (car.speed * Math.cos(car.heading) - car.side * Math.sin(car.heading)) * this.leftoverS
        view.car.root.position.z -=
            (car.speed * Math.sin(car.heading) + car.side * Math.cos(car.heading)) * this.leftoverS
        this.moveCamera(dtS)
        this.placeSign()
        view.inks.timeS.value += dtS
        view.tick(dtS, this.camera)
        if (drawn) {
            this.gfx.renderer.render(view.scene, this.camera)
        }
    }

    wish(): { steer: number; pedal: number } {
        return {
            steer: steerAlong(this.car, this.corner, this.better.n),
            pedal: readAt(this.better.pedal, this.car.s),
        }
    }

    private begin(mode: 'show' | 'drive'): void {
        this.mode = mode
        this.sinceS = 0
        this.leftoverS = 0
        this.helped = false
        this.lostS = 0
        this.eased.fill(0)
        placeCar(this.car, this.corner)
        this.recorder = new Recorder(this.corner)
        this.recorder.note(this.car)
        this.cameraYaw = 0
        this.ghostM = 0
        this.thinking = null
        this.thumbs.newDrive()
        this.view.hideLines()
        this.view.liftPen()
        this.view.ghost.root.visible = mode === 'drive' && this.memory.best !== null
        this.front.setMode(mode)
        // What the coach said last stays painted on the road.
        this.paintHint(mode === 'drive' ? this.hint : null)
        if (mode === 'show') {
            this.hint = null
        }
    }

    private finish(lost: boolean): void {
        if (this.mode === 'show') {
            this.begin('show')
            return
        }
        const drive = lost ? this.recorder.giveUp() : this.recorder.drive
        const off = lost || isOff(drive)
        const { memory } = this
        const before = memory.bestS
        this.counted = !off && !this.helped
        this.newBest = this.counted && (before === null || drive.timeS < before)
        if (this.counted) {
            if (this.newBest) {
                memory.bestS = drive.timeS
                memory.best = drive
                this.bests[this.keepAs(this.corner.spec.id)] = drive.timeS
                try {
                    localStorage.setItem(KEEP, JSON.stringify(this.bests))
                } catch {
                    // A private window keeps nothing.
                }
            } else {
                memory.best ??= drive
            }
        }
        this.mode = 'review'
        this.sinceS = 0
        this.leftoverS = 0
        this.ladderStep = 0
        this.gapFrom = Math.min(LADDER_S, (before ?? this.better.timeS + LADDER_S) - this.better.timeS)
        this.gapTo = (memory.bestS ?? this.better.timeS + LADDER_S) - this.better.timeS
        this.front.result({
            name: this.corner.spec.name,
            timeS: off ? null : drive.timeS,
            betterS: this.better.timeS,
            beforeS: before,
            bestS: memory.bestS,
            past: memory.timesS.slice(-14),
            eased: this.switches.help,
        })
        this.front.ladder(this.gapFrom)
        if (this.counted) {
            memory.timesS.push(drive.timeS)
        }
        this.front.setMode('review')
        const count = (id: string, kept: string): number => {
            const best = this.bests[kept]
            const spec = BETTER[id]
            return best === undefined || spec === undefined ? 0 : starsFor(best - spec.timeS)
        }
        const stars = (id: string): { full: number; hollow: number } => ({
            full: count(id, id),
            hollow: count(id, `${id}+`),
        })
        const done = (id: string): boolean => this.bests[id] !== undefined || this.bests[`${id}+`] !== undefined
        const here = CORNERS.findIndex((spec) => spec.id === this.corner.spec.id)
        // Round it once, and the next one beckons.
        const next = done(this.corner.spec.id) ? (CORNERS[here + 1]?.id ?? null) : null
        this.front.stamps(this.corner.spec.id, stars, next !== null && !done(next) ? next : null)
        this.thinking = coach(this.corner, drive, this.better)
        this.hint = null
        this.paintHint(null)
        this.view.ghost.root.visible = false
        this.view.drawLines(drive, this.better)
        this.view.revealLines(0)
        this.fromAt.copy(this.at)
        this.fromLook.copy(this.look)
        this.fromUp.copy(this.camera.up)
        if (off) {
            this.sound.off()
        } else {
            this.sound.stamp()
        }
    }

    /** The page after a drive. Each part has its moment, and a touch at any moment starts again. */
    private review(dtS: number): void {
        this.thumbs.frame(dtS, null)
        if (this.thinking !== null) {
            const step = this.thinking.next()
            if (step.done === true) {
                this.thinking = null
                this.hint = this.switches.help ? this.fairHint(step.value) : step.value
            }
        }
        const t = this.sinceS
        const { turnInM, turnOutM } = this.corner.spec
        this.view.revealLines(turnInM - 110 + Math.max(0, t - 0.25) * (turnOutM - turnInM + 230))
        if (this.newBest) {
            const fall = MathUtils.smoothstep(t, 0.55, 1.35)
            const gap = this.gapFrom + (this.gapTo - this.gapFrom) * fall
            const step = this.front.ladder(gap)
            if (step > this.ladderStep) {
                this.ladderStep = step
                this.sound.tick(step)
            }
            if (fall >= 1 && this.gapFrom > this.gapTo) {
                this.gapFrom = this.gapTo
                this.sound.best()
            }
        }
        if (t > 0.8 && this.thinking === null) {
            this.sayIt()
        }
    }

    private paintHint(hint: Hint | null): void {
        const { mark } = this.view.inks
        if (hint === null || hint.kind === 'none' || hint.kind === 'thumb') {
            mark.value.z = 0
        } else {
            mark.value.set(hint.atM, hint.kind === 'brake' ? 2.2 : 9, 1)
        }
    }

    /** One word standing on the road where the sentence points: what the thumb should do there. */
    private placeSign(): void {
        const { hint, car, camera } = this
        const shown = this.mode === 'review' ? this.said === hint && this.sinceS > 1 : this.mode === 'drive'
        if (hint === null || !shown || hint.kind === 'none' || (this.mode === 'drive' && car.s > hint.atM - 4)) {
            this.front.sign('', 0, 0, 1)
            return
        }
        const spot = placeOnRoad(this.corner, hint.atM, 0)
        this.signAt.set(spot.x, spot.z + (this.mode === 'drive' ? 2.4 : 0), -spot.y)
        const farM = this.signAt.distanceTo(camera.position)
        this.signAt.project(camera)
        const size = this.mode === 'drive' ? MathUtils.clamp(26 / farM, 0.45, 1.5) : 1
        this.front.sign(signFor(hint), this.signAt.x, this.signAt.y, size)
    }

    private readonly signAt = new Vector3()
    private said: Hint | null = null
    private sayIt(): void {
        const { hint } = this
        if (hint === null || this.said === hint) {
            return
        }
        this.said = hint
        this.paintHint(hint)
        if (this.newBest && hint.kind !== 'none') {
            this.front.say(`${hint.text}.`, hint.worthS, 'Your best. ')
            return
        }
        if (this.helped) {
            this.front.say('Nice line. The car worked the pedals for you: now your right thumb', 0)
            return
        }
        this.front.say(`${hint.text}.`, hint.worthS)
    }

    /** What the better driver's right thumb does here, eased a little: this car may be on a worse line. */
    private betterPedal(): number {
        const { car } = this
        const wanted =
            readAt(this.better.speed, car.s + (this.mode === 'show' ? 0 : 6)) * (this.mode === 'show' ? 1 : 0.9)
        const pedal = readAt(this.better.pedal, car.s)
        return this.mode === 'show' ? pedal : MathUtils.clamp(pedal + (wanted - car.speed) * 0.16, -0.85, 1)
    }

    private easedPedal(): number {
        const { pedal } = this.thumbs
        if (!this.switches.help) {
            return pedal
        }
        const given = this.help.ease(this.car, this.corner, pedal)
        const at = Math.floor(this.car.s)
        this.eased[at] = Math.max(this.eased[at] ?? 0, Math.abs(pedal - given))
        return given
    }

    /** The coach reads what the car did. Where that was the help and not the thumb, say so instead. */
    private fairHint(hint: Hint): Hint {
        if (hint.kind !== 'brake' && hint.kind !== 'release' && hint.kind !== 'gas') {
            return hint
        }
        const from = Math.max(0, Math.floor(hint.atM) - 12)
        const eased = this.eased.subarray(from, from + 26).some((much) => much > 0.3)
        const text = 'Here the car eased off for you. Do it yourself a little later, or switch the help off'
        return eased ? { ...hint, kind: 'line', text, worthS: 0 } : hint
    }

    private heightUnder(car: Car): number {
        const { corner } = this
        const n = MathUtils.clamp(car.n, -7, 7)
        const verge = Math.max(0, Math.abs(car.n) - HALF_ROAD_M - 0.9) * 0.12
        return readAt(corner.height, car.s) + n * readAt(corner.bank, car.s) - Math.min(0.9, verge)
    }

    private bankUnder(car: Car): number {
        return Math.abs(car.n) > 7 ? 0 : readAt(this.corner.bank, car.s)
    }

    /** Smoke, dust, spray and marks. */
    private dress(off: number, dtS: number): void {
        const { car, view, rng } = this
        const height = this.heightUnder(car)
        const slide = slideOf(car)
        if (off < 0.5) {
            view.skid(car, height)
        }
        const wet = view.poster.wet === true
        const chance = off > 0.2 ? 0.9 : slide > 0 ? Math.min(0.85, 0.25 + slide) : wet ? 0.5 : 0
        if (car.speed > 6 && rng.chance(chance * Math.min(1, dtS * 60))) {
            const rear = car.pushRear >= car.pushFront || off > 0.2 || wet
            const back = rear ? -1.4 : 1.3
            const side = rng.chance(0.5) ? 0.85 : -0.85
            const [c, d] = [Math.cos(car.heading), Math.sin(car.heading)]
            view.puff(
                car.x + c * back - d * side,
                height + 0.35,
                -(car.y + d * back + c * side),
                off > 0.2,
                rng,
                wet && off < 0.2 ? 1.6 : 0.8,
            )
        }
        this.shake = Math.max(off * 0.09, Math.min(0.05, slide * 0.05)) * Math.min(1, car.speed / 20)
    }

    private moveGhost(): void {
        const { best } = this.memory
        const { ghost } = this.view
        if (best === null || this.mode !== 'drive') {
            ghost.root.visible = false
            return
        }
        const now = this.car.timeS + this.leftoverS
        const end = this.corner.lengthM
        while (this.ghostM < end - 1 && (best.at[this.ghostM + 1] ?? 0) < now) {
            this.ghostM += 1
        }
        const from = best.at[this.ghostM] ?? 0
        const to = best.at[this.ghostM + 1] ?? from
        const s = this.ghostM + (to > from ? MathUtils.clamp((now - from) / (to - from), 0, 1) : 0)
        const n = readAt(best.n, s)
        const place = placeOnRoad(this.corner, s, n)
        const g = this.ghostCar
        g.x = place.x
        g.y = place.y
        g.heading = readAt(this.corner.heading, s) + Math.atan2(readAt(best.n, s + 1) - readAt(best.n, s - 1), 2)
        g.steer = readAt(best.steer, s)
        g.wheelAngle = g.steer * 0.15
        ghost.pose(g, place.z, readAt(this.corner.grade, s), readAt(this.corner.bank, s), this.spinM)
        // Not when it would sit on top of the car being driven.
        ghost.root.visible = Math.hypot(g.x - this.car.x, g.y - this.car.y) > 1.6
    }

    private moveCamera(dtS: number): void {
        const { camera, car, corner } = this
        const tall = camera.aspect < 1
        if (this.mode === 'review') {
            this.frameReview()
            const t = MathUtils.smootherstep(Math.min(1, this.sinceS / 0.95), 0, 1)
            this.at.lerpVectors(this.fromAt, this.wantAt, t)
            this.look.lerpVectors(this.fromLook, this.wantLook, t)
            this.view.clearAir(t)
            this.up.set(1, 0.0001, 0)
            camera.up.lerpVectors(this.fromUp, this.up, t).normalize()
            camera.position.copy(this.at)
            camera.lookAt(this.look)
            this.setLens(tall ? 58 : 46)
            return
        }
        this.view.clearAir(0)
        camera.up.set(0, 1, 0)
        // Look where the road goes, and a little where the car goes.
        // The camera comes round after the car does, so that the nose is seen to point into the bend.
        const roadYaw = readAt(corner.heading, car.s + 10 + car.speed * 0.42)
        const wanted = car.heading + MathUtils.clamp(roadYaw - car.heading, -1.1, 1.1) * 0.2
        this.cameraYaw += (wanted - this.cameraYaw) * (1 - Math.exp(-dtS * 4.6))
        const [c, d] = [Math.cos(this.cameraYaw), Math.sin(this.cameraYaw)]
        const height = this.heightUnder(car)
        const back = tall ? 8.6 : 7.4
        const above = tall ? 4.3 : 3
        const { position } = this.view.car.root
        const rough = this.shake
        this.at.set(
            position.x - c * back,
            height + above + car.dive * 0.012 + this.rng.range(-rough, rough),
            position.z + d * back,
        )
        const ahead = readAt(corner.height, car.s + 16)
        this.look.set(position.x + c * 9, (height + ahead) / 2 + (tall ? 0.2 : 0.9), position.z - d * 9)
        camera.position.copy(this.at)
        camera.lookAt(this.look)
        this.setLens((tall ? 66 : 50) + car.speed * 0.22)
    }

    private setLens(fov: number): void {
        if (Math.abs(this.camera.fov - fov) > 0.02) {
            this.camera.fov = fov
            this.camera.updateProjectionMatrix()
        }
    }

    /** From above, with the way in at the bottom; then closer, to where the sentence points. */
    private frameReview(): void {
        const { corner, camera } = this
        const { turnInM, turnOutM } = corner.spec
        let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity]
        for (let s = turnInM - 22; s < turnOutM + 26; s += 4) {
            const [x, y] = [corner.x[s] ?? 0, corner.y[s] ?? 0]
            minX = Math.min(minX, x)
            maxX = Math.max(maxX, x)
            minY = Math.min(minY, y)
            maxY = Math.max(maxY, y)
        }
        const half = Math.tan(((camera.aspect < 1 ? 58 : 46) * Math.PI) / 360)
        const share = camera.aspect < 1 ? 0.47 : 0.62
        const far = Math.max(
            (maxX - minX + 14) / (2 * half * share),
            (maxY - minY + 20) / (2 * half * camera.aspect * 0.8),
        )
        let [x, y] = [(minX + maxX) / 2, (minY + maxY) / 2]
        let high = far
        const { hint } = this
        if (hint !== null && hint.kind !== 'none') {
            const near = MathUtils.smootherstep(MathUtils.clamp((this.sinceS - 1.7) / 1.3, 0, 1), 0, 1)
            const spot = placeOnRoad(corner, hint.atM, 0)
            x += (spot.x - x) * near * 0.72
            y += (spot.y - y) * near * 0.72
            high *= 1 - 0.42 * near
        }
        const ground = this.view.middle.y
        // The sentence sits at the bottom of the page, so the picture's middle is a little above the glass's.
        const lift = high * half * (camera.aspect < 1 ? 0.17 : 0.06)
        this.wantLook.set(x - lift, ground, -y)
        this.wantAt.set(x - lift - high * 0.2, ground + high, -y)
    }
}

async function main(): Promise<void> {
    const surface = document.querySelector<HTMLElement>('#one-corner')
    if (surface === null) {
        return
    }
    const query = new URLSearchParams(location.search)
    const canvas = document.createElement('canvas')
    surface.append(canvas)
    const gfx = await openGfx(canvas, query)
    const watch = new Watch(gfx, surface)
    const game = new Game(gfx, surface, query.get('corner') ?? 'elbow')
    const governor = new ResolutionGovernor(Math.min(2, devicePixelRatio))
    const fit = (): void => {
        gfx.resize(surface.clientWidth, surface.clientHeight, governor.ratio)
        game.resize(surface.clientWidth, surface.clientHeight)
    }
    fit()
    addEventListener('resize', fit)
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            game.quiet()
        }
    })
    const probe: Probe = {
        mode: 'show',
        corner: '',
        timeS: 0,
        s: 0,
        n: 0,
        speed: 0,
        hint: null,
        backend: gfx.backend,
        frameMs: 0,
        gfx,
        async advance(ms) {
            for (let left = ms; left > 0; left -= 1000 / 60) {
                draw(1 / 60, left <= 1000 / 60)
            }
            await new Promise((resolve) => {
                requestAnimationFrame(resolve)
            })
        },
        pick: (id) => game.pick(id),
        wish: () => game.wish(),
    }
    const draw = (dtS: number, drawn = true): void => {
        game.setDots(governor.ratio)
        game.frame(dtS, drawn)
        probe.mode = game.mode
        probe.corner = game.corner.spec.id
        probe.timeS = game.car.timeS
        probe.s = game.car.s
        probe.n = game.car.n
        probe.speed = game.car.speed
        probe.hint = game.hint
    }
    globalThis.oneCorner = probe
    if (query.get('step') === '1') {
        watch.draw(() => draw(1 / 60))
        return
    }
    let last = -1
    const loop = (now: number): void => {
        const ms = last < 0 ? 16 : now - last
        last = now
        probe.frameMs = ms
        if (ms < 250 && governor.update(ms)) {
            fit()
        }
        if (watch.draw(() => draw(Math.min(0.1, ms / 1000)))) {
            requestAnimationFrame(loop)
        }
    }
    requestAnimationFrame(loop)
}

try {
    await main()
} catch (error) {
    const surface = document.querySelector<HTMLElement>('#one-corner')
    if (surface !== null) {
        sayItFailed(surface, error)
    }
}
