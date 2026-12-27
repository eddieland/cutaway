/** One small thing that a creature does with its own time. It ends early when the story or a hand needs the creature. */
import type { Vector3 } from 'three'

import type { ActionId } from '@stage/creature/types.ts'

import type { Dweller, Yard } from './company.ts'
import { isCalled } from './company.ts'

/** Long enough that nobody is bored in the middle of something. The errand ends it. */
const OCCUPIED_S = 1e6

export class Errand {
    readonly who: Dweller
    /** False when something else took the creature. A script asks after each step, and then stops. */
    live = true
    private readonly yard: Yard
    private readonly trip: number
    private doing: ActionId | null = null
    private lengthS = 0
    private readonly onEnd: () => void

    constructor(yard: Yard, who: Dweller, onEnd: () => void) {
        this.yard = yard
        this.who = who
        this.trip = who.trip
        this.onEnd = onEnd
        who.boredS = OCCUPIED_S
    }

    /** Each frame. It notices when somebody else gives orders. */
    watch(): void {
        const { who } = this
        const { acting } = who.creature
        if (isCalled(who) || who.trip !== this.trip || (acting !== null && acting !== this.doing)) {
            this.end()
        }
    }

    /** Ends it now. The things it had with it stay behind. */
    end(): void {
        if (!this.live) {
            return
        }
        this.live = false
        this.onEnd()
        if (!isCalled(this.who)) {
            this.who.boredS = this.yard.rng.range(2, 6) - this.who.looks.temperament.busy * 1.5
        }
    }

    /** Still nobody else's, and still wanted. */
    occupy(): void {
        this.who.boredS = OCCUPIED_S
    }

    /** True when it is there. */
    async walk(x: number, z: number, pace: number): Promise<boolean> {
        const { live: free, who } = this
        if (!free) {
            return false
        }
        const { position } = who.creature.root
        const mostS = 6 + (Math.hypot(x - position.x, z - position.z) * 5) / pace
        this.yard.route(who, x, z, pace)
        const there = (): boolean => who.path.length === 0 && !who.creature.moving
        await this.yard.waitFor(() => !this.live || there(), mostS)
        return this.live && there()
    }

    /** Walks until it is `short` of a point, so that the point is under its nose. */
    approach(x: number, z: number, short: number, pace: number): Promise<boolean> {
        const { x: fromX, z: fromZ } = this.who.creature.root.position
        const far = Math.hypot(x - fromX, z - fromZ) || 1
        const k = Math.max(0, far - short) / far
        return this.walk(fromX + (x - fromX) * k, fromZ + (z - fromZ) * k, pace)
    }

    act(action: ActionId, share = 1): Promise<boolean> {
        this.begin(action)
        return this.pause(this.lengthS * share)
    }

    /** Starts an action and does not wait for its end. `beatS` of the creature says when it matters. */
    begin(action: ActionId): void {
        if (!this.live) {
            return
        }
        this.doing = action
        this.lengthS = this.who.creature.act(action)
    }

    async pause(seconds: number): Promise<boolean> {
        let left = seconds
        // In short parts, so that an errand that is over holds nothing.
        while (left > 0 && this.live) {
            const part = Math.min(left, 0.5)
            left -= part
            // oxlint-disable-next-line no-await-in-loop -- one after the other is what a pause is
            await this.yard.wait(part)
        }
        return this.live
    }

    face(point: { x: number; z: number }, off = 0): Promise<boolean> {
        if (!this.live) {
            return Promise.resolve(false)
        }
        const { root } = this.who.creature
        const heading = Math.atan2(point.x - root.position.x, point.z - root.position.z) + off
        this.who.creature.turnTo(heading)
        return this.pause(0.8)
    }

    look(at: Vector3 | null): void {
        if (this.live) {
            this.who.creature.lookAt(at)
        }
    }
}
