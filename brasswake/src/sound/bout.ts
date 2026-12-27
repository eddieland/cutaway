import { flareCharge, rollHealth } from '../combat/bout.ts'
import type { Blow, Bout, Fighter, Order } from '../combat/bout.ts'
import { note } from './mix.ts'
import type { Note } from './mix.ts'
import type { Cue } from './voices.ts'

const tells: Record<Fighter['weapon'], Cue> = {
    Blade: 'blade',
    Bow: 'bow',
    Spark: 'spark',
    Peck: 'rook',
    Hoof: 'hoof',
    Claw: 'nip',
    Crush: 'crush',
}

function impact(events: Note[], blow: Blow, mine: boolean) {
    const at = mine ? 0 : 0.061
    if (blow.ringing) {
        events.push(note(blow.first ? 'answer' : 'empty', 'ready', at, mine ? 1 : 0.77, mine ? 1 : 0.75))
    }
    if (!blow.contact || blow.contact === 'Hush') {
        return
    }
    const hit = mine ? 'hit' : 'hurt'
    const miss = blow.contact === 'Parry' ? 'parry' : blow.contact === 'Clang' ? 'clang' : 'miss'
    events.push(note(blow.damage ? hit : miss, 'contact', at + (blow.ringing ? 0.032 : 0), 1, mine ? 1 : 0.83))
    if (blow.damage >= 10) {
        events.push(note('heavy', 'contact', at + 0.015, 0.67))
    }
    if (blow.flare) {
        events.push(note('flare', 'contact', at + 0.046))
    }
}

export type Exchange = ReturnType<Bout['step']>

// Called at engagement and once per resolution. Only the public windup can speak for the NEXT tick.
// A different movement or a change of order can still take a fighter out of reach.
export function fightBeat(game: Bout, result?: Exchange, plan: Order = 'wait', ate = false, dry = false, target = 28) {
    const { left: a, right: b, beat } = game
    const events = [note('pulse', 'ground')]
    if (result) {
        impact(events, result.a, true)
        impact(events, result.b, false)
        if (result.shot) {
            events.push(note('rail', 'contact', 0.086, 0.71))
        }
        if (ate) {
            events.push(note('eat'))
        }
    }
    if (!a.hp || !b.hp || dry) {
        const missed = game.guest && b.max - game.points < target
        const end = a.hp ? (b.hp ? 'dry' : missed ? 'lost' : 'win') : 'fall'
        events.push(note(end, 'warning', 0.193))
        return events
    }
    const intent = game.preview('wait', plan)
    const threat = intent.b.attempt || intent.b.first
    if (threat) {
        const id = b.second ? 'second' : tells[intent.right.weapon]
        events.push(note(id, 'warning', 0.113))
        if (a.bells && !a.muted && a.weapon === a.home && game.preview('answer', plan).a.first) {
            events.push(note('ready', 'ready', 0.306, 1.3))
        }
        if (!a.tile) {
            events.push(note('edge', 'ready', 0.26))
        }
    } else if (b.weapon === 'Hoof' && b.due - beat === 2) {
        events.push(note('rise', 'warning', 0.113))
    }
    if (a.charge === flareCharge && !a.armed) {
        events.push(note('charge', 'ready', 0.205))
    }
    if (a.food && a.max - a.hp >= rollHealth) {
        events.push(note('bread', 'ready', 0.237))
    }
    return events
}
