import { distance, flareCharge, styles } from '../combat/bout.ts'
import type { Bout, Order, Style } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import type { Reading } from './gauge.ts'

export const well = {
    id: 'well',
    name: 'The Uphill Well',
    kind: 'Ochre Reach',
    x: 43,
    z: -13,
    height: 14.16,
    radius: 2.6,
    hp: 24,
    note: 'A hundred years turning the wrong way. Sand in every bucket.',
    prize: 'Axle bush',
} as const
export const stages = ['Seat the rim', 'Take the cast', 'Backwind'] as const
export type Stage = 0 | 1 | 2
export const tileZ = (tile: number) => well.z + 8 - tile
export type Job = 'roll' | 'press' | 'catch' | 'recoil'
interface Stroke {
    job: Job
    gap: number
    tool?: Style
    ticks: number
    split?: boolean
}

// Each row runs once around the rim. After the red bucket crosses the
// axle the pawl catches twice, with less time between catches.
const lengths = [
    [[10], [8], [7], [7], [7, 5], [6, 5], [6, 4], [5, 4]],
    [[7], [6], [6], [5], [5, 4], [5, 4], [4, 4], [4, 3]],
    [[8], [8], [8], [8], [6, 5], [6, 5], [6, 5], [6, 5]],
]

export function mechanism(match: Bout, seed: number, checkpoint: Stage) {
    const { left, right } = match
    left.tile = 4
    right.tile = 6
    right.hp = (3 - checkpoint) * 8
    // The only weight that matters is the number of unseated buckets.
    right.stroke = { reach: 7, planted: true, ratchet: true, speed: 1, low: 0, spread: 1 }
    let stage = checkpoint
    let seated = 0
    let part = 0
    let slips = 0
    let pause = 0
    let lesson = ''
    let rolls = left.food
    let previous = 2
    let lastTool = left.weapon as Style
    let cast: Style[] = []
    let firstSplit = false
    let split = false
    let random = dice(seed + stage)
    let stroke: Stroke
    function next() {
        const pair = lengths[stage]![seated]!
        const ticks = pair[part]
        if (ticks === undefined) {
            // The ratchet takes up the slack. Normal knife cadence from here
            // on, including the cost of eating or swapping at the wrong time.
            rolls = left.food
            left.charge = 0
            left.armed = false
            left.due = match.tick + 3
            stroke = { job: 'recoil', ticks: 12, gap: 1, tool: 'Blade', split }
        } else if (stage === 0) {
            // Stop in the middle before learning a full traverse. Break up
            // the long crossings with short steps in the second half too.
            if (previous === 2) previous = random() < 0.5 ? 1 : 3
            else if (part) previous = 4 - previous
            else previous = seated === 1 || seated === 5 || (seated !== 6 && random() < 0.4) ? 2 : 4 - previous
            stroke = { job: 'roll', ticks, gap: previous }
        } else if (stage === 1) {
            // Use every die once in three casts, shuffling at each new set.
            if (!cast.length) cast = [...styles]
            const available = cast.filter((style) => style !== lastTool)
            const tool = available[Math.floor(random() * available.length)]!
            cast.splice(cast.indexOf(tool), 1)
            lastTool = tool
            stroke = { job: 'press', ticks, tool, gap: 0 }
        } else {
            // Both long tools can hold a mark away from the rim. Before the
            // knife swing, change the mark AND the stamp on the second catch.
            if (!part) {
                if (!(seated % 2)) firstSplit = random() < 0.5
                split = seated % 2 ? !firstSplit : firstSplit
            }
            const mark = part ? (previous === 3 ? 1 : 3) : random() < 0.5 ? 2 : 3
            const swap = part || mark === previous || (stroke?.job === 'catch' && lesson)
            const tool = swap ? (lastTool === 'Bow' ? 'Spark' : 'Bow') : random() < 0.5 ? 'Bow' : 'Spark'
            lastTool = tool
            previous = mark
            stroke = { job: 'catch', ticks, gap: previous, tool }
        }
        right.due = match.tick + pause + stroke.ticks
    }
    next()

    function fault(a: ReturnType<Bout['step']>['a']) {
        const { gap, tool, job, split } = stroke
        const here = distance(left, right)
        if (tool && left.weapon !== tool) return `You held ${left.weapon} when the stamp called for ${tool}.`
        if (gap && here !== gap) return `You stood at gap ${here} when the pointer marked ${gap}.`
        if (job === 'recoil') {
            if (!a.attempt || !a.inside) return left.food < rolls
                ? 'You ate during recoil and delayed the last swing.'
                : 'Your blade was still winding up on the last tick.'
            if (split && !a.flare) return 'You let the blade swing without Flare into a split slot.'
            if (!split && a.flare) return 'You used Flare on a closed slot that needed an ordinary swing.'
        }
        return ''
    }
    function resolve(result: ReturnType<Bout['step']>) {
        const { a, b } = result
        if (pause) pause--
        if (!b.attempt) return
        lesson = fault(a)
        if (lesson) {
            part = 0
            slips++
            b.damage = 4
            b.contact = 'Hit'
            left.hp = slips >= 9 ? 0 : Math.max(0, left.hp - b.damage)
        } else if (++part === lengths[stage]![seated]!.length + Number(stage === 2)) {
            right.hp--
            seated++
            part = 0
            if (seated === 8 && stage < 2) {
                stage = stage === 0 ? 1 : 2
                random = dice(seed + stage)
                seated = 0
                pause = 8
                lastTool = left.weapon as Style
            }
        }
        if (left.hp && right.hp) next()
    }
    return {
        resolve,
        get stage() { return stage },
        get seated() { return seated },
        get slips() { return slips },
        get lesson() { return lesson },
        get pause() { return pause },
        get stroke() { return stroke },
        get part() { return part },
        get count() { return lengths[stage]![seated]?.length ?? 0 },
        get slot() {
            // No preview of the split until the palms turn.
            return stroke.job === 'recoil' && right.due - match.tick <= (seated < 4 ? 5 : 2)
                ? stroke.split ? 'split' : 'closed'
                : undefined
        },
    }
}
export type Wheel = ReturnType<typeof mechanism>

const jobNames = { roll: 'Roll', press: 'Stamp', catch: 'Catch', recoil: 'Recoil' }
export function reading(w: Wheel, match: Bout, order: Order): Reading {
    const { left, right, tick } = match
    const { job, gap, tool } = w.stroke
    const n = right.due - tick
    const ticks = (t: number) => t + (t === 1 ? ' tick' : ' ticks')
    if (w.pause) return {
        stamp: 'rest',
        title: 'Rest · ' + ticks(w.pause),
        target: stages[w.stage],
        action: w.stage === 1 ? 'Next · match tools' : 'Catch, then recoil',
    }
    const pair = w.count > 1 && job !== 'recoil' ? ` ${w.part + 1}/2` : ''
    const title = jobNames[job] + pair + ' · ' + ticks(n)
    const preview = match.preview(order, 'wait')
    const after = distance(preview.left, preview.right)
    const need = gap - distance(left, right)
    let action = 'Wait · in place'
    if (tool && tool !== left.weapon) action = 'Take ' + tool
    else if (gap && need) {
        if (job === 'roll' && left.weapon === 'Blade' && gap > 1) action = 'Take Bow to stay'
        else action = (need > 0 ? 'Back' : 'Close') + (Math.abs(need) > 1 ? ' · once per tick' : ' · 1 step')
    } else if (gap && after !== gap) action = 'Take Bow to stay'
    else if (job === 'press') action = 'Wait · matched'
    else if (job === 'recoil') {
        if (w.slot === 'closed') action = 'Wait · plain swing'
        else if (left.armed) action = 'Armed · wait'
        else if (w.slot === 'split' && left.charge === flareCharge) action = 'Flare now'
        else if (left.charge === flareCharge) action = 'Wait for the slot'
        else action = `Wait · charge ${left.charge}/3`
    }
    if (order !== 'wait') {
        const key = order[0]!.toUpperCase() + order.slice(1)
        action = key + ' queued'
    }
    if (w.slot) return { title, stamp: w.slot, target: w.slot === 'split' ? 'Split slot' : 'Closed slot', action }
    return {
        title, action,
        target: [tool, gap ? 'Gap ' + gap : ''].filter(Boolean).join(' · '),
        ...(gap && { gap }),
        ...(tool && { stamp: tool }),
    }
}
