import type { Hud } from './hud.ts'

interface Change {
    ms: number
    steer: number
    brake: number
}

/** One source per finger or key. A release can only cancel its own press. */
export class Controls {
    steer = 0
    brake = 0
    private readonly held = new Map<number | string, string>()
    private readonly changes: Change[] = []
    private current: Change = { ms: 0, steer: 0, brake: 0 }
    private readonly buttons: Map<HTMLButtonElement, string>

    constructor(hud: Hud) {
        this.buttons = new Map([
            [hud.left, 'left'],
            [hud.right, 'right'],
            [hud.brake, 'brake'],
        ])
        for (const [button, name] of this.buttons) {
            button.addEventListener('pointerdown', (e) => {
                e.preventDefault()
                button.setPointerCapture(e.pointerId)
                this.set(e.pointerId, name, e.timeStamp)
            })
            button.addEventListener('pointermove', (e) => {
                if (!this.held.has(e.pointerId)) {
                    return
                }
                const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('button')
                const key = over && this.buttons.get(over)
                this.set(e.pointerId, key ?? '', e.timeStamp)
            })
            const release = (e: PointerEvent): void => this.set(e.pointerId, undefined, e.timeStamp)
            button.addEventListener('pointerup', release)
            button.addEventListener('pointercancel', release)
            button.addEventListener('lostpointercapture', release)
        }
    }

    clear(): void {
        this.held.clear()
        this.changes.length = 0
        this.current = { ms: 0, steer: 0, brake: 0 }
        this.steer = 0
        this.brake = 0
        for (const button of this.buttons.keys()) {
            button.classList.remove('held')
        }
    }

    set(source: string | number, action: string | undefined, ms: number): void {
        if (this.held.get(source) === action) {
            return
        }
        if (action === undefined) {
            this.held.delete(source)
        } else {
            this.held.set(source, action)
        }
        const actions = new Set(this.held.values())
        for (const [button, name] of this.buttons) {
            button.classList.toggle('held', actions.has(name))
        }
        const steer = Number(actions.has('right')) - Number(actions.has('left'))
        const brake = Number(actions.has('brake'))
        this.changes.push({ ms, steer, brake })
    }

    /** Don't steer retroactively through a dropped frame. Keep even a sub-tick tap for one tick. */
    sample(throughMs: number): void {
        let tap = 0
        let brakeTap = 0
        while (this.changes[0] && this.changes[0].ms <= throughMs) {
            const change = this.changes.shift()
            if (change) {
                tap = change.steer || tap
                brakeTap ||= change.brake
                this.current = change
            }
        }
        this.steer = this.current.steer || tap
        this.brake = this.current.brake || brakeTap
    }
}
