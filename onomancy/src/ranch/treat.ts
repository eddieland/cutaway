/**
 * One treat in the pocket each month. It fills nothing and it teaches nothing: every creature likes this one, and each
 * shows it in its own way. The farm does not know about it.
 */
import type { ActionId } from '@stage/creature/types.ts'
import type { Temperament } from '@stage/looks/looks.ts'

import type { Dweller, Yard } from './company.ts'
import { isCalled, reachOf } from './company.ts'
import type { Habits } from './habits.ts'
import type { Things } from './things.ts'

/** Counts the treats. `month` is any text that is new each month of each life. */
export class Pocket {
    private given = ''

    has(month: string): boolean {
        return this.given !== month
    }

    /** True once for each month. */
    take(month: string): boolean {
        if (!this.has(month)) {
            return false
        }
        this.given = month
        return true
    }
}

/** What it does when the last crumb is gone. */
export function thanksOf({ warm, bold, busy, stubborn }: Temperament): ActionId {
    if (stubborn > 0.35 && warm < 0.2) {
        // There was only one?
        return 'miffed'
    }
    if (bold < -0.4) {
        return 'notice'
    }
    return warm > 0.25 ? 'nuzzle' : busy > 0.2 ? 'play' : bold > 0.35 ? 'proud' : 'more'
}

/** How much of the treat is left at a moment of the `eat` move, 1 to 0. It goes in three bites. */
export function leftOf(u: number): number {
    return u < 0.3 ? 1 : u < 0.4 ? 0.72 : u < 0.5 ? 0.42 : 0
}

/**
 * Puts a treat down in front of somebody and waits until it is gone. False when there is nobody to give it to, or when
 * something else needed the creature first.
 */
export async function giveTreat(
    yard: Yard,
    habits: Habits,
    things: Things,
    who: Dweller | null,
    onGone?: () => void,
): Promise<boolean> {
    if (!who || yard.rival || who.keeps !== null || isCalled(who)) {
        return false
    }
    const { creature, looks } = who
    const { temperament: temper } = looks
    const errand = habits.begin(who, 'treat')
    const eye = yard.stage.camera.position
    who.path = []
    creature.stop()
    const reach = reachOf(who)
    const spot = clearSpot(yard, who, reach + 1.3)
    things.put('treat', spot.x, spot.z, 0.55, 0.4)
    yard.audio.play('boop')
    const at = things.at('treat')
    const script = async (): Promise<boolean> => {
        errand.look(at)
        if (!(await errand.act(creature.asleep ? 'wake' : 'notice', 0.8)) || !(await errand.face(at))) {
            return false
        }
        // It trots. One that is afraid takes its time, and looks at you on the way.
        const shy = temper.bold < -0.4
        if (shy) {
            errand.look(eye)
        }
        if (!(await errand.approach(at.x, at.z, reach, shy ? 0.5 : 1.7))) {
            return false
        }
        errand.look(at)
        if (!(await errand.face(at)) || !(await errand.act('sniff', 0.9))) {
            return false
        }
        errand.begin('eat')
        const lengthS = creature.beatS / 0.26
        if (!(await errand.pause(creature.beatS * 0.85))) {
            return false
        }
        // Up from the ground, and in three bites.
        things.give('treat', who)
        const size = things.sizeOf('treat')
        for (const u of [0.32, 0.42, 0.52]) {
            // oxlint-disable-next-line no-await-in-loop -- one bite after another
            if (!(await errand.pause(lengthS * 0.1))) {
                return false
            }
            yard.audio.play('munch', { texture: 'crunchy', weight: 0.3 })
            things.resize('treat', size * leftOf(u))
        }
        things.hide('treat')
        onGone?.()
        // It is eaten now, also when something calls it away before it can say so.
        if (await errand.pause(lengthS * 0.42)) {
            errand.look(eye)
            if (await errand.face(eye)) {
                await errand.act(thanksOf(temper))
            }
        }
        return true
    }
    const eaten = await script()
    things.hide('treat')
    errand.end()
    return eaten
}

/** Toward the player, or a little to the side of that when something stands there. */
function clearSpot(yard: Yard, who: Dweller, farM: number): { x: number; z: number } {
    const { position } = who.creature.root
    const eye = yard.stage.camera.position
    const toward = Math.atan2(eye.x - position.x, eye.z - position.z)
    const spot = (off: number): { x: number; z: number } => ({
        x: position.x + Math.sin(toward + off) * farM,
        z: position.z + Math.cos(toward + off) * farM,
    })
    const free = [0.35, -0.35, 0.9, -0.9, 1.6, -1.6]
        .map((off) => spot(off))
        .find(
            ({ x, z }) =>
                Math.hypot(x, z) < 9.5 &&
                yard.hollow.blocked.every((b) => Math.hypot(b.x - x, b.z - z) > b.radius + 0.35),
        )
    return free ?? spot(0)
}
