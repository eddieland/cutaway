import { bagSize, bundle, shotLimit } from '../bag/carry.ts'
import { arms, bout, health, readyRolls, rollHealth } from '../combat/bout.ts'
import type { Bout, Build, Style, Order } from '../combat/bout.ts'
import { capacity, Flask, stemTime } from '../skills/cut.ts'
import type { Beast } from './shore.ts'

export type Good = 'roll' | 'wood' | 'sheaf' | 'scale' | 'shafts' | 'coins' | 'chips' | 'axe' | 'flask'
export type Job = 'stem' | 'cap' | 'bake' | 'bind' | 'wax' | 'cut' | 'reap'
export const duration = { stem: stemTime, cap: 0, bake: 30, bind: 30, wax: 3.6, cut: 12, reap: 12 }
export const lotLimit: Record<Job, number> = { stem: capacity, cap: 1, bake: 1, bind: 2, wax: 1, cut: 5, reap: 5 }
export const prices = { roll: 7, shafts: 3, chips: 3 }
export const goods: Good[] = ['axe', 'flask', 'coins', 'roll', 'shafts', 'chips', 'wood', 'sheaf', 'scale']
export const bids = {
    wood: { units: 4, pay: 8 },
    roll: { units: 5, pay: 30 },
    shafts: { units: bundle, pay: 12 },
    scale: { units: 1, pay: 24 },
}
export type Bid = keyof typeof bids
export const orders: Bid[] = ['wood', 'roll', 'shafts', 'scale']
export const seeds: Record<Beast, number> = { 'Malt rook': 298, 'Kiln ram': 121, 'Prize bout': 106, 'Fen latch': 42 }
export type Result = ReturnType<Bout['step']>
export class Passage {
    stock: Record<Good, number> = {
        axe: 1,
        flask: 1,
        coins: 1,
        roll: 2,
        shafts: shotLimit,
        chips: shotLimit,
        wood: 0,
        sheaf: 0,
        scale: 0,
    }
    sold = { wood: false, roll: false, shafts: false, scale: false }
    // A promised seat replaces the corresponding sale at Nell's. Each coat boards only once.
    shared = false
    wager = false
    miller = false
    ranger = false
    // A packet can hold both provisions and freight. Spend personal goods first in a fight.
    loose = { roll: 0, shafts: 0 }
    marks = { Cutting: 0, Baking: 0, Binding: 0 }
    flask = new Flask()
    cart = 12
    installed = false
    pole = false
    brass = false
    job: Job | undefined
    remaining = 0
    lots = 0
    style: Style = 'Blade'
    build: Build = 'Pure'
    hurt = 0
    wear = 0
    game: Bout | undefined
    foe: Beast = 'Malt rook'
    order: Order = 'wait'
    last: Result | undefined
    verdict = ''
    message = ''
    poles = 0
    visits = 0
    get max() {
        return health(this.build)
    }
    get health() {
        return Math.max(1, this.max - this.hurt)
    }
    get free() {
        let n = bagSize
        for (const k of goods) {
            const q = this.stock[k]
            n -= k === 'coins' ? Number(q > 0) : k === 'shafts' || k === 'chips' ? Math.ceil(q / shotLimit) : q
        }
        return n
    }
    booked(k: Bid) {
        return this.sold[k] || (k === 'roll' && this.miller) || (k === 'shafts' && this.ranger)
    }
    get passengers() {
        return Number(this.booked('roll')) + Number(this.booked('shafts')) + Number(this.sold.scale)
    }
    get target() {
        return this.wager ? 34 : 28
    }
    // Quote exactly the work that can start with the supplies and space here.
    lotCount(job: Job) {
        if (job === 'cut' || job === 'reap') return Math.min(lotLimit[job], this.free)
        if (job === 'bind') return Math.min(lotLimit.bind, this.stock.wood)
        if (job === 'stem') return capacity - this.flask.sap
        return lotLimit[job]
    }
    lotTime(job: Job, share = false) {
        if (job === 'wax' && share) return duration.wax / 2
        return job === 'cap' ? this.flask.end : duration[job]
    }
    get total() {
        return this.job ? this.lotTime(this.job, this.shared) : 0
    }
    load() {
        const n = Math.min(this.cart, this.free)
        this.cart -= n
        this.stock.wood += n
        return this.free
            ? `Took ${n} straight wood.`
            : this.sold.wood
              ? 'Bag full. Bind or leave some wood.'
              : `Bag full. Nell buys ${bids.wood.units} lengths.`
    }
    sell(k: Bid) {
        const b = bids[k]
        if (this.booked(k) || this.stock[k] < b.units) {
            return 'Order closed or short.'
        }
        if (!this.stock.coins && !this.free && k === 'shafts') {
            const n = this.stock.shafts
            if (Math.ceil(n / shotLimit) === Math.ceil((n - b.units) / shotLimit)) {
                return 'Make room for the coins first.'
            }
        }
        if (k === 'roll' || k === 'shafts') {
            this.loose[k] = Math.max(0, this.loose[k] - b.units)
        }
        this.stock[k] -= b.units
        this.stock.coins += b.pay
        this.sold[k] = true
        if (k === 'wood') {
            return this.stock.wood ? `+${b.pay} coins. Wood left for the flagpole.` : `+${b.pay} coins for the ferry trip.`
        }
        const rider = k === 'roll' ? 'Miller' : k === 'shafts' ? 'Ranger' : 'Diver'
        return `${rider} booked · +${b.pay} coins`
    }
    buy(k: keyof typeof prices) {
        const cost = prices[k]
        if (this.stock.coins < cost) {
            return 'Short of coins.'
        }
        const room = this.free + Number(this.stock.coins === cost)
        if (!room && (k === 'roll' || this.stock[k] % shotLimit === 0)) {
            return 'Bag full.'
        }
        this.stock.coins -= cost
        this.stock[k]++
        return `Paid ${cost} coins.`
    }
    eat() {
        if (!this.hurt || !this.stock.roll) {
            return 'Save the roll.'
        }
        this.spend('roll', 1)
        this.hurt = Math.max(0, this.hurt - rollHealth)
        return 'Warm inside.'
    }
    spend(k: 'roll' | 'shafts', count: number) {
        this.stock[k] -= count
        this.loose[k] = Math.min(this.loose[k], this.stock[k])
    }
    check(job: Job, share = false) {
        if (this.pole) {
            return 'Set the pole down for two-handed work.'
        }
        const { wood, sheaf } = this.stock
        if (job === 'wax') {
            if (share && (!this.stock.roll || this.booked('roll'))) {
                return 'The miller needs a roll and an open seat.'
            }
            if (!wood) {
                return 'Take straight wood from the cart.'
            }
            if (!this.flask.full) {
                return 'Fill the flask at either stem.'
            }
        }
        if ((job === 'stem' || job === 'cap') && this.flask.full) {
            return 'Flask full. Wax wood at the bench.'
        }
        if (job === 'bind' && !wood) {
            return 'Bring straight wood to the jig.'
        }
        if (job === 'bake' && !sheaf) {
            return 'Cut a sheaf in the field.'
        }
        if (job === 'bake' && this.free < bids.roll.units - 1) {
            return `${bids.roll.units} rolls need ${bids.roll.units - 1} more empty places.`
        }
        // Binding always fits. The wood frees the one place a new packet might need.
        if ((job === 'cut' || job === 'reap') && !this.free) {
            return 'Bag full. Sell or leave something.'
        }
        return ''
    }
    start(job: Job, high = false, share = false, single = false) {
        const block = this.check(job, share)
        if (block) {
            return block
        }
        this.shared = job === 'wax' && share
        this.job = job
        // Space and supplies can change while work runs. Check them as each lot settles.
        this.lots = single ? 1 : lotLimit[job]
        this.remaining = this.total
        if (job === 'cap') {
            this.flask.caught = 0
            this.flask.high = high
            this.flask.strike()
        }
        return ''
    }
    // A stop cancels just the unfinished conversion. No input or place was spent on it.
    finishLot() {
        const j = this.job
        if (!j) {
            return ''
        }
        const block = this.check(j, this.shared)
        if (block) {
            this.job = undefined
            return block
        }
        const f = this.flask
        let note: string
        if (j === 'cap' || j === 'stem') {
            const stolen = f.taken
            const before = f.drawn
            f.pour(j === 'cap')
            if (Math.floor(before / 10) < Math.floor(f.drawn / 10)) {
                this.marks.Cutting++
            }
            if (f.eyes === 3) {
                f.eyes = 0
            }
            note = f.full
                ? 'Flask full · Make the ferry flagpole.'
                : f.taken > stolen
                  ? 'The rook stole the extra drop.'
                  : `Sap ${f.sap} / 10`
        } else if (j === 'wax') {
            if (this.shared) {
                this.spend('roll', 1)
                this.miller = true
            }
            this.stock.wood--
            f.sap = 0
            this.pole = true
            this.poles++
            if (this.poles % 10 === 0) {
                this.marks.Binding++
            }
            note = this.shared ? 'Miller booked · Take the pole to the wheel.' : 'Pole ready · Fix the ferry wheel.'
        } else if (j === 'bake') {
            this.stock.sheaf--
            this.stock.roll += bids.roll.units
            this.loose.roll += bids.roll.units
            this.marks.Baking++
            note = this.booked('roll') ? `${bids.roll.units} rolls for the journey.` : `${bids.roll.units} rolls · Book the miller at Nell’s.`
        } else if (j === 'bind') {
            this.stock.wood--
            this.stock.shafts += bids.shafts.units
            this.loose.shafts += bids.shafts.units
            this.marks.Binding++
            note = this.booked('shafts') ? `${bids.shafts.units} more bow shots.` : `${bids.shafts.units} shafts · Book the ranger at Nell’s.`
        } else {
            this.stock[j === 'cut' ? 'wood' : 'sheaf']++
            this.marks.Cutting++
            note = j === 'cut' ? 'Straight wood.' : 'A sheaf. The oven is warm.'
        }
        this.lots--
        const stop = this.check(j)
        if (!this.lots || stop) {
            this.job = undefined
        } else {
            this.remaining += this.total
        }
        return stop.startsWith('Bag full') ? stop : note
    }
    fit() {
        if (this.installed) {
            return 'The flag is flying.'
        }
        if (!this.pole && !this.brass) {
            return 'Wax a pole or win the brass.'
        }
        if (this.pole) {
            this.pole = false
        } else {
            this.brass = false
        }
        this.installed = true
        return 'Wheel fixed · The ferry is coming back!'
    }
    get ammunition() {
        return this.style === 'Bow' ? this.stock.shafts : this.style === 'Spark' ? this.stock.chips : Infinity
    }
    engage(foe: Beast, seed = seeds[foe], wager = false) {
        if (!this.ammunition) {
            return `Empty packet. Borrow a ${arms.Blade.name}.`
        }
        this.wager = foe === 'Prize bout' && wager && !this.booked('shafts') && !this.installed && !this.brass
        const g = bout(this.style, this.build, foe, seed)
        g.left.hp = this.health
        g.left.food = Math.min(this.stock.roll, readyRolls)
        this.foe = foe
        this.game = g
        this.last = undefined
        this.order = 'wait'
        this.verdict = ''
        this.message = ''
        return ''
    }
    step() {
        const g = this.game
        if (!g || this.verdict) {
            return
        }
        const a = g.left
        const food = a.food,
            used = a.used[this.style]
        const result = g.step(this.order, 'wait')
        this.last = result
        this.order = 'wait'
        const spent = a.used[this.style] - used
        this.wear += spent
        this.spend('roll', food - a.food)
        if (this.style === 'Bow') {
            this.spend('shafts', spent)
        }
        if (this.style === 'Spark') {
            this.stock.chips -= spent
        }
        this.hurt = a.max - a.hp
        this.message = result.a.first
            ? 'Answer strikes first!'
            : result.a.ringing
              ? 'Bell spent on air.'
              : result.b.contact === 'Short'
                ? 'Out of reach!'
                : result.a.flare
                  ? 'Flare!'
                  : food > a.food
                    ? 'Ate a roll.'
                    : ''
        if (!a.hp) {
            this.verdict = 'Fell'
            this.stock.wood = 0
            this.stock.sheaf = 0
            this.stock.scale = 0
            this.stock.roll -= this.loose.roll
            this.stock.shafts -= this.loose.shafts
            this.loose.roll = 0
            this.loose.shafts = 0
            this.flask.sap = 0
            this.pole = false
            this.hurt = 0
            this.message = 'Loose cargo lost. Kit and seal safe.'
        } else if (!g.right.hp) {
            if (g.guest && 55 - g.points < this.target) {
                this.verdict = this.wager ? 'Missed the wager' : 'mudPie takes the brass'
                this.message = 'No pole won. Change one tick or craft it.'
            } else {
                this.verdict = 'Won'
                if (g.guest) {
                    this.brass = true
                    if (this.wager) {
                        this.ranger = true
                    }
                    this.message = this.wager
                        ? 'Ranger booked · Brass pays for the pole.'
                        : 'Brass pays for a flagpole.'
                } else if (this.foe === 'Fen latch' && !this.sold.scale && !this.stock.scale) {
                    if (this.free) {
                        this.stock.scale++
                        this.message = 'Mirror scale. Nell wants one.'
                    } else {
                        this.message = 'Bag full. Leave room for a scale.'
                    }
                } else {
                    this.message = 'Bells refill. Spent supplies stay spent.'
                }
            }
        } else if (!this.ammunition) {
            this.verdict = 'Out of shots'
            this.message = 'Bind more or borrow the knife.'
        }
    }
}
