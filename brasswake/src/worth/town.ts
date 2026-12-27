import { shotLimit } from '../bag/carry.ts'
import { styles } from '../combat/bout.ts'
import type { Build } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import { loads, profiles, sites } from '../skills/loads.ts'
import { goods, shelf } from '../skills/market.ts'
import { ask, bid, empty, lot, source, warehouse } from './stock.ts'
import type { Staple } from './stock.ts'

// Head count, minutes per visit, fraction inclined to back a work or take the punt.
export const people = {
    weekly: [65, 90, 0.35],
    regular: [35, 180, 0.7],
    maker: [45, 80, 0.55],
    fighter: [55, 90, 0.6],
    dealer: [25, 60, 0],
    helper: [35, 60, 0.95],
    keeper: [25, 45, 0],
    raider: [15, 30, 0],
} as const
export const roles = ['weekly', 'regular', 'maker', 'fighter', 'dealer', 'helper', 'keeper', 'raider'] as const
type Role = keyof typeof people
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0)
export const options = ['old', 'punt', 'lights', 'bell', 'together', 'paired', 'orders'] as const
type Plan = (typeof options)[number]
const stages = [1, 3, 5, 7, 8, 9, 10, 11, 12, 13]
const costs = [
    [1, 3, 0],
    [1, 2, 1],
    [2, 0, 2],
    [0, 1, 3],
    [2, 1, 1],
] as const
const shifts = 144
const roadCut = 180
const patron = 900
const passage = 28
const reserve = 120

function visitor(role: Role, id: number, seed: number) {
    const [, minutes, chance] = people[role]
    const maker = role === 'maker'
    const build: Build = maker
        ? 'Round'
        : role === 'fighter' || role === 'weekly'
          ? 'Pure'
          : (profiles[Math.floor(id / 3) % 3] ?? 'Pure')
    const style = maker ? 'Blade' : (styles[id % 3] ?? 'Blade')
    return {
        role,
        id,
        luck: dice(seed),
        hands: dice(seed + 815),
        choice: dice(seed + 14442),
        chance,
        slots: minutes / 5,
        build,
        style,
        product:
            maker || style === 'Blade' ? ('roll' as const) : style === 'Bow' ? ('shaft' as const) : ('chip' as const),
        home: empty(),
        coins: 120,
        wear: 0,
        stage: 0,
        work: 0,
        trips: 0,
        fail: 0,
        idle: 0,
        blocked: 0,
        lots: 0,
        employed: 0,
        ten: -1,
        kit: 0,
        doors: new Array<number>(),
        weapon: false,
        shell: false,
        back: false,
        wait: false,
        boat: 0,
        lights: 0,
        bells: 0,
        gifts: 0,
        circuit: 0,
    }
}
type Visitor = ReturnType<typeof visitor>

export function town(plan: Plan, seed = 17, willingness = 1) {
    const funded = plan === 'orders' || plan === 'paired'
    const loadsPerJob = plan === 'paired' ? 2 : 1
    const enabled = (which: Plan) =>
        plan === which || plan === 'together' || (funded && (which === 'lights' || which === 'bell'))
    const cast: Visitor[] = []
    const schedule = dice(seed)
    const weather = dice(seed + 1151)
    const crew = dice(seed + 417)
    for (const role of roles) {
        for (let i = 0; i < people[role][0]; i++) {
            cast.push(visitor(role, cast.length, Math.floor(schedule() * 2 ** 32)))
        }
    }
    const { book, order, finish } = warehouse()
    const stock = { ...shelf }
    const cart = empty()
    const daily = []
    const ledger = {
        freight: 0,
        fares: 0,
        relief: 0,
        dues: 0,
        loan: 0,
        escort: 0,
        imports: 0,
        sold: 0,
        bought: 0,
        gear: 0,
        punt: 0,
        lights: 0,
        bell: 0,
        dispatch: 0,
    }
    const road = { west: 0, east: 0 }
    // The day crew posts one return order per load or per pair, payable this shift.
    // One public order, paid once on success. Unclaimed coin stays in the co-op.
    const manifest = sites.map(() => 0)
    const jobs = { posted: 0, claimed: 0, empty: 0, repeatFares: 0 }
    let till = 6000
    let wear = 0
    let missed = 0
    let hungry = 0
    let relief = 0
    let active = 0
    let quiet = 0
    const benches = goods.flatMap((g) => Array.from({ length: { roll: 20, shaft: 18, chip: 16, mend: 5 }[g] }, () => g))

    // Stage a whole departure before seeing the result. Release leftovers right here.
    function run(index: number, region: number, who?: Visitor) {
        const style = who?.style ?? styles[index % 3] ?? 'Blade'
        const build = who?.build ?? profiles[Math.floor(index / 3) % 3] ?? 'Pure'
        const sheltered = who?.back ?? false
        const [bread, arrows, fire] = costs[region] ?? [0, 0, 0]
        const cap =
            who !== undefined &&
            region === 0 &&
            who.role !== 'fighter' &&
            (build === 'Pure' || who.trips >= 2) &&
            who.hands() < 0.2
        const shafts = arrows - Number(cap)
        const chips = fire + (sheltered ? 2 : 0)
        const owing = who?.wear ?? wear
        // Hunt rows top out at 14 cuts or a single packet of ammunition.
        if (
            stock.roll < bread + 2 ||
            stock.shaft < shafts + (style === 'Bow' ? shotLimit : 0) ||
            stock.chip < chips + (style === 'Spark' ? shotLimit : 0) ||
            stock.mend < Number(owing >= 46)
        ) {
            if (who) {
                who.blocked++
            } else {
                missed++
            }
            return
        }
        const encounter = sheltered ? 'Malt rook' : (sites[region] ?? 'Kiln ram')
        const rows = loads.get(encounter + build + style)
        const luck = who ? who.luck() : weather()
        const a = rows?.[Math.floor(luck * rows.length)]
        if (!a) {
            throw new Error('Missing hunt')
        }
        const used = owing + a.cut + a.shaft + a.chip
        const load = {
            roll: bread + a.roll,
            shaft: shafts + a.shaft,
            chip: chips + a.chip,
            mend: Math.floor(used / 60),
        }
        let price = 0
        for (const g of goods) {
            for (let i = 0; i < load[g]; i++) {
                price += ask(g, stock[g])
                stock[g]--
            }
            book[g].road += load[g]
        }
        if (!who) {
            wear = used % 60
            const freight = 24 + 36 * a.win
            ledger.freight += freight
            if (a.win) {
                manifest[region] = (manifest[region] ?? 0) + 1
            }
            till += freight
            return
        }
        who.wear = used % 60
        who.trips++
        who.fail += 1 - a.win
        const escort = who.role === 'maker' ? 40 : 0
        const loan = who.weapon ? 0 : 3
        const sponsored = who.coins < price + 4 + loan + escort
        if (funded && who.circuit) {
            if (!sponsored) {
                ledger.bought += price
                ledger.dues += 4
                ledger.escort += escort
                ledger.loan += loan
                who.coins -= price + 4 + loan + escort
                till += price
            }
            if (a.win) {
                manifest[region] = (manifest[region] ?? 0) - loadsPerJob
                jobs.claimed++
                const reward = sponsored ? 18 : 90
                ledger.dispatch += reward
                till -= reward
                who.coins += reward
            }
        } else if (sponsored) {
            relief++
            ledger.relief += price
            const wage = 6 + 12 * a.win
            ledger.fares += wage
            who.coins += wage
        } else {
            const fare = 23 + Math.floor(price * 0.6) + 36 * a.win
            if (who.circuit) {
                jobs.repeatFares += fare
            }
            ledger.fares += fare
            ledger.dues += 4
            ledger.escort += escort
            ledger.loan += loan
            ledger.bought += price
            who.coins += fare - price - 4 - escort - loan
        }
        if (!funded || !who.circuit) {
            till += price
        }
        who.wait = sheltered
        who.back = !a.win
        if (!a.win) {
            return
        }
        // Both ends stay walkable. One installed order at each first use, no second copy on repeat.
        const n = stages[who.stage]
        if (n !== undefined) {
            who.work++
            const lee = build === 'Pure' && who.stage === 7
            if (who.work >= n + (lee ? 2 : 0) && (who.stage > 0 || build === 'Pure' || who.trips >= 3)) {
                const piece = (
                    ['pole', 'ladder', 'jar', 'scale', 'shield', 'flue', 'stove', 'pin', 'bench', 'rime'] as const
                )[who.stage]
                // The vault scale and the moving stair's pin go into the next bill, once.
                if (piece && piece !== 'scale' && piece !== 'pin') {
                    order(piece)
                }
                if (lee) {
                    order('shield', 2)
                    order('casting')
                }
                who.doors.push(who.employed * 5)
                who.stage++
                who.work = 0
                if (who.stage === stages.length) {
                    who.circuit = who.employed * 5
                }
            }
        }
        const punt = who.choice()
        const lamp = who.choice()
        const name = who.choice()
        function wants(person: Visitor, draw: number, priceTag: number) {
            return person.coins >= reserve + priceTag && draw < person.chance * willingness
        }
        if (enabled('punt') && sheltered && !sponsored && wants(who, punt, passage)) {
            who.coins -= passage
            who.wait = false
            ledger.punt += passage
            who.boat++
        }
        if (!who.weapon && who.coins >= 600 + reserve) {
            who.weapon = true
            who.coins -= 600
            till += 600
            ledger.gear += 600
            order(style === 'Blade' ? 'knife' : style === 'Bow' ? 'bow' : 'rod')
        }
        if (who.role !== 'keeper' && !who.shell && build !== 'Round' && who.coins >= 120 + reserve) {
            who.shell = true
            who.coins -= 120
            till += 120
            order('shell')
            ledger.gear += 120
        }
        // A lamp goes on the shorter line. When the lines meet the crew lights the next procession.
        if (enabled('lights') && who.trips % 12 === 0 && wants(who, lamp, roadCut)) {
            if (road.west <= road.east) {
                road.west++
            } else {
                road.east++
            }
            ledger.lights += roadCut
            who.lights++
            who.coins -= roadCut
        }
        if (enabled('bell') && who.bells < Math.min(6, who.stage) && who.trips % 7 === 0 && wants(who, name, patron)) {
            order('shell')
            ledger.bell += patron
            who.coins -= patron
            who.bells++
        }
    }

    function shift(tick: number) {
        // One co-op continuously staffed. Stagger one meal per resident across the calendar day.
        const meals = Math.floor((99 * (tick + 1)) / shifts) - Math.floor((99 * tick) / shifts)
        const fed = Math.min(meals, stock.roll)
        stock.roll -= fed
        book.roll.meals += fed
        hungry += meals - fed
        for (let i = meals - fed; i < 13; i++) {
            if (weather() >= 0.96) {
                continue
            }
            let g: Staple = 'roll'
            const fill = (k: Staple) => (stock[k] + cart[k] * lot[k]) / shelf[k]
            for (const k of goods) {
                if (fill(k) < fill(g)) {
                    g = k
                }
            }
            if (cart[g] >= 24) {
                continue
            }
            let n = 5
            if (g === 'chip' && crew() < 0.2) {
                active += 60
                for (let j = 0; j < 5; j++) {
                    n += Number(crew() < 0.8)
                }
            } else {
                quiet += 60
            }
            cart[g] += n
            book[source[g]].made += n
        }
        for (const job of benches) {
            let g = job
            if (stock[job] > 0.6 * shelf[job]) {
                for (const k of goods) {
                    if (cart[k] && stock[k] / shelf[k] < stock[g] / shelf[g]) {
                        g = k
                    }
                }
            }
            if (weather() < 0.94 && cart[g] && stock[g] + lot[g] <= shelf[g]) {
                cart[g]--
                finish(g, 1)
                quiet += 30
                stock[g] += lot[g]
            }
        }
        manifest.fill(0)
        for (let i = 0; i < 27; i++) {
            if (weather() >= 0.1) {
                run(i, (tick + i) % 5)
            }
        }
        if (funded) {
            jobs.posted += sum(manifest.map((n) => Math.floor(n / loadsPerJob)))
        }
        const winter = Math.floor(Math.max(0, till - 6000) / 3)
        till -= winter
        ledger.imports += winter
    }

    function sell(p: Visitor, g: Staple, floor = 1) {
        while (p.home[g] && stock[g] < shelf[g]) {
            const value = bid(g, stock[g])
            if (value < floor || value > till) {
                break
            }
            const paid = p.role === 'helper' && p.gifts < Math.floor((p.lots * lot[g]) / 2) ? 0 : value
            if (!paid) {
                p.gifts++
            }
            p.home[g]--
            stock[g]++
            till -= paid
            p.coins += paid
            ledger.sold += paid
        }
    }
    function visit(p: Visitor) {
        p.employed++
        if (p.wait) {
            p.wait = false
            return
        }
        if (p.role === 'dealer' || p.role === 'raider') {
            const g = p.role === 'dealer' ? p.product : 'chip'
            if (p.role === 'dealer' || p.employed % 2 === 0) {
                sell(p, g, p.role === 'dealer' ? ask(g, shelf[g]) + 1 : 1)
            }
            if (p.role === 'raider' && p.employed % 2 === 0) {
                return
            }
            while (stock[g] > shelf[g] / 2 && p.home[g] < (g === 'roll' ? 10 : shotLimit)) {
                const cost = ask(g, stock[g])
                if (cost > p.coins || (p.role === 'dealer' && cost > ask(g, shelf[g]))) {
                    break
                }
                stock[g]--
                p.coins -= cost
                p.home[g]++
                till += cost
                ledger.bought += cost
            }
            return
        }
        if (p.role !== 'fighter') {
            const g = p.product
            let batches = p.role === 'maker' ? 3 : 1
            if (g === 'chip' && p.lots >= 12 && p.hands() < 0.2) {
                active += 12
                if (p.hands() < 0.8) {
                    batches++
                }
            } else {
                quiet += 12 * batches
            }
            quiet += 30 * batches
            p.lots += batches
            book[source[g]].made += batches
            finish(g, batches)
            p.home[g] += batches * lot[g]
            sell(p, g)
        }
        if (funded && p.circuit) {
            // Each reservation settles synchronously before another claimant can see it.
            const largest = Math.max(...manifest)
            if (largest < loadsPerJob || till < 90) {
                jobs.empty++
                p.idle++
                return
            }
            run(0, manifest.indexOf(largest), p)
        } else {
            run(0, Math.min(4, Math.floor(p.stage / 2)), p)
        }
    }

    // A real counter quote, unit by unit. No removal and no quote for missing goods.
    function quoteKit() {
        if (stock.roll < 2 || stock.chip < shotLimit || stock.mend < 1) {
            return 0
        }
        let price = ask('roll', stock.roll) + ask('roll', stock.roll - 1) + ask('mend', stock.mend)
        for (let n = 0; n < 12; n++) {
            price += ask('chip', stock.chip - n)
        }
        return price
    }

    for (let day = 1; day <= 60; day++) {
        const slots: Visitor[][] = Array.from({ length: shifts * 2 }, () => [])
        for (const p of cast) {
            const start = Math.floor(schedule() * (slots.length - p.slots + 1))
            if (p.role === 'weekly' && (p.id + day) % 7) {
                continue
            }
            if (day === 1 && p.role === 'regular') {
                order('coat')
            }
            for (let i = 0; i < p.slots; i++) {
                slots[start + i]?.push(p)
            }
        }
        for (const [i, line] of slots.entries()) {
            if (i % 2 === 0) {
                shift((day - 1) * shifts + i / 2)
            }
            for (let j = line.length - 1; j > 0; j--) {
                const k = Math.floor(schedule() * (j + 1))
                const a = line[j]
                const b = line[k]
                if (a && b) {
                    line[j] = b
                    line[k] = a
                }
            }
            for (const p of line) {
                visit(p)
                if (p.employed === 120) {
                    p.ten = p.coins
                    p.kit = quoteKit()
                }
            }
        }
        const purses = cast.map((p) => p.coins).toSorted((a, b) => b - a)
        daily.push({
            day,
            coins: sum(purses),
            top: sum(purses.slice(0, 30)),
            till,
            prices: [...goods.map((g) => (stock[g] ? ask(g, stock[g]) : 0)), 120, 600],
            // Price the next harvested input by the rack proceeds for its finished lot.
            bids: goods.slice(0, 3).map((g) => sum(Array.from({ length: lot[g] }, (_, i) => bid(g, stock[g] + i)))),
        })
    }
    for (const g of goods) {
        book[g].close = stock[g] + cast.reduce((total, p) => total + p.home[g], 0)
        book[source[g]].close += cart[g]
    }
    return { jobs, cast, daily, ledger, book, stock, till, road, missed, hungry, relief, active, quiet }
}
