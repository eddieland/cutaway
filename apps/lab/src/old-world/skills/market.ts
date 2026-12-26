import { styles } from '../combat/bout.ts'
import type { Build, Style } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import { capacity, stemTime } from './cut.ts'
import { loads, profiles, sites } from './loads.ts'
import type { Hunt, Load } from './loads.ts'

export const goods = ['roll', 'shaft', 'chip', 'mend'] as const
type Good = (typeof goods)[number]
type Stock = Record<Good, number>
const empty = (): Stock => ({ roll: 0, shaft: 0, chip: 0, mend: 0 })
const lot = { roll: 5, shaft: 6, chip: 6, mend: 1 }
export const shelf = { roll: 200, shaft: 216, chip: 216, mend: 12 }
const low = { roll: 6, shaft: 2, chip: 2, mend: 36 }
const step = { roll: 1, shaft: 1, chip: 1, mend: 6 }
const quote = (g: Good, n: number) => low[g] + step[g] * Math.floor((4 * (shelf[g] - n)) / shelf[g])
const minutes = 5
const people = {
    pure: ['Pure', 'Spark', 120],
    half: ['Half', 'Bow', 120],
    round: ['Round', 'Blade', 120],
    maker: ['Round', 'Blade', 120],
    fighter: ['Pure', 'Bow', 120],
    short: ['Pure', 'Blade', 30],
} as const
export type Life = keyof typeof people
export const lives = ['pure', 'half', 'round', 'maker', 'fighter', 'short'] satisfies Life[]
export type Trial = 'thin' | 'road' | 'corner' | 'reserve' | 'dump' | 'away' | 'camp' | 'siege' | 'silent'
const road = [
    ['pole', 1],
    ['ladder', 3],
    ['jar', 5],
    ['vault', 7],
    ['shield', 8],
    ['flue', 9],
    ['stove', 10],
    ['stair', 11],
    ['roof', 12],
    ['circuit', 13],
] as const
export const doors = road.map(([name]) => name)
const costs: Stock[] = [
    { roll: 1, shaft: 3, chip: 0, mend: 0 },
    { roll: 1, shaft: 2, chip: 1, mend: 0 },
    { roll: 2, shaft: 0, chip: 2, mend: 0 },
    { roll: 0, shaft: 1, chip: 3, mend: 0 },
    { roll: 2, shaft: 1, chip: 1, mend: 0 },
]
function draw(place: Hunt | 'rival', build: Build, style: Style, value: number) {
    const table = loads.get(place + build + style)
    const row = table?.[Math.floor(value * table.length)]
    if (!row) {
        throw new Error('Missing fight')
    }
    return row
}
function pack(site: number, wear: number, a: Load, b?: Load) {
    const stop = costs[site % costs.length]
    if (!stop) {
        throw new Error('Missing site')
    }
    const shaft = a.shaft + (b?.shaft ?? 0)
    const chip = a.chip + (b?.chip ?? 0)
    const total = wear + shaft + chip + a.cut + (b?.cut ?? 0)
    return {
        cargo: {
            roll: stop.roll + a.roll + (b?.roll ?? 0),
            shaft: stop.shaft + shaft,
            chip: stop.chip + chip,
            mend: Math.floor(total / 60),
        },
        wear: total % 60,
    }
}

// A town cooperative owns the stalls. Residents share its purse. Only trade with
// outsiders or the player changes that balance. Each emptied hole has its own bid.
export function month(life: Life, trial: Trial, seed: number, activeShare = 0.2) {
    const [build, style, session] = people[life]
    const weather = dice(seed)
    const luck = dice(seed + 18427)
    // Don't shift the next hunt or the weather when changing the way people work.
    const hands = dice(seed + 845)
    const crew = dice(seed + 417)
    const cutting = { quiet: 0, active: 0, townQuiet: 0, townActive: 0, spare: 0, extra: 0 }
    const stock = { ...shelf }
    const cut = empty()
    const consumed = empty()
    const made = empty()
    const shortages = empty()
    const home = empty()
    const ledger = { freight: 0, fares: 0, dues: 0, imports: 0, relief: 0, sold: 0, bought: 0, gear: 0 }
    const route: Record<string, number> = {}
    const daily = []
    const attack = { paid: 0, received: 0, units: 0, unsold: 0, low: 9999, high: 0, lost: 0 }
    const workers: Good[] = []
    for (const g of goods) {
        const count = { roll: 20, shaft: 18, chip: 16, mend: 5 }[g]
        for (let i = 0; i < count; i++) {
            workers.push(g)
        }
    }
    const thin = trial === 'thin'
    const reserve = trial !== 'corner'
    let till = 6000
    let coins = trial === 'silent' ? 0 : 120
    let hungry = 0
    let returns = 0
    let missed = 0
    let blocked = 0
    let labor = 0
    let lump = false
    let time = 0
    let wear = 0
    let civicWear = 0
    let stage = 0
    let work = 0
    let detour = false
    let travel = 0
    let spent = 0
    let longest = 0
    let usefulGap = 0
    let previous = 0
    let ridgeGap = 0
    let earlyRidge = 0
    let last = 0
    let trips = 0
    let loaded = 0
    let escorts = 0
    let failures = 0
    let guest = 0
    function sell(g: Good, units: number) {
        let paid = 0
        for (let i = 0; i < units && stock[g] < shelf[g]; i++) {
            const bid = quote(g, stock[g] + 1) - step[g]
            if (till < bid) {
                break
            }
            stock[g]++
            home[g]--
            till -= bid
            coins += bid
            ledger.sold += bid
            paid += bid
        }
        return paid
    }
    function remove(g: Good, n: number) {
        stock[g] -= n
        consumed[g] += n
    }
    function check(cargo: Stock) {
        for (const g of goods) {
            if (stock[g] < cargo[g]) {
                shortages[g]++
                return false
            }
        }
        return true
    }
    function shift(tick: number) {
        // One meal per resident per day, staggered. A missed meal costs a work slot.
        const meals = tick % 12 < 3 ? 9 : 8
        const skip = Math.max(0, meals - stock.roll)
        hungry += skip
        remove('roll', meals - skip)
        for (let i = 0; i < 13; i++) {
            if (weather() >= 0.96 || i < skip) {
                continue
            }
            // A cutter can bring back a cart of bench loads of the most depleted input.
            let chosen: Good = 'roll'
            for (const g of goods) {
                if (
                    (stock[g] + cut[g] * lot[g]) / shelf[g] <
                    (stock[chosen] + cut[chosen] * lot[chosen]) / shelf[chosen]
                ) {
                    chosen = g
                }
            }
            if (cut[chosen] < 24) {
                const loadsPerCart = thin ? 4 : 5
                cut[chosen] += loadsPerCart
                if (chosen === 'chip' && crew() < activeShare) {
                    cutting.townActive += 12 * loadsPerCart
                    // A bright seam can split twice. One spit in five spoils the second lump.
                    for (let j = 0; j < loadsPerCart; j++) {
                        cut[chosen] += Number(crew() < 0.8)
                    }
                } else {
                    cutting.townQuiet += 12 * loadsPerCart
                }
            }
        }
        for (const job of workers) {
            // A bench freed by a stocked shelf can bind or cast against an open order.
            let g = job
            if (!thin && stock[job] > shelf[job] * 0.6) {
                for (const other of goods) {
                    if (stock[other] / shelf[other] < stock[g] / shelf[g] && cut[other]) {
                        g = other
                    }
                }
            }
            if (weather() < 0.94 && cut[g] && stock[g] + lot[g] <= shelf[g]) {
                cut[g]--
                stock[g] += lot[g]
                made[g] += lot[g]
            }
        }
    }
    function company(tick: number) {
        for (let i = 0; i < 27; i++) {
            const main = styles[i % 3] ?? 'Blade'
            const kind = profiles[Math.floor(i / 3) % 3] ?? 'Pure'
            const a = draw(sites[(tick + i) % 5] ?? 'Kiln ram', kind, main, weather())
            const bundle = pack(tick + i, civicWear, a)
            if (trial === 'silent' || weather() < 0.1) {
                continue
            }
            if (!check(bundle.cargo)) {
                missed++
                continue
            }
            for (const g of goods) {
                remove(g, bundle.cargo[g])
            }
            civicWear = bundle.wear
            returns += a.win
            const freight = 24 + 36 * a.win
            ledger.freight += freight
            till += freight
        }
        // Buy winter stores upriver out of receipts above working capital.
        const bill = Math.floor(Math.max(0, till - 6000) / 3)
        till -= bill
        ledger.imports += bill
    }
    function shock(day: number, tick: number) {
        if (trial === 'dump' && day === 8 && tick === 0) {
            home.roll += 1000
            attack.received = sell('roll', 1000)
            attack.unsold = home.roll
        }
        if (trial !== 'corner' && trial !== 'reserve') {
            return
        }
        if (day === 8 && tick === 0) {
            coins += 5000
        }
        if (day >= 8 && day <= 10) {
            while (stock.chip > (reserve ? shelf.chip / 2 : 0)) {
                const price = quote('chip', stock.chip)
                if (coins < price) {
                    break
                }
                coins -= price
                till += price
                attack.paid += price
                attack.units++
                stock.chip--
                home.chip++
            }
        }
        if (day > 10) {
            attack.received += sell('chip', home.chip)
            attack.unsold = home.chip
        }
    }
    function outing() {
        time += minutes
        if (travel) {
            travel--
            return
        }
        const make = life === 'maker'
        let spileSaved = false
        if (life !== 'fighter') {
            const product = make || style === 'Blade' ? 'roll' : style === 'Bow' ? 'shaft' : 'chip'
            let lots = make ? 3 : 1
            // A five-minute slot allows 12 seconds at the face, 30 at the bench per supply lot.
            // Save spare stone and time for later batches, never count a fractional sale.
            if (lump) {
                lump = false
                cutting.spare += 12
            } else if (product === 'chip' && labor >= 12 && hands() < activeShare) {
                cutting.active += 12
                lump = hands() < 0.8
            } else {
                cutting.quiet += 12 * lots
            }
            const wood = stage < 2 && trial !== 'silent'
            if (wood) {
                const full = capacity * stemTime
                if ((build === 'Pure' || trips >= 2) && hands() < activeShare) {
                    spileSaved = true
                    cutting.active += 30
                    cutting.spare += full - 30
                } else {
                    cutting.quiet += full
                }
            }
            if (cutting.spare >= 42) {
                cutting.spare -= 42
                cutting.extra++
                cutting.quiet += 12
                lots++
            }
            cutting.quiet += 30 * lots
            labor += lots
            if (labor >= 12) {
                route['rack'] ??= time
            }
            home[product] += lot[product] * lots
            made[product] += lot[product] * lots
            sell(product, home[product])
        }
        if (trial === 'silent') {
            // The ferry needs one raw sheaf per shift even if all the stalls are shut.
            if (time % 10 === 5 && till >= 10) {
                ledger.sold += 10
                till -= 10
                coins += 10
            }
            return
        }
        const site = Math.min(4, Math.floor(stage / 2))
        const shelter = trial === 'camp' || detour
        const hunt = sites[site] ?? 'Kiln ram'
        // A second line to the same landing: secure the tow rope under the roost instead.
        const a = draw(shelter ? 'Malt rook' : hunt, build, style, luck())
        const danger = trial === 'siege'
        const b = danger ? draw('rival', build, style, luck()) : undefined
        const bundle = pack(site, wear, a, b)
        if (spileSaved) {
            // One of the wood site's three shafts usually lines the unattended tap.
            bundle.cargo.shaft--
        }
        if (shelter) {
            bundle.cargo.chip += 2
        }
        if (!check(bundle.cargo)) {
            blocked++
            return
        }
        trips++
        if (b) {
            guest++
        }
        const win = a.win && (b?.win ?? 1)
        failures += 1 - win
        let price = 0
        for (const g of goods) {
            for (let i = 0; i < bundle.cargo[g]; i++) {
                price += quote(g, stock[g])
                remove(g, 1)
            }
        }
        // Underwrite a broke carrier in kind. No change, resale or cash prize on relief.
        const charge = 4 + (route['weapon'] === undefined ? 3 : 0) + (make ? 40 : 0)
        if (price + charge > coins) {
            ledger.relief += price
            if (!thin) {
                const wage = 6 + 12 * win
                ledger.fares += wage
                coins += wage
            }
        } else {
            const fare = (thin ? 52 : 23 + Math.floor(price * 0.6)) + 36 * win
            coins += fare - price - charge
            ledger.fares += fare
            ledger.dues += charge
            ledger.bought += price
        }
        till += price
        wear = bundle.wear
        spent += price
        if (make) {
            escorts++
        }
        const current = road[stage]
        if (win && current) {
            const [name, count] = current
            const extra = build === 'Pure' && name === 'stair' ? 2 : 0
            work++
            // Two warm return points, then the stair catches a low step at half height.
            const ridge = name === 'stove' || name === 'stair'
            const early =
                (name === 'stove' && work <= 2) || (name === 'stair' && work === Math.ceil((count + extra) / 2))
            if (early) {
                route[name] ??= time
                usefulGap = Math.max(usefulGap, time - previous)
                earlyRidge = Math.max(earlyRidge, time - previous)
                previous = time
            }
            if (work >= count + extra && !(name === 'pole' && build !== 'Pure' && trips < 3)) {
                route[name] ??= time
                if (ridge) {
                    ridgeGap = Math.max(ridgeGap, time - last)
                    earlyRidge = Math.max(earlyRidge, time - previous)
                }
                usefulGap = Math.max(usefulGap, time - previous)
                previous = time
                longest = Math.max(longest, time - last)
                last = time
                work = 0
                stage++
                if (name === 'stair' && build === 'Pure') {
                    // One load is paid to the belayer, never buy Defense.
                    loaded++
                }
            }
        }
        if (shelter) {
            travel++
        }
        detour = !win && trial !== 'siege'
        if (coins >= 720 && route['weapon'] === undefined) {
            route['weapon'] = time
            coins -= 600
            till += 600
            ledger.gear += 600
        }
        if (coins >= 240 && build !== 'Round' && !make && route['casting'] === undefined) {
            route['casting'] = time
            coins -= 120
            till += 120
            ledger.gear += 120
        }
    }
    for (let day = 1; day <= 30; day++) {
        const away = trial === 'away' && day >= 8 && day < 15
        const start = time
        for (let tick = 0; tick < 12; tick++) {
            const index = (day - 1) * 12 + tick
            shift(index)
            shock(day, tick)
            company(index)
            if (day >= 8 && day <= 10) {
                attack.low = Math.min(attack.low, stock.chip)
                attack.high = Math.max(attack.high, quote('chip', stock.chip))
                attack.lost = missed - (daily[6]?.missed ?? 0)
            }
            while (time - start < (away ? 0 : Math.min(session, (tick + 1) * 10))) {
                outing()
            }
        }
        daily.push({
            day,
            time,
            coins,
            till,
            missed,
            stage,
            prices: goods.map((g) => quote(g, stock[g])),
            stock: { ...stock },
        })
    }
    return {
        route,
        cutting,
        daily,
        ledger,
        attack,
        stock,
        made,
        consumed,
        home,
        cut,
        shortages,
        hungry,
        returns,
        missed,
        blocked,
        coins,
        till,
        time,
        trips,
        failures,
        guest,
        loaded,
        escorts,
        spent,
        longest,
        usefulGap,
        ridgeGap,
        earlyRidge,
    }
}
