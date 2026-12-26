import { dice } from '../mesh.ts'
import { beatMs, transit } from './hunt.ts'
import type { Action, Policy } from './hunt.ts'
import { World } from './world.ts'

interface Event {
    at: number
    deliver: () => void
}

export interface Pane {
    show: (frame: DataView, now: number) => void
    reply: (action: Action, at: number, result: string) => void
}

// A virtual clock shared with the browser's animation timestamps. Process events at
// their arrival times even when the browser skips a frame. Each direction is FIFO.
export class Yard {
    readonly world
    readonly panes
    readonly queue: Event[] = []
    readonly random = dice(701)
    delay = 200
    rough = true
    now = 0
    up = 0
    down = 0

    constructor(policy: Policy, panes: Pane[]) {
        this.world = new World(policy, 12)
        this.panes = panes
        for (const [index] of panes.entries()) {
            this.world.join(index + 1, false)
        }
        this.world.frames((id, frame) => panes[id - 1]?.show(frame, 0))
    }

    private send(id: number, direction: 'up' | 'down', deliver: () => void) {
        if (id === 1) {
            deliver()
            return
        }
        const at = Math.max(this[direction], this.now + transit(this.random, this.delay, this.rough))
        this[direction] = at
        this.queue.push({ at, deliver })
        this.queue.sort((a, b) => a.at - b.at)
    }

    click(id: number, action: Action, at: number) {
        this.send(id, 'up', () => {
            const beat = action === 'hunt' ? this.world.beat + 1 : at
            const result = this.world.order(id, 1, beat, action)
            this.send(id, 'down', () => this.panes[id - 1]?.reply(action, beat, result))
        })
    }

    advance(to: number) {
        for (;;) {
            const next = (this.world.beat + 1) * beatMs
            const event = this.queue[0]
            if (next <= to && (!event || next <= event.at)) {
                this.now = next
                this.world.tick()
                this.world.frames((id, frame) => {
                    this.send(id, 'down', () => this.panes[id - 1]?.show(frame, this.now))
                })
            } else if (event && event.at <= to) {
                this.now = event.at
                this.queue.shift()
                event.deliver()
            } else {
                this.now = to
                return
            }
        }
    }
}
