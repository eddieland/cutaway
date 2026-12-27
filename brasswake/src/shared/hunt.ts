import { tickMs } from '../clock.ts'
import { bout } from '../combat/bout.ts'

export { tickMs as beatMs }
export const policies = ['receipt', 'clock', 'reserve'] as const
export type Policy = (typeof policies)[number]
export type Action = 'hunt' | 'answer' | 'back' | 'eat' | 'flare'
export const actions: Action[] = ['hunt', 'answer', 'back', 'eat', 'flare']

// A lost segment holds up the ordered stream through one retransmission.
// Use the same two draws even on the clean line so comparisons stay paired.
export function transit(random: () => number, delayMs: number, rough: boolean) {
    const jitter = Math.round((random() * 2 - 1) * 30)
    const retry = random() < 0.02 ? 250 : 0
    return rough ? Math.max(0, delayMs + jitter + retry) : delayMs
}

// A clock client reveals a previously announced tell on its estimate of the last tick.
export function cueMs(policy: Policy, due: number, receivedMs: number) {
    return policy === 'clock' ? Math.max(receivedMs, (due - 1) * tickMs) : receivedMs
}

export class Hunt {
    readonly game
    readonly orders = new Map<number, Action>()
    beat: number
    started = false
    last: ReturnType<typeof this.game.step> | undefined

    constructor(seed: number, beat = 0) {
        this.game = bout('Blade', 'Pure', 'Kiln ram', seed)
        this.beat = beat
    }

    get ended() {
        return !this.game.left.hp || !this.game.right.hp
    }

    tell(policy: Policy) {
        const left = this.game.right.due - this.game.beat
        return this.started && !this.ended && left > 0 && left <= (policy === 'receipt' ? 1 : 2) ? this.beat + left : 0
    }

    // The caller passes the connection's own lane. No client clock, fighter, damage or roll on the wire.
    submit(action: Action, at: number, policy: Policy) {
        if (!Number.isSafeInteger(at) || !actions.includes(action)) {
            return 'Invalid'
        }
        if (at <= this.beat) {
            return 'Late'
        }
        if (this.ended || this.started === (action === 'hunt')) {
            return 'No target'
        }
        if (at > this.beat + 1 && !(policy === 'reserve' && action === 'answer' && this.tell(policy) === at)) {
            return 'Too early'
        }
        if (this.orders.has(at)) {
            return 'Already ordered'
        }
        this.orders.set(at, action)
        return 'Queued'
    }

    tick() {
        this.beat++
        const order = this.orders.get(this.beat)
        this.orders.delete(this.beat)
        if (order === 'hunt') {
            this.started = true
        }
        if (this.started && !this.ended) {
            this.last = this.game.step(order && order !== 'hunt' ? order : 'wait', 'wait')
        }
        return order
    }
}
