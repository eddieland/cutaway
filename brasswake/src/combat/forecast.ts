import { arms, skill, until } from './bout.ts'
import type { Bout } from './bout.ts'

type Preview = ReturnType<Bout['preview']>

// Both decks count from the positions and recovery after the queued move.
export function forecast(intent: Preview, beat: number) {
    const left = intent.a.first || intent.a.attempt ? 1 : 1 + until(intent.left, intent.right, beat + 1)
    const right = intent.b.first || intent.b.attempt ? 1 : 1 + until(intent.right, intent.left, beat + 1)
    return { left, right, warning: warningFor(intent, beat) || (left === 1 ? 'Your swing next' : '') }
}

function warningFor(intent: Preview, beat: number) {
    const { right: b, left: a } = intent
    const alert = a.hp <= arms[b.weapon].low + arms[b.weapon].spread - 1 + Math.floor(skill(b) / 10) + (b.armed ? 5 : 0)
    if (intent.a.first) {
        return intent.b.first ? 'Bells clash · Both hit' : 'You go first · Risk a sure hit'
    }
    if (intent.b.attempt && !intent.b.inside) {
        return 'Clear of the strike'
    }
    if (intent.b.first || intent.b.attempt) {
        let danger = intent.b.first ? 'Answer' : b.armed ? 'Flare' : arms[b.weapon].name
        if (b.weapon === 'Peck') {
            danger = b.second ? 'Second peck' : 'First peck'
        }
        if (b.weapon === 'Claw') {
            danger = 'Small claw'
        }
        if (b.weapon === 'Crush') {
            danger = 'Crush'
        }
        if (b.weapon === 'Hoof') {
            danger = 'Stomp'
        }
        return alert ? `Lethal · ${danger}!` : `${danger} next!`
    }
    if (b.home === 'Claw') {
        if (b.weapon === 'Crush') {
            return 'Big claw rising'
        }
        return b.openUntil > beat ? 'Shell pinned open' : 'Shell shut · Flare pierces'
    }
    if (b.home === 'Hoof' && b.due - beat === 2) {
        return 'Hooves rising · 2 ticks'
    }
    return ''
}
