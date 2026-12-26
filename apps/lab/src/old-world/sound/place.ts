import { dice } from '../mesh.ts'
import { note } from './mix.ts'
import type { Note } from './mix.ts'
import type { Cue } from './voices.ts'

export const places = {
    noon: 'Bellwick · noon',
    dusk: 'Bellwick · dusk',
    night: 'Bellwick · night',
    road: 'West road',
    river: 'Riverbank',
    yard: 'The yard',
    island: 'First island',
}
export type Place = keyof typeof places

// The tower's A, fifth, fourth and minor third. Work phrases move between these pitches,
// sometimes with an answering strike. A seeded stream advances through rests and across borders.
const keys = [1, 1.5, 4 / 3, 1.2, 0.75]
// A work tool has its own resonant pitch. Bring its strongest mode into the tower's scale.
const tune: Partial<Record<Cue, number>> = {
    wood: 165 / 175,
    stone: 440 / 466,
    clang: 880 / 816,
    low: (440 * 4) / 3 / 587,
    drop: 660 / 669,
}
const air: Record<Place, Cue[]> = {
    noon: ['cloth', 'wood', 'stone', 'cloth'],
    dusk: ['water', 'cloth', 'wind'],
    night: ['wind', 'wind', 'cloth'],
    road: ['wind', 'earth-full', 'cloth', 'rope'],
    river: ['water', 'water', 'rope', 'water'],
    yard: ['paving-light', 'cloth', 'paving-full', 'wood'],
    island: ['rope', 'water', 'cloth', 'water', 'wind'],
}
const trades: Record<Place, Cue[]> = {
    noon: ['wood', 'stone', 'small', 'stone'],
    dusk: ['smallFar', 'crackFar', 'small'],
    night: ['crackFar', 'far'],
    road: ['wood', 'rope', 'wood'],
    river: ['stone', 'drop', 'low'],
    yard: ['wood', 'clang', 'wood'],
    island: ['wood', 'smallFar', 'rope'],
}
function choose<T>(items: T[], n: number) {
    const item = items[Math.floor(n * items.length)]
    if (item === undefined) {
        throw new Error('Empty phrase')
    }
    return item
}
export class PlaceScore {
    private random: () => number
    private prior: Place | undefined
    private breeze = 0
    private work = 0
    private echo = 0
    private traffic = 0
    private near = 0
    private repeat: Cue = 'wood'
    private tuning = 1
    private watch = 0
    private hour = -1
    constructor(seed = 3718) {
        this.random = dice(seed)
    }
    beat(place: Place, fighting = false, hour = -1, traffic = false) {
        const events: Note[] = []
        const entering = this.prior !== place
        const rand = this.random
        const dusk = place === 'dusk'
        const changes = hour !== this.hour && hour % 6 === 0
        this.hour = hour
        this.prior = place
        if (entering) {
            this.breeze = this.watch = this.echo = this.near = 0
            this.traffic = 2
            this.work = dusk ? 4 : 2
        }
        const music = (id: Cue, gain: number, pitch = 1) => {
            if (!fighting || id === 'wood' || id === 'stone' || id === 'rope') {
                events.push(note(id, 'music', 0, gain * (fighting ? 0.26 : 1), pitch * (tune[id] ?? 1)))
            }
        }
        if (changes || this.watch-- <= 0) {
            this.watch = 78 + Math.floor(rand() * 42)
            if (place === 'noon' || dusk || place === 'night') {
                music(place === 'night' ? 'far' : 'cast', dusk ? 0.95 : 0.69)
                if (dusk) {
                    this.work = 4
                }
            } else if (place !== 'yard') {
                music('far', 0.54)
            }
        }
        if (this.breeze-- <= 0) {
            const wind = entering ? (air[place][0] ?? 'wind') : choose(air[place], rand())
            music(wind, 0.47 + rand() * 0.34, 0.89 + rand() * 0.21)
            this.breeze = (wind === 'wind' ? 10 : 5) + Math.floor(rand() * (place === 'night' ? 19 : 9))
        }
        if (this.echo && --this.echo === 0) {
            music(this.repeat, 0.27 + rand() * 0.14, this.tuning)
        }
        if (--this.work === 0) {
            const opening = dusk && this.watch > 70 && this.repeat !== 'smallFar'
            const tool = opening ? 'smallFar' : choose(trades[place], rand())
            this.tuning = opening ? 1 : choose(keys, rand())
            music(tool, dusk ? 0.63 : 0.45, this.tuning)
            this.repeat = tool
            this.echo = rand() < 0.6 && place !== 'night' ? 1 + Math.floor(rand() * 3) : 0
            this.work = (place === 'night' ? 31 : 12) + Math.floor(rand() * 24)
        }
        if (place === 'road' && !fighting) {
            if (--this.traffic <= 0 && traffic) {
                events.push(note('train', 'ground'))
                this.near = 3
                this.traffic = 28 + Math.floor(rand() * 49)
            } else if (this.near && --this.near === 0) {
                events.push(note('harness', 'ground'))
            }
        }
        return events
    }
}
