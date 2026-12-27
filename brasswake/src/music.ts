import { bagSize } from './bag/carry.ts'
import { beatSec } from './clock.ts'
import { river } from './land.ts'
import type { Game } from './life.ts'
import { note } from './sound/mix.ts'
import { Output } from './sound/output.ts'
import type { Place } from './sound/place.ts'
import type { Ground } from './sound/steps.ts'
import { step } from './sound/voices.ts'

type State = Game['state']
function surface(state: State): Ground {
    const { x, z } = state.hero
    const bank = Math.abs(z - river(x))
    if (bank < 4) {
        return Math.abs(x) <= 2 ? 'planks' : 'shallows'
    }
    if (state.area === 0 && Math.abs(x) + Math.abs(z) < 12) {
        return 'paving'
    }
    if (state.area === 4 || state.area === 1) {
        return 'gravel'
    }
    return Math.min(Math.abs(x), Math.abs(z)) <= 2 || state.area === 2 ? 'earth' : 'grass'
}
function location(state: State, hour: number): Place {
    const { x, z } = state.hero
    if (Math.abs(z - river(x)) < 7 || state.area === 3) {
        return 'river'
    }
    if (Math.hypot(x + 4, z - 7) < 2.5) {
        return 'yard'
    }
    if (x < -12 || state.area !== 0) {
        return 'road'
    }
    return hour >= 17 && hour < 20 ? 'dusk' : hour >= 20 || hour < 6 ? 'night' : 'noon'
}
export function music(state: State) {
    const out = new Output()
    let last = -1
    function sound(name: string) {
        if (name === 'step') {
            const count = state.pack.places()
            if (state.pack.shoulder) {
                const low = state.lastStep % 2 === 0
                out.send([
                    note('wood', 'ground', 0.083, low ? 0.41 : 0.27, low ? 0.64 : 0.79),
                    note('wood', 'ground', 0.155, 0.18, low ? 1.12 : 1.27),
                ])
                if (state.lastStep % 5 === 1) out.send([note('rope', 'ground', 0.1, 0.23, 1.23)])
            }
            out.send([note(step(surface(state), state.pack.shoulder || count >= bagSize), 'ground', 0, 0.82, state.lastStep % 2 ? 1 : 0.92)])
        } else if (name === 'peg' || name === 'rung') {
            out.send([note('wood', 'contact', 0, 0.75, name === 'peg' ? 0.81 : 1.14),
                note('rope', 'ground', 0.07, 0.32, 1.67)])
        } else if (name === 'lift' || name === 'lower') {
            out.send([note('rope', 'contact', 0, 0.79, name === 'lift' ? 1 : 0.74),
                note('wood', 'contact', 0.17, 1, 0.64), note('wood', 'contact', 0.28, 0.61, 0.98)])
        } else if (name === 'pulley') {
            out.send([note('rope', 'ground', 0, 0.51, 1.4), note('rope', 'ground', 0.28, 0.42, 1.67)])
        } else if (name === 'lamp') {
            out.send([note('stone'), note('split', 'contact', 0.09, 0.53, 1.23),
                note('cast', 'ready', 0.27, 0.72), note('small', 'ready', 0.69, 0.49)])
        } else if (name === 'echo') {
            out.send([note('low', 'ready'), note('high', 'ready', 0.28)])
        } else if (name === 'nip') {
            out.send([note('nip', 'warning')])
        } else if (name === 'rail' || name === 'split' || name === 'ring') {
            out.send([note(name === 'ring' ? 'small' : name)])
        } else if (name === 'axe') {
            out.send([note(state.tool === 1 ? 'wood' : 'stone')])
        } else {
            out.send([note(name === 'horn' ? 'horn' : 'water')])
        }
    }
    function update(fighting = false) {
        const tick = Math.floor(state.time / beatSec)
        if (!out.awake || tick === last) {
            return
        }
        last = tick
        const hour = (12 + Math.floor((state.time + state.shift) / 7.5)) % 24
        const place = location(state, hour)
        let traffic = false
        let nearest = 6
        let tool = 0
        for (let i = 0; i < state.count; i++) {
            const person = state.people[i]
            if (person) {
                const dx = person.target.x - state.hero.x
                const dz = person.target.z - state.hero.z
                const d = dx * dx + dz * dz
                if (person.moving && d < 81) {
                    traffic = true
                }
                if (person.tool && d < nearest) {
                    nearest = d
                    tool = person.tool
                }
            }
        }
        out.environment(place, state.time, fighting, hour, traffic)
        if (!fighting && tool && tick % 4 === 0) {
            const id = tool === 1 ? 'wood' : tool === 3 ? 'water' : tool === 4 ? 'parry' : 'stone'
            out.send([note(id, 'crowd', 0, 1 / (1 + nearest * 0.2))])
        }
    }
    function toggle() {
        if (out.awake) {
            out.toggle()
        } else {
            out.wake()
        }
    }
    return { out, unlock: out.wake, toggle, sound, update, enabled: () => out.awake && !out.muted }
}
