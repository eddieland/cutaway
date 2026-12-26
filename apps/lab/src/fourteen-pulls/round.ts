import { Fight } from './fight.ts'
import type { Bay, Crew, Hand } from './fight.ts'

export type Phase =
    | 'start'
    | 'cross'
    | 'ready'
    | 'drop'
    | 'impact'
    | 'drain'
    | 'pin'
    | 'heave'
    | 'wait'
    | 'raise'
    | 'home'
export const warningMs = 500
export const recoilMs = 520

// After the first seven throws there's no slack left in the line. Shorten the approach, preserve the warning.
function pace(visit: number, turn: number) {
    const rush = turn >= 7
    const pressure = [0, 0.12, 0.14, 0.42, 0.34, 0.86, 0.74, 1, 0.87, 0.72, 0.9, 0.55, 0.38, 0][visit - 1] ?? 0
    const periodMs = rush ? 1830 : 3360
    const windowMs = (rush ? 1000 : 1890) - pressure * 220
    return { periodMs, windowMs }
}

export class Round {
    fight: Fight
    phase: Phase = 'start'
    ageMs = 0
    private readyMs = 0
    durationMs = Infinity
    elapsedMs = 0
    previous: Crew = {}
    bay: Bay | undefined
    victim: Hand | undefined
    saved = false
    cut = false
    rope = false
    paused = false
    sound = true

    constructor(seed: number) {
        this.fight = new Fight(seed)
    }

    get progress() {
        return Math.min(1, this.ageMs / this.durationMs)
    }
    private enter(phase: Phase, ms: number) {
        this.phase = phase
        this.ageMs = 0
        this.durationMs = ms
    }

    tap(bay: Bay) {
        if (this.paused) {
            return
        }
        if (this.phase === 'wait') {
            this.enter('raise', 3600)
        } else if (this.phase === 'ready' || this.phase === 'start') {
            if (this.phase === 'start') {
                this.readyMs = this.elapsedMs - 950
            }
            this.bay = bay
            this.enter('drop', warningMs)
        }
    }

    private contact() {
        const { fight, bay } = this
        const wedges = fight.hall.pins.length
        const { stopped, victim } = fight.drop(bay)
        this.victim = victim
        this.rope = fight.play.taut
        this.saved = stopped
        this.cut = fight.hall.pins.length > wedges
        if (fight.over) {
            this.enter('pin', 2000)
        } else {
            this.enter('impact', recoilMs)
        }
    }

    private cross() {
        const f = this.fight
        this.previous = f.drained ? {} : f.play.crew
        f.next()
        this.bay = undefined
        // Charge an early decision to the next approach. There is never a delay between tap and lift.
        const { periodMs } = pace(f.visit, f.turn)
        // Keep a schedule across dropped frames. Never shorten the warning or skip a decision.
        if (f.turn === 0) {
            this.readyMs = this.elapsedMs + periodMs - warningMs - recoilMs
        } else {
            this.readyMs += periodMs
        }
        this.enter('cross', Math.max(180, this.readyMs - this.elapsedMs))
    }

    tick(deltaMs: number) {
        if (this.paused) {
            return
        }
        this.elapsedMs += deltaMs
        this.ageMs += deltaMs
        if (this.ageMs < this.durationMs) {
            return
        }
        const f = this.fight
        switch (this.phase) {
            case 'ready': {
                this.contact()
                break
            }
            case 'drop': {
                this.contact()
                break
            }
            case 'impact': {
                if (f.drained) {
                    this.enter('drain', Math.max(840, this.readyMs + 3370 - this.elapsedMs))
                } else {
                    this.cross()
                }
                break
            }
            case 'drain': {
                this.cross()
                break
            }
            case 'cross': {
                this.enter('ready', Math.max(720, this.readyMs + pace(f.visit, f.turn).windowMs - this.elapsedMs))
                break
            }
            case 'pin': {
                this.enter('heave', 3000)
                break
            }
            case 'heave': {
                this.enter('wait', 4400)
                break
            }
            case 'wait': {
                this.enter('raise', 3600)
                break
            }
            case 'raise': {
                this.enter('home', Infinity)
                break
            }
            case 'start':
            case 'home': {
                break
            }
        }
    }
}
