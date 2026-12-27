import { bagSize, bundle, shotLimit } from './carry.ts'
import { arms, bout, readyRolls, rollHealth } from '../combat/bout.ts'
import type { Bout, Order } from '../combat/bout.ts'

export const stock = { axe: 1, flask: 3, wedge: 1, roll: 8, bow: 1, shafts: shotLimit / bundle, coins: 1, pole: 1 }
export function stocked(k: string): k is keyof typeof stock {
    return Object.hasOwn(stock, k)
}
export type Item = keyof typeof stock | 'wood' | 'sap' | 'scale' | 'ladder'
export type Slot = Item | undefined
export const name: Record<Item, string> = {
    axe: 'Axe',
    flask: 'Empty flask',
    wedge: 'Wedge',
    roll: 'Hearth roll',
    bow: arms.Bow.name,
    shafts: 'Rook shafts',
    coins: 'Coins',
    pole: 'Waxed pole',
    wood: 'Straight wood',
    sap: 'Sap',
    scale: 'Mirror scale',
    ladder: 'Ladder section',
}
export const purpose: Record<Item, string> = {
    axe: 'Cut a tap with an empty flask.',
    flask: 'Holds ten drops. Bring an axe.',
    wedge: 'Pry a second scale loose.',
    roll: `Heal ${rollHealth}. ${readyRolls} ready per bout.`,
    bow: 'Your home weapon. Needs shafts.',
    shafts: `${bundle} per bundle. ${shotLimit} fit together.`,
    coins: 'Pay 40 for a Round escort.',
    pole: 'One shoulder. Leave it for the ladder.',
    wood: 'One length per place.',
    sap: 'Ten drops, enough for one pole.',
    scale: 'A heat shield needs one.',
    ladder: 'Brace it before drawing the bow.',
}
export const held = (item: Item) => item === 'axe' || item === 'bow'
export const long = (item: Item) => item === 'pole' || item === 'ladder'
export type Stage = 'gate' | 'stem' | 'cart' | 'jig' | 'rook' | 'fight' | 'clear' | 'home'
export class Run {
    stage: Stage = 'gate'
    chest = { ...stock }
    bag: Slot[] = Array.from({ length: bagSize })
    hand: Slot
    shoulder: Slot
    ground: Item[] = []
    shots = 0
    wood = 12
    loose = true
    stuck = true
    drew = 0
    trading = false
    hired = false
    fled = false
    fell = false
    game: Bout | undefined
    order: Order = 'wait'
    report = ''
    get free() {
        return this.bag.filter((k) => !k).length
    }
    count(item: Item) {
        return this.bag.filter((k) => k === item).length + Number(this.hand === item) + Number(this.shoulder === item)
    }
    get armed() {
        return Boolean(this.count('bow') && this.count('shafts'))
    }
    get ready() {
        return !this.shoulder && this.count('axe') > 0 && this.count('flask') > 0
    }
    get scale() {
        return this.loose || (this.stuck && Boolean(this.count('wedge')))
    }
    get goals() {
        return Number(Boolean(this.count('sap'))) + Number(Boolean(this.count('scale'))) + this.count('ladder')
    }
    get atGate() {
        return this.stage === 'gate'
    }
    // A destination is optional. A tap takes the first gap and a drag respects the exact empty place.
    put(item: Item, to?: number) {
        const gap = to ?? this.bag.indexOf(undefined)
        if (long(item)) {
            if (this.shoulder) {
                return false
            }
            this.shoulder = item
        } else if (held(item) && !this.hand && to === undefined) {
            this.hand = item
        } else if (gap >= 0 && gap < this.bag.length && !this.bag[gap]) {
            this.bag[gap] = item
        } else {
            return false
        }
        return true
    }
    pack(item: keyof typeof stock, to?: number) {
        if (!this.atGate || !this.chest[item]) {
            return
        }
        if (!(item === 'shafts' && this.shots) && !this.put(item, to)) {
            this.report = 'No room. Tap a packed item to return it.'
            return
        }
        this.chest[item]--
        if (item === 'shafts') {
            this.shots += bundle
        }
        this.report = `${name[item]} · ${purpose[item]}`
    }
    release(from: number | 'hand' | 'shoulder') {
        const item = typeof from === 'number' ? this.bag[from] : this[from]
        if (!item || this.stage === 'fight' || this.stage === 'home') {
            return
        }
        if (typeof from === 'number') {
            this.bag[from] = undefined
        } else {
            this[from] = undefined
        }
        if (this.atGate && stocked(item)) {
            this.chest[item] += item === 'shafts' ? this.shots / bundle : 1
            if (item === 'shafts') {
                this.shots = 0
            }
            this.report = `Returned ${name[item]} to the chest.`
        } else {
            this.ground.push(item)
            this.report = `${name[item]} left here. Take it back before leaving.`
        }
    }
    equip(i: number) {
        const item = this.bag[i]
        if (item && held(item)) {
            this.bag[i] = this.hand
            this.hand = item
        }
    }
    exchange(index: number) {
        if (this.stage !== 'cart' || !this.scale || !this.bag[index]) {
            return
        }
        // Keep the wedge through the lift, even if it's the thing we're trading out.
        const old = this.bag[index]
        if (old === 'wedge' && !this.loose) {
            this.stuck = false
            this.trading = false
            this.release(index)
            this.bag[index] = 'scale'
            this.report = 'You left your wedge under the rim.'
        } else {
            this.release(index)
            this.gather('scale', index)
        }
    }
    gather(item: Item, to?: number) {
        if (this.stage === 'stem' && item === 'sap' && this.ready) {
            this.bag[this.bag.indexOf('flask')] = 'sap'
            this.drew++
            this.report = 'Ten drops in the same flask.'
        } else if (this.stage === 'cart' && item === 'wood') {
            const n = Math.min(this.wood, this.free)
            for (let i = 0; i < n; i++) {
                this.put('wood', i === 0 && to !== undefined && !this.bag[to] ? to : undefined)
            }
            this.wood -= n
            this.report = n
                ? `Loaded ${n} lengths. Tap a thing to leave it here.`
                : 'Full. Tap a thing to leave it here.'
        } else if (this.stage === 'cart' && item === 'scale' && this.scale) {
            if (!this.put('scale', to)) {
                this.trading = true
                this.report = 'Tap what to leave for the scale, or drag the scale over it.'
                return
            }
            this.trading = false
            if (this.loose) {
                this.loose = false
            } else {
                this.stuck = false
            }
            this.report =
                this.stuck && this.count('wedge') ? 'One more under the rim. Use your wedge.' : 'Mirror scale packed.'
        } else if (this.stage === 'jig' && item === 'ladder' && !this.count('ladder')) {
            if (this.shoulder) {
                this.release('shoulder')
            }
            this.shoulder = 'ladder'
            this.report = 'On your shoulder. The bow needs both hands.'
        }
    }
    travel(stage: Stage) {
        if (this.ground.includes('shafts')) {
            this.shots = 0
        }
        this.trading = false
        this.stage = stage
        this.ground = []
        this.report = ''
    }
    start() {
        if (!this.armed) {
            return
        }
        this.equip(this.bag.indexOf('bow'))
        this.game = bout('Bow', 'Pure', 'Malt rook', 298)
        this.game.left.food = Math.min(readyRolls, this.count('roll'))
        this.travel('fight')
    }
    beat() {
        const g = this.game
        if (this.stage !== 'fight' || !g) {
            return
        }
        const a = g.left
        const before = a.food
        const result = g.step(this.order, 'wait')
        this.order = 'wait'
        if (a.food < before) {
            this.bag[this.bag.indexOf('roll')] = undefined
        }
        this.shots -= a.used.Bow - this.used
        this.used = a.used.Bow
        if (!this.shots) {
            this.bag[this.bag.indexOf('shafts')] = undefined
        }
        const own = result.a
        this.report = own.first
            ? 'Answer!'
            : own.ringing
              ? 'The bell rings wide.'
              : before > a.food
                ? 'Ate a roll.'
                : ''
        if (own.damage) {
            this.report += ` Hit for ${own.damage}.`
        } else if (own.attempt) {
            this.report += ' Miss.'
        }
        if (result.b.damage) {
            this.report += ` Peck for ${result.b.damage}.`
        }
        if (!a.hp) {
            this.fell = true
            this.bag = this.bag.map((k) => (k === 'sap' ? 'flask' : k === 'wood' || k === 'scale' ? undefined : k))
            if (this.shoulder === 'ladder') {
                this.shoulder = undefined
            }
            this.travel('home')
        } else if (!g.right.hp) {
            this.travel('clear')
        } else if (!this.shots) {
            this.flee()
        }
        return result
    }
    used = 0
    flee() {
        this.fled = true
        if (this.shoulder) {
            this.shoulder = undefined
        }
        this.travel('clear')
    }
    hire() {
        if (!this.count('coins')) {
            return
        }
        this.hired = true
        this.bag[this.bag.indexOf('coins')] = undefined
        this.travel('clear')
    }
}
