/** What a creature does with its own time, while the player thinks. Its temper decides, so no two spend it alike. */
import { Vector3 } from 'three'

import type { Rng } from '@stage/core/rng.ts'
import { clamp01, lerp } from '@stage/core/rng.ts'
import type { ActionId } from '@stage/creature/types.ts'
import type { Temperament } from '@stage/looks/looks.ts'
import type { PlaceId } from '@stage/world/hollow.ts'

import type { Dweller, Yard } from './company.ts'
import { reachOf } from './company.ts'
import { Errand } from './errand.ts'
import type { Things } from './things.ts'

export const HABITS = [
    'fidget',
    'wander',
    'visit',
    'nap',
    'butterfly',
    'fetch',
    'shake-out',
    'jar',
    'stumble',
    'hide',
    'hat',
] as const
export type HabitId = (typeof HABITS)[number]

export interface HabitFacts {
    temper: Temperament
    tired: number
    /** A butterfly is close enough to be a problem. */
    flutter: boolean
    /** There are leaves to fall, 0 to 1. */
    leaves: number
    /** Only the hero comes to see the player, and only it takes things that lie about. */
    isHero: boolean
}

/** How much it would like to do each thing. 0 is never. */
export function wish(habit: HabitId, { temper, tired, flutter, leaves, isHero }: HabitFacts): number {
    const bold = clamp01(temper.bold)
    const shy = clamp01(-temper.bold)
    const busy = clamp01(temper.busy)
    const lazy = clamp01(-temper.busy)
    const warm = clamp01(temper.warm)
    const cool = clamp01(-temper.warm)
    const stubborn = clamp01(temper.stubborn)
    const own = isHero ? 1 : 0
    switch (habit) {
        case 'fidget': {
            return 2
        }
        case 'wander': {
            return 1.6 + busy * 0.8
        }
        case 'visit': {
            return own * (0.5 + warm * 1.6 + bold * 0.4) * (1 - shy * 0.8)
        }
        case 'nap': {
            return 0.3 + lazy * 2.2 + tired * 2.4 - busy * 0.3
        }
        case 'butterfly': {
            return flutter ? own * (0.6 + busy * 1.8 + shy * 0.3) : 0
        }
        case 'fetch': {
            // It brings you a spoon. You did not ask for a spoon.
            return own * (0.4 + warm * 1.3 + busy * 0.5)
        }
        case 'shake-out': {
            return own * (0.3 + bold * 0.8 + stubborn + busy * 0.4)
        }
        case 'jar': {
            return 0.5 + cool * 1.2 + lazy * 0.4
        }
        case 'stumble': {
            return own * (0.25 + busy * 0.5)
        }
        case 'hide': {
            return own * shy * 3
        }
        case 'hat': {
            return own * leaves * (0.5 + stubborn * 0.5)
        }
    }
}

/** Never the same twice in a row. */
export function chooseHabit(rng: Rng, facts: HabitFacts, last: HabitId | null): HabitId {
    return rng.weighted(HABITS, (habit) => (habit === last ? 0 : wish(habit, facts)))
}

/** Where the one you raise goes. The cart stands between you and the other places. */
const IN_SIGHT: readonly PlaceId[] = ['meadow', 'meadow', 'pond', 'jar']
/** Where the others go. */
const STROLLS: readonly PlaceId[] = ['meadow', 'meadow', 'pond', 'orchard', 'trough', 'jar', 'barn', 'balance']
const FIDGETS: readonly ActionId[] = ['sniff', 'scratch', 'yawn', 'shake', 'play', 'dance']
/** Open to the sky all day. Warm, by the standards of the place. */
const WARM_PATCHES = [
    [0.7, 2.3],
    [-2.6, 0.8],
    [2.9, 3.6],
    [-1.4, 4.4],
] as const
/** Within this of a butterfly, it is no longer possible to think of anything else. */
const FLUTTER_M = 5.5

interface Run {
    errand: Errand
    habit: HabitId | 'treat'
}

export class Habits {
    private readonly yard: Yard
    private readonly things: Things
    private readonly runs: Run[] = []
    private readonly last = new WeakMap<Dweller, HabitId>()
    private readonly wing = new Vector3()
    /** The next idea, for a tool that wants to see one. */
    next: HabitId | null = null

    constructor(yard: Yard, things: Things) {
        this.yard = yard
        this.things = things
    }

    /** It is bored. It thinks of something and does it. */
    amuse(who: Dweller): void {
        const running = this.runs.find((run) => run.errand.who === who)
        if (running) {
            running.errand.occupy()
            return
        }
        if (who.creature.asleep) {
            who.boredS = 1
            return
        }
        const { yard } = this
        const { x, z } = who.creature.root.position
        const facts: HabitFacts = {
            temper: who.looks.temperament,
            tired: who.creature.feeling.tired,
            flutter: yard.hollow.flutterNear(x, z, FLUTTER_M, this.wing),
            leaves: yard.leaves,
            isHero: who === yard.hero,
        }
        const habit = this.next ?? chooseHabit(yard.rng, facts, this.last.get(who) ?? null)
        this.next = null
        this.last.set(who, habit)
        const errand = this.begin(who, habit)
        void this.run(habit, errand).finally(() => {
            errand.end()
        })
    }

    /** An errand of its own, in place of what it did. */
    begin(who: Dweller, habit: Run['habit']): Errand {
        this.leave(who)
        const run: Run = {
            habit,
            errand: new Errand(this.yard, who, () => {
                this.runs.splice(this.runs.indexOf(run), 1)
                this.things.dropAll(who)
                who.creature.lookAt(null)
            }),
        }
        this.runs.push(run)
        return run.errand
    }

    /** Somebody else needs it now. */
    leave(who: Dweller): void {
        for (const { errand } of this.runs) {
            if (errand.who === who) {
                errand.end()
                return
            }
        }
    }

    update(): void {
        // One that ends here leaves the list. The one after it then waits for the next frame, and nobody sees that.
        for (const { errand, habit } of this.runs) {
            errand.watch()
            if (errand.live && habit === 'butterfly') {
                const { position } = errand.who.creature.root
                if (this.yard.hollow.flutterNear(position.x, position.z, FLUTTER_M + 2, this.wing)) {
                    errand.look(this.wing)
                }
            }
        }
    }

    private run(habit: HabitId, errand: Errand): Promise<unknown> {
        switch (habit) {
            case 'fidget': {
                return errand.act(this.yard.rng.pick(FIDGETS))
            }
            case 'wander': {
                return this.wander(errand)
            }
            case 'visit': {
                return this.visit(errand)
            }
            case 'nap': {
                return this.nap(errand)
            }
            case 'butterfly': {
                return this.butterfly(errand)
            }
            case 'fetch': {
                return this.fetch(errand)
            }
            case 'shake-out': {
                return this.shakeOut(errand)
            }
            case 'jar': {
                return this.watchJar(errand)
            }
            case 'stumble': {
                return this.stumble(errand)
            }
            case 'hide': {
                return this.hide(errand)
            }
            case 'hat': {
                return this.hat(errand)
            }
        }
    }

    // --- one by one -------------------------------------------------------------------------------------------

    private pace(errand: Errand): number {
        return 0.7 + errand.who.looks.temperament.busy * 0.25
    }

    private get eye(): Vector3 {
        return this.yard.stage.camera.position
    }

    private wander(errand: Errand): Promise<boolean> {
        const { rng, hollow } = this.yard
        const spot = hollow.places[rng.pick(errand.who === this.yard.hero ? IN_SIGHT : STROLLS)]
        const away = spot.radius * 0.7
        return errand.walk(spot.x + rng.range(-away, away), spot.z + rng.range(-away, away), this.pace(errand))
    }

    /** It comes to see who is there. */
    private async visit(errand: Errand): Promise<void> {
        const { rng } = this.yard
        if (!(await errand.walk(rng.range(-1.5, 1.5), rng.range(2.5, 4.5), 0.9))) {
            return
        }
        errand.look(this.eye)
        if (await errand.face(this.eye, rng.range(-0.3, 0.3))) {
            await errand.act('notice')
            await errand.pause(2)
        }
    }

    /** Round once, down, and gone. */
    private async nap(errand: Errand): Promise<void> {
        const { rng } = this.yard
        const { creature } = errand.who
        const [x, z] = rng.pick(WARM_PATCHES)
        if (
            !(await errand.walk(x + rng.range(-0.4, 0.4), z + rng.range(-0.4, 0.4), 0.6)) ||
            !(await errand.act('sniff'))
        ) {
            return
        }
        const { rotation } = creature.root
        for (let i = 0; i < 3; i++) {
            creature.turnTo(rotation.y + 2.1)
            // oxlint-disable-next-line no-await-in-loop -- it goes round one part at a time
            if (!(await errand.pause(0.75))) {
                return
            }
        }
        if (await errand.act('nap')) {
            await this.yard.waitFor(() => !errand.live || !creature.asleep, 14)
            await errand.pause(2)
        }
    }

    private async butterfly(errand: Errand): Promise<void> {
        const { rng, hollow } = this.yard
        const { creature, looks } = errand.who
        for (let i = 0; i < 4; i++) {
            const { x, z } = creature.root.position
            if (!hollow.flutterNear(x, z, FLUTTER_M + 2, this.wing)) {
                return
            }
            // Closer, but never so close that it leaves. That is the plan.
            // oxlint-disable-next-line no-await-in-loop -- each step goes to where the butterfly is by then
            if (!(await errand.approach(this.wing.x, this.wing.z, reachOf(errand.who) + 0.9, 0.55))) {
                return
            }
            // oxlint-disable-next-line no-await-in-loop -- as above
            if (!(await errand.face(this.wing)) || !(await errand.pause(rng.range(0.5, 1.2)))) {
                return
            }
        }
        await errand.act(looks.temperament.bold < -0.2 ? 'startle' : looks.temperament.busy > 0.2 ? 'play' : 'ponder')
    }

    /** It finds the spoon and puts it in front of you. */
    private async fetch(errand: Errand): Promise<void> {
        const { things, yard } = this
        const { who } = errand
        const reach = reachOf(who)
        if (!(await this.pickUp(errand, 'spoon'))) {
            return
        }
        if (!(await errand.walk(yard.rng.range(-0.8, 0.8), 3.6, 0.95)) || !(await errand.face(this.eye))) {
            return
        }
        errand.look(this.eye)
        if (!(await errand.act('proud'))) {
            return
        }
        errand.begin('sniff')
        if (!(await errand.pause(0.75))) {
            return
        }
        things.drop('spoon')
        yard.audio.play('step', { weight: 0.2, ground: 'wood' })
        if (!(await errand.pause(1))) {
            return
        }
        const { x, z } = who.creature.root.position
        const { y } = who.creature.root.rotation
        // One step back, so that you can see it.
        if (await errand.walk(x - Math.sin(y) * reach * 0.4, z - Math.cos(y) * reach * 0.4, 0.6)) {
            errand.look(this.eye)
            await errand.act('more')
        }
    }

    /** The sock had it coming. */
    private async shakeOut(errand: Errand): Promise<void> {
        const { things, yard } = this
        if (!(await this.pickUp(errand, 'sock')) || !(await errand.face(this.eye, 0.5))) {
            return
        }
        for (const action of ['shake', 'shake', 'proud'] as const) {
            // oxlint-disable-next-line no-await-in-loop -- once was not enough
            if (!(await errand.act(action))) {
                return
            }
        }
        const { x, z } = errand.who.creature.root.position
        // Then it goes for a walk with what is left.
        if (await errand.walk(clampYard(x + yard.rng.range(-3, 3)), clampYard(z + yard.rng.range(-2, 2)), 0.9)) {
            things.drop('sock')
            await errand.act('sniff')
        }
    }

    private async pickUp(errand: Errand, id: 'spoon' | 'sock'): Promise<boolean> {
        const { things, yard } = this
        const at = things.at(id)
        const { creature } = errand.who
        errand.look(at)
        if (!(await errand.approach(at.x, at.z, reachOf(errand.who), 1)) || !(await errand.face(at))) {
            return false
        }
        errand.begin('sniff')
        if (!(await errand.pause(0.8))) {
            return false
        }
        things.give(id, errand.who)
        yard.audio.play('slip')
        creature.lookAt(null)
        return errand.pause(1.1)
    }

    /** It sits and looks at the jar. It does not say why. */
    private async watchJar(errand: Errand): Promise<void> {
        const { hollow, rng } = this.yard
        const { jar } = hollow.places
        if (!(await errand.walk(jar.x + rng.range(-0.5, 0.5), jar.z + 0.9 + rng.next(), 0.8))) {
            return
        }
        errand.look(hollow.jarMouth)
        if (!(await errand.face(hollow.jarMouth)) || !(await errand.act('plonk')) || !(await errand.pause(3.6))) {
            return
        }
        if (await errand.act('ponder')) {
            // You were there the whole time.
            errand.look(this.eye)
            await errand.face(this.eye, 0.8)
            await errand.act('notice')
        }
    }

    private async stumble(errand: Errand): Promise<void> {
        const { rng } = this.yard
        const { x, z } = errand.who.creature.root.position
        const far = rng.range(2, 3) * (x > 0 ? -1 : 1)
        this.yard.route(errand.who, clampYard(x + far), clampYard(z + rng.range(0, 1.5)), 1.2)
        // Halfway there, on nothing at all.
        if ((await errand.pause(1.3)) && (await errand.act('stumble'))) {
            errand.look(this.eye)
            await errand.pause(1.2)
        }
    }

    /** Behind something that is almost large enough. */
    private async hide(errand: Errand): Promise<void> {
        const { hollow } = this.yard
        const { creature } = errand.who
        const { position } = creature.root
        const { eye } = this
        let best = Infinity
        let spotX = 0
        let spotZ = 0
        for (const { x, z, radius } of hollow.blocked) {
            const fits = radius > 0.25 && radius < 1.3 && Math.hypot(x, z) < 9.5
            const far = Math.hypot(x - position.x, z - position.z)
            if (!fits || far >= best) {
                continue
            }
            best = far
            const d = Math.hypot(x - eye.x, z - eye.z)
            const dx = (x - eye.x) / d
            const dz = (z - eye.z) / d
            const behind = radius + creature.radiusM * 0.85
            // To the side by half of itself. It has not thought of that half.
            const side = radius * 0.35 + creature.body.size.headM * 0.2
            const left = position.x > x ? -1 : 1
            spotX = x + dx * behind + dz * side * left
            spotZ = z + dz * behind - dx * side * left
        }
        if (best === Infinity || !(await errand.walk(spotX, spotZ, 1.7)) || !(await errand.face(eye))) {
            return
        }
        errand.look(eye)
        for (const action of ['cower', 'notice', 'cower'] as const) {
            // oxlint-disable-next-line no-await-in-loop -- it looks, and it regrets that
            if (!(await errand.act(action)) || !(await errand.pause(1.6))) {
                return
            }
        }
    }

    /** A leaf comes down. Some shake it off, and some decide that it is a hat. */
    private async hat(errand: Errand): Promise<void> {
        const { things, yard } = this
        const { creature, looks } = errand.who
        const { position } = creature.root
        if (!(await errand.face(this.eye, 0.35))) {
            return
        }
        const { headM, crown, mouth } = creature.body.size
        const top = creature.face.y - position.y + headM * 0.5
        things.put('leaf', creature.face.x, creature.face.z, top + 1.5, 1)
        errand.look(things.at('leaf'))
        const leaf = things.at('leaf')
        const over = position.y + Math.max(top, crown.y - mouth.y)
        await yard.waitFor(() => !errand.live || leaf.y < over + 0.1, 6)
        if (!errand.live) {
            return
        }
        things.crown('leaf', errand.who)
        errand.look(null)
        if (!(await errand.act('squint'))) {
            return
        }
        const { bold, stubborn } = looks.temperament
        if (bold + stubborn > 0.1) {
            // It suits it. It has always worn one.
            if (!(await errand.act('proud')) || !(await errand.walk(yard.rng.range(-2, 2), 3.4, 0.7))) {
                return
            }
            if (!(await errand.pause(5))) {
                return
            }
        }
        errand.begin('shake')
        await errand.pause(0.8)
        things.drop('leaf')
        await errand.pause(1.2)
    }
}

const clampYard = (at: number): number => lerp(-5.5, 5.5, clamp01((at + 5.5) / 11))
