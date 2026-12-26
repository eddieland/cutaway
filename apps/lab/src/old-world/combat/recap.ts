import { arms } from './bout.ts'
import type { Bout, Order } from './bout.ts'

// Use the declared weapon. The latch has already changed claws when damage lands.
export function defeat(intent: ReturnType<Bout['preview']>, result: ReturnType<Bout['step']>, action: Order) {
    const { left, right } = intent
    const { a, b, beat } = result
    const attack =
        right.weapon === 'Hoof'
            ? 'The stomp'
            : right.weapon === 'Claw'
              ? 'The nip'
              : right.weapon === 'Crush'
                ? 'The crush'
                : right.weapon === 'Peck'
                  ? right.second
                      ? 'Peck two'
                      : 'Peck one'
                  : b.flare
                    ? 'Flare'
                    : `The ${arms[right.weapon].name}`
    const hit = `${attack} hit for ${b.damage} on beat ${beat}`
    if (a.ringing) {
        return `${hit} as you rang.`
    }
    if (action === 'eat') {
        return `${hit} after you ate to ${left.hp} HP.`
    }
    if (a.flare && !a.damage) {
        return `${hit} as Flare missed.`
    }
    if (!left.tile && right.beast) {
        return `${hit} at the rail.`
    }
    if (a.contact === 'Clang') {
        return `${hit} as your blow bounced off.`
    }
    if (right.beast && a.damage && a.damage < right.hp) {
        return `${attack} hit on beat ${beat}. Your blow left it at ${right.hp - a.damage}.`
    }
    if (left.due > beat) {
        return `${attack} hit on beat ${beat}. Your swing was due on ${left.due}.`
    }
    return `${hit}. You had ${left.hp} health.`
}
