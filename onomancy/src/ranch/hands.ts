/**
 * What a finger does to a creature. A short touch is a poke. A longer one, or one that moves, is a pat. Nothing here
 * is a move of the game: the farm does not know that it happened.
 */
import { Raycaster, Vector2, Vector3 } from 'three'

import { clamp } from '@stage/core/rng.ts'
import type { ActionId, Feeling } from '@stage/creature/types.ts'
import type { Temperament } from '@stage/looks/looks.ts'

import type { Dweller, Yard } from './company.ts'
import { isCalled } from './company.ts'

export type Condition = 'awake' | 'asleep' | 'sulking' | 'dizzy'
export type PokeAnswer =
    | 'look'
    | 'startle'
    | 'giggle'
    | 'nuzzle'
    | 'miffed'
    | 'away'
    | 'sit'
    | 'sulk'
    | 'peek'
    | 'getUp'
    | 'turnAway'
    | 'twitch'

export interface PokeFacts {
    /** Pokes in a row, this one too. */
    count: number
    condition: Condition
    temper: Temperament
    feeling: Pick<Feeling, 'joy' | 'fear' | 'anger' | 'tired'>
    /** How much it thinks of you, about -0.5 to 1. */
    liking: number
}

/** What it makes of a poke. The same creature in the same mood always makes the same of it. */
export function answerPoke({ count, condition, temper, feeling, liking }: PokeFacts): PokeAnswer {
    if (condition === 'asleep') {
        // One eye, and one eye again. Then you have what you wanted.
        return count < 3 ? 'peek' : 'getUp'
    }
    if (condition === 'sulking') {
        return count < 4 ? 'turnAway' : 'away'
    }
    if (condition === 'dizzy') {
        return 'twitch'
    }
    const shy = temper.bold < -0.35 || feeling.fear > 0.5
    const ticklish = temper.busy * 0.6 + temper.warm * 0.5 + feeling.joy * 0.4 - feeling.tired * 0.4 > 0.25
    const firm = temper.stubborn > 0.25 || feeling.tired > 0.6
    if (count === 1) {
        return feeling.fear > 0.6 ? 'startle' : feeling.anger > 0.5 ? 'miffed' : 'look'
    }
    if (ticklish && count < 4) {
        return 'giggle'
    }
    if (count === 2) {
        return liking > 0.35 && !shy ? 'nuzzle' : shy ? 'away' : 'miffed'
    }
    if (count === 3) {
        return firm ? 'sit' : 'away'
    }
    if (count === 4) {
        return firm ? 'miffed' : ticklish ? 'away' : 'sit'
    }
    return count % 3 === 2 ? 'sit' : count % 3 === 0 ? 'sulk' : 'away'
}

/** Counts pokes in a row. It forgets them all after a while without one. */
export class PokeCount {
    static readonly FORGETS_S = 7
    private count = 0
    private leftS = 0

    poke(): number {
        this.count++
        this.leftS = PokeCount.FORGETS_S
        return this.count
    }

    update(dtS: number): void {
        this.leftS -= dtS
        if (this.leftS <= 0) {
            this.count = 0
        }
    }
}

/** Seconds that a hand must stay before it is a pat, and the pixels that make it one at once. */
export const HOLD_S = 0.3
export const STROKE_PX = 9
/** The hand that the page holds out for a player. No finger has this number. */
const OFFERED = -1
/** Seconds that it stays. The proudest creature gives in before that. */
const OFFERED_S = 5.5
/** Half of the smallest thing that a thumb can hit. */
const THUMB_PX = 22

/** Seconds of a hand before it gives in. */
export function prideOf(condition: Condition, temper: Temperament, feeling: Pick<Feeling, 'anger' | 'fear'>): number {
    if (condition === 'asleep') {
        return 0
    }
    const own =
        Math.max(0, temper.stubborn) * 0.7 + Math.max(0, -temper.warm) * 0.6 + feeling.anger + feeling.fear * 0.7
    return condition === 'sulking' ? 1.8 + own : own
}

interface Held {
    id: number
    x: number
    y: number
    who: Dweller
    movedPx: number
    heldS: number
    patting: boolean
    /** Seconds with its eyes shut under the hand. */
    blissS: number
}

export interface Loose {
    id: number
    x: number
    y: number
}

const conditionOf = ({ creature }: Dweller): Condition =>
    creature.asleep
        ? 'asleep'
        : creature.acting === 'sulk'
          ? 'sulking'
          : creature.acting === 'fall' || creature.acting === 'hit'
            ? 'dizzy'
            : 'awake'

export class Hands {
    /** How close the hero and the player are, 0 to 1. The story knows it. */
    bond: () => number = () => 0.5
    private readonly yard: Yard
    /** The creature leaves whatever it did with its time. */
    private readonly interrupt: (who: Dweller) => void
    private readonly counts = new WeakMap<Dweller, PokeCount>()
    private held: Held | null = null
    /** Whoever was told to look at the player, and how long it still does. */
    private watcher: Dweller | null = null
    private watchS = 0
    private readonly ray = new Raycaster()
    private readonly spot = new Vector2()
    private readonly middle = new Vector3()
    private readonly nearest = new Vector3()

    constructor(yard: Yard, interrupt: (who: Dweller) => void) {
        this.yard = yard
        this.interrupt = interrupt
    }

    /** A finger comes down. True when it is on somebody: then it is not the camera's. */
    press(id: number, x: number, y: number): boolean {
        const who = this.held === null ? this.under(x, y) : null
        if (!who) {
            return false
        }
        this.held = { id, x, y, who, movedPx: 0, heldS: 0, patting: false, blissS: 0 }
        return true
    }

    move(id: number, x: number, y: number): boolean {
        const { held } = this
        if (held?.id !== id) {
            return false
        }
        held.movedPx += Math.abs(x - held.x) + Math.abs(y - held.y)
        held.x = x
        held.y = y
        return true
    }

    /** A finger goes up. `tap` is false when the page took it away. */
    lift(id: number, tap: boolean): boolean {
        const { held } = this
        if (held?.id !== id) {
            return false
        }
        this.held = null
        if (held.patting) {
            this.endPat(held)
        } else if (tap && held.who === this.yard.lead) {
            this.hail(held.who)
        } else if (tap) {
            this.poke(held.who)
        }
        return true
    }

    /** Strokes somebody for a player who has no finger on the picture: with a key, or with a button. */
    offer(who: Dweller): void {
        this.letGo()
        const { x, y } = this.faceOnPage(who)
        this.held = { id: OFFERED, x, y, who, movedPx: 0, heldS: 0, patting: false, blissS: 0 }
    }

    /** Where its face is on the page, in pixels. */
    faceOnPage({ creature }: Dweller): { x: number; y: number } {
        const { camera, size } = this.yard.stage
        const { x, y } = this.middle.copy(creature.face).project(camera)
        return { x: ((x + 1) / 2) * size.width, y: ((1 - y) / 2) * size.height }
    }

    /** A second finger is there, so the two of them are for the camera. Gives back the first one. */
    letGo(): Loose | null {
        const { held } = this
        this.held = null
        if (held?.patting === true) {
            held.who.creature.touched.patted = false
        }
        return held
    }

    update(dtS: number): void {
        const { yard, held } = this
        this.forget(yard.hero, dtS)
        for (const elder of yard.elders) {
            this.forget(elder, dtS)
        }
        if (this.watcher) {
            this.watchS -= dtS
            if (this.watchS < 0) {
                if (!isCalled(this.watcher)) {
                    this.watcher.creature.lookAt(null)
                }
                this.watcher = null
            }
        }
        if (!held) {
            return
        }
        if (held.who === yard.lead) {
            return
        }
        if (held.who !== yard.hero && !yard.elders.includes(held.who)) {
            this.held = null
            return
        }
        held.heldS += dtS
        if (held.id === OFFERED && held.heldS > OFFERED_S) {
            this.lift(OFFERED, false)
            return
        }
        if (!held.patting && (held.heldS > HOLD_S || held.movedPx > STROKE_PX)) {
            this.beginPat(held)
        }
        if (held.patting) {
            this.pat(held, dtS)
        }
    }

    // --- a pat ------------------------------------------------------------------------------------------------

    private beginPat(held: Held): void {
        const { who } = held
        const { creature, looks } = who
        held.patting = true
        creature.touched.pride = prideOf(conditionOf(who), looks.temperament, creature.feeling)
        if (!isCalled(who)) {
            this.interrupt(who)
            who.path = []
            creature.stop()
        }
    }

    private pat(held: Held, dtS: number): void {
        const { who } = held
        const { creature, looks } = who
        const { touched } = creature
        // One that walks or has work to do gets a hand in passing, and does not stop for it.
        touched.patted = !creature.moving
        touched.side = this.sideOf(held)
        if (isCalled(who)) {
            return
        }
        who.boredS = Math.max(who.boredS, 2)
        held.blissS = touched.bliss > 0.95 ? held.blissS + dtS : 0
        const sleepy = creature.feeling.tired + Math.max(0, -looks.temperament.busy)
        if (held.blissS > 7 - sleepy * 3 && sleepy > 0.35 && creature.acting === null && !creature.asleep) {
            // That was that.
            creature.act('nap')
        }
    }

    private endPat({ who }: Held): void {
        const { creature, looks } = who
        const { touched } = creature
        const liked = touched.bliss > 0.55
        touched.patted = false
        if (!liked || creature.asleep || creature.acting !== null || creature.moving) {
            return
        }
        this.watch(who, 5)
        const { warm, stubborn } = looks.temperament
        // It was not finished.
        const answer: ActionId = stubborn > 0.3 && warm < 0.3 ? 'miffed' : 'more'
        const lastS = creature.act(answer)
        who.boredS = Math.max(who.boredS, lastS + 1.5)
    }

    /** Which side of the creature the finger is on: 1 its left, -1 its right. */
    private sideOf({ who, x, y }: Held): number {
        const { creature } = who
        this.aim(x, y)
        this.middle.copy(creature.face)
        this.ray.ray.closestPointToPoint(this.middle, this.nearest).sub(this.middle)
        const heading = creature.root.rotation.y
        const left = this.nearest.x * Math.cos(heading) - this.nearest.z * Math.sin(heading)
        return clamp(left / (creature.body.size.headM * 0.45), -1, 1)
    }

    /** The rancher looks up from her work. */
    private hail(who: Dweller): void {
        const { creature } = who
        if (creature.acting !== null || isCalled(who)) {
            return
        }
        creature.stop()
        who.path = []
        this.watch(who, 4)
        who.boredS = Math.max(who.boredS, creature.act('wave') + 2)
    }

    // --- a poke -----------------------------------------------------------------------------------------------

    private poke(who: Dweller): void {
        const { yard } = this
        const { creature, looks } = who
        yard.audio.play('boop')
        creature.nudge()
        const condition = conditionOf(who)
        const called = isCalled(who)
        if (called && condition === 'awake' && (creature.acting !== null || creature.moving)) {
            return
        }
        let count = this.counts.get(who)
        if (!count) {
            count = new PokeCount()
            this.counts.set(who, count)
        }
        const temper = looks.temperament
        const answer = answerPoke({
            count: count.poke(),
            condition,
            temper,
            feeling: creature.feeling,
            liking: temper.warm * 0.5 + (who === yard.hero ? this.bond() : 0.6) - 0.25,
        })
        if (condition === 'awake' && !called) {
            this.interrupt(who)
            who.path = []
            creature.stop()
        }
        this.reply(who, answer, called)
    }

    private reply(who: Dweller, answer: PokeAnswer, called: boolean): void {
        const { creature } = who
        const { touched } = creature
        switch (answer) {
            case 'look': {
                this.watch(who, 5)
                this.act(who, 'notice')
                break
            }
            case 'startle':
            case 'giggle':
            case 'nuzzle':
            case 'miffed': {
                this.watch(who, 5)
                this.act(who, answer)
                break
            }
            case 'sit': {
                this.watch(who, 7)
                this.act(who, 'plonk', 4)
                break
            }
            case 'sulk': {
                creature.lookAt(null)
                this.act(who, 'sulk')
                break
            }
            case 'peek': {
                if (!touched.peeking) {
                    touched.peek(this.yard.rng.chance(0.5) ? 1 : -1)
                }
                break
            }
            case 'getUp': {
                if (called) {
                    touched.peek(1)
                    break
                }
                this.watch(who, 7)
                this.act(who, 'miffed')
                break
            }
            case 'turnAway': {
                creature.onVoice?.('grumble', 0.35)
                break
            }
            case 'twitch': {
                creature.onVoice?.('ask', 0.25)
                break
            }
            case 'away': {
                if (called) {
                    this.act(who, 'miffed')
                } else {
                    this.stepAway(who)
                }
                break
            }
        }
    }

    private act(who: Dweller, action: ActionId, staysS = 0): void {
        const lastS = who.creature.act(action)
        who.boredS = Math.max(who.boredS, lastS + staysS + 1.5)
    }

    /** One step to the side and back from the player, and then it looks over its shoulder. */
    private stepAway(who: Dweller): void {
        const { yard } = this
        const { creature } = who
        const { position } = creature.root
        const from = yard.stage.camera.position
        const away = Math.atan2(position.x - from.x, position.z - from.z)
        const far = 0.7 + creature.radiusM * 0.6
        // The side that has room.
        const first = yard.rng.chance(0.5) ? 1 : -1
        let turn = away + first * 1.15
        for (const off of [first * 1.15, -first * 1.15, first * 0.3]) {
            const x = position.x + Math.sin(away + off) * far
            const z = position.z + Math.cos(away + off) * far
            const free = yard.hollow.blocked.every((b) => Math.hypot(b.x - x, b.z - z) > b.radius + creature.radiusM)
            if (free) {
                turn = away + off
                break
            }
        }
        creature.lookAt(null)
        creature.onVoice?.('grumble', 0.3)
        yard.route(who, position.x + Math.sin(turn) * far, position.z + Math.cos(turn) * far, 1.1)
        who.boredS = Math.max(who.boredS, 5.5)
        this.watch(who, 5.5)
    }

    private watch(who: Dweller, seconds: number): void {
        who.creature.lookAt(this.yard.stage.camera.position)
        this.watcher = who
        this.watchS = seconds
    }

    private forget(who: Dweller | null, dtS: number): void {
        if (who) {
            this.counts.get(who)?.update(dtS)
        }
    }

    // --- who is under the finger ------------------------------------------------------------------------------

    private aim(x: number, y: number): void {
        const { camera, size } = this.yard.stage
        this.ray.setFromCamera(this.spot.set((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera)
    }

    private under(x: number, y: number): Dweller | null {
        const { yard } = this
        if (yard.rival) {
            // Nobody is patted in the ring.
            return null
        }
        this.aim(x, y)
        let best = Infinity
        let found: Dweller | null = null
        for (const who of [yard.hero, yard.lead, ...yard.elders]) {
            // Nobody pats somebody that the picture does not show.
            if (!who?.creature.root.visible) {
                continue
            }
            const far = this.reach(who)
            if (far < best && who.keeps === null) {
                best = far
                found = who
            }
        }
        return found
    }

    /** How far away it is, or Infinity when the ray goes past its head, its middle, and its feet. */
    private reach({ creature }: Dweller): number {
        const { root, heightM, radiusM, face, body } = creature
        const { ray } = this.ray
        const { camera, size } = this.yard.stage
        const far = camera.position.distanceTo(root.position)
        const thumb = (THUMB_PX * 2 * far * Math.tan((camera.fov * Math.PI) / 360)) / size.height
        const wide = Math.max(thumb, Math.min(radiusM, heightM * 0.5) * 0.8)
        this.middle.copy(face)
        if (ray.distanceToPoint(this.middle) < Math.max(thumb, body.size.headM * 0.72)) {
            return far
        }
        for (const high of [0.25, 0.6]) {
            this.middle.copy(root.position)
            this.middle.y += heightM * high
            if (ray.distanceToPoint(this.middle) < wide) {
                return far
            }
        }
        return Infinity
    }
}
