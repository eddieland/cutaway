import { beatSec } from '../clock.ts'
// One flask seals one pole. The bench accepts the very same sap from either stem.
export const capacity = 10
export { beatSec as beat }
export const stemTime = 5.4
const lengths = [6, 7, 5, 6, 5, 7]
const grain = [true, false, true, true, false, false, true, false, false, true, true]

export class Flask {
    sap = 0
    drawn = 0
    cuts = 0
    eyes = 0
    taken = 0
    high = false
    caught = 0
    get soft() {
        return grain[this.cuts % grain.length] ?? false
    }
    get end() {
        return (lengths[this.cuts % lengths.length] ?? 6) * beatSec
    }
    get ripe() {
        return this.end - (this.drawn >= 10 ? 3 : 2) * beatSec
    }
    get full() {
        return this.sap === capacity
    }
    strike() {
        if (this.high !== this.soft) {
            this.stir()
        }
    }
    stir() {
        this.eyes = Math.min(3, this.eyes + 1)
    }
    catchDrop(late: boolean) {
        if (this.caught) {
            return
        }
        this.caught = late ? 2 : 1
        if (late) {
            this.stir()
        } else if (this.high === this.soft && this.eyes < 3) {
            this.eyes = Math.max(0, this.eyes - 1)
        }
    }
    pour(active: boolean) {
        const drops = active ? this.caught || 1 : 1
        this.drawn += drops
        const stolen = active && drops === 2 && this.eyes === 3 ? 1 : 0
        this.taken += stolen
        this.sap = Math.min(capacity, this.sap + drops - stolen)
        if (active) {
            this.cuts++
            this.caught = 0
        }
        return drops - stolen
    }
}
