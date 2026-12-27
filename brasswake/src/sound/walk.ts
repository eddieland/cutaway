import { bout } from '../combat/bout.ts'
import { fightBeat } from './bout.ts'
import { note } from './mix.ts'
import type { Note } from './mix.ts'
import { PlaceScore } from './place.ts'
import type { Place } from './place.ts'
import type { Cue } from './voices.ts'

export const route = [
    [0, 'noon'],
    [39, 'road'],
    [72, 'river'],
    [108, 'island'],
    [148, 'yard'],
    [233, 'dusk'],
    [270, 'night'],
] as const
export function where(tick: number): Place {
    return route.findLast(([start]) => tick >= start)?.[1] ?? 'noon'
}

// A real exchange from the yard, including the two ordinary pecks and their separate contact rolls.
export function threeSeconds() {
    const g = bout('Bow', 'Pure', 'Malt rook', 4)
    return Array.from({ length: 5 }, (_, i) => {
        const blow = g.step(i === 2 ? 'answer' : 'wait', 'wait')
        return fightBeat(g, blow)
    })
}

export function crowd() {
    return Array.from({ length: 12 }, (_, i) => note(i % 2 ? 'wood' : 'stone', 'crowd', 0.017 * i, 1, 0.91 + 0.026 * i))
}

// Foreground actions are fixed for A/B listening. The same place generator plays continuously behind them.
const journey: [number, Cue][] = [
    [5, 'paving-light'],
    [6, 'paving-light'],
    [9, 'wood'],
    [10, 'wood'],
    [12, 'stone'],
    [17, 'small'],
    [22, 'hand'],
    [26, 'cloth'],
    [29, 'paving-full'],
    [30, 'paving-full'],
    [34, 'cracked'],
    [44, 'earth-light'],
    [45, 'earth-light'],
    [51, 'grass-light'],
    [52, 'grass-light'],
    [56, 'grass-full'],
    [57, 'grass-full'],
    [61, 'gravel-light'],
    [64, 'gravel-full'],
    [68, 'earth-full'],
    [74, 'shallows-light'],
    [75, 'shallows-light'],
    [78, 'low'],
    [81, 'high'],
    [84, 'wood'],
    [85, 'split'],
    [87, 'ripe'],
    [88, 'drop'],
    [91, 'drop'],
    [93, 'full'],
    [98, 'shallows-full'],
    [101, 'rope'],
    [104, 'horn'],
    [111, 'planks-light'],
    [112, 'planks-light'],
    [116, 'water'],
    [122, 'crackFar'],
    [127, 'rope'],
    [130, 'planks-full'],
    [131, 'planks-full'],
    [136, 'smallFar'],
    [141, 'wind'],
    [151, 'blade'],
    [152, 'parry'],
    [155, 'bow'],
    [156, 'miss'],
    [159, 'spark'],
    [160, 'clang'],
    [164, 'empty'],
    [176, 'rise'],
    [177, 'hoof'],
    [178, 'miss'],
    [181, 'rail'],
    [184, 'bread'],
    [185, 'eat'],
    [188, 'dry'],
    [190, 'lost'],
    [195, 'nip'],
    [196, 'answer'],
    [197, 'crush'],
    [198, 'heavy'],
    [199, 'fall'],
    [205, 'edge'],
    [206, 'charge'],
    [207, 'seat'],
    [208, 'flare'],
    [210, 'hit'],
    [211, 'win'],
    [221, 'wood'],
    [222, 'wood'],
    [225, 'stone'],
    [229, 'paving-light'],
    [241, 'hand'],
    [247, 'water'],
    [254, 'planks-light'],
    [255, 'planks-light'],
    [262, 'cloth'],
    [276, 'wind'],
    [288, 'far'],
]
export function walk() {
    const score = new PlaceScore()
    const sheet = threeSeconds()
    return Array.from({ length: 300 }, (_, i) => {
        const fighting = i >= 151 && i <= 211
        const events: Note[] = score.beat(where(i), fighting, -1, true)
        for (const [at, id] of journey) {
            if (i === at) {
                events.push(note(id))
            }
        }
        if (i >= 168 && i < 173) {
            events.push(...(sheet[i - 168] ?? []))
        }
        if (i === 195 || i === 197) {
            events.push(...crowd())
        }
        return events
    })
}
