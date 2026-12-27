import assert from 'node:assert/strict'
import { test } from 'node:test'

const long = new Set(['pole', 'ladder', 'stove', 'bench'])
const heavy = new Set(['wood', 'stone', 'casting', 'shield', 'bow', 'rod', 'knife', 'coat'])
const words = (s: string) => (s ? s.split(' ') : [])
function pack(list: string[]) {
    const singles = list.filter((k) => k !== 'chip' && k !== 'shaft')
    for (const ammo of ['chip', 'shaft']) {
        const n = list.filter((k) => k === ammo).length
        for (let i = 0; i < n; i += 12) {
            singles.push(ammo)
        }
    }
    return singles
}
function load(items: string[]) {
    const things = pack(items)
    const yoke = things.filter((k) => long.has(k)).length
    const bulk = things.filter((k) => heavy.has(k)).length
    return {
        places: things.length - yoke,
        yoke,
        loops: things.length + bulk + 3 * yoke,
        time: things.length + 2 * bulk + 5 * yoke,
    }
}
const kits = [
    `roll roll ${'chip '.repeat(12)}`,
    `roll roll bow ${'shaft '.repeat(12)}`,
    'roll roll roll roll chip chip',
].map((kit) => words(kit.trim()))

// Input and output are whole things. The holder carries fitted kit separately. Empty glass comes back.
type Job = [string, number, string, string, string]
const work: Job[] = [
    ['sheaf', 5, 'hook', '', 'sheaf'],
    ['wood', 5, 'axe', '', 'wood'],
    ['fiber', 4, 'comb', '', 'fiber'],
    ['sap', 1, 'axe', 'flask shaft', 'sap'],
    ['stone', 5, 'pick', '', 'stone'],
    ['scale', 1, 'wedge', '', 'scale'],
    ['rime', 3, 'scoop', '', 'rime'],
    ['rolls', 2, 'peel', 'sheaf', 'roll roll roll roll roll'],
    ['shafts', 2, 'jig', 'wood', 'shaft shaft shaft shaft shaft shaft'],
    ['wax', 10, 'hotKnife', 'wood sap', 'pole flask'],
    ['bow', 1, 'form', 'wood wood fiber', 'bow'],
    ['coat', 1, 'needle', 'fiber fiber fiber', 'coat'],
    ['ladder', 1, 'jig', 'wood wood fiber', 'ladder'],
    ['shield', 1, 'awl', 'scale fiber', 'shield'],
    ['bench', 1, 'jig', 'wood wood pin', 'bench'],
    ['chips', 2, 'mold', 'stone', 'chip chip chip chip chip chip'],
    ['knife', 1, 'tongs', 'stone stone wood', 'knife'],
    ['rod', 1, 'tongs', 'stone stone wood', 'rod'],
    ['repair', 2, 'file', 'stone knife', 'knife'],
    ['shell', 1, 'mold', 'stone stone', 'shell'],
    ['jar', 1, 'blowpipe', 'stone', 'jar'],
    ['casting', 1, 'ladle', 'stone', 'casting'],
    ['flue', 1, 'swage', 'casting', 'flue'],
    ['stove', 1, 'riveter', 'casting scale', 'stove'],
    ['pin', 1, 'swage', 'casting rime', 'pin'],
]
const walks: Job[] = [
    ['cap', 1, 'axe', 'flask', 'sap'],
    ['offcut', 1, 'jig', 'wood', 'shaft '.repeat(12).trim()],
    ['green', 1, 'form', 'wood fiber', 'bow'],
    ['frame', 1, 'needle', 'fiber fiber', 'coat'],
    ['vise', 1, 'file', 'stone knife knife', 'knife knife'],
]
const road: Job[] = [
    ['pole', 1, 'axe hotKnife', 'wood flask', 'pole flask'],
    ['ladder', 3, 'axe jig', 'wood wood fiber flask', 'ladder sap'],
    ['jar', 5, 'blowpipe pole', 'stone', 'jar'],
    ['vault', 7, 'jar wedge', '', 'scale'],
    ['shield', 8, 'awl jar', 'scale fiber', 'shield'],
    ['flue', 9, 'ladle swage shield', 'stone', 'flue'],
    ['stove', 10, 'riveter shield', 'casting scale', 'stove'],
    ['stair', 11, 'swage', 'casting rime', 'pin'],
    ['roof', 12, 'jig', 'wood wood pin', 'bench'],
    ['circuit', 13, 'scoop bench', '', 'rime'],
]
const site = [
    'roll shaft shaft shaft',
    'roll shaft shaft chip',
    'roll roll chip chip',
    'shaft chip chip chip',
    'roll roll shaft chip',
]
const copies = (s: string, n: number) => words(s).flatMap((w) => Array.from({ length: n }, () => w))
type Rule = 'A' | 'B' | 'C'
function measure(rule: Rule, start: string[], end: string[], limit: number) {
    const a = load(start),
        b = load(end)
    const space = rule === 'A' ? limit - Math.max(a.places, b.places) : 16 - Math.max(a.loops, b.loops)
    const delay = Math.max(0, a.time - 9) + Math.max(0, b.time - 9)
    const fits = rule === 'C' || (space >= 0 && (rule === 'B' || Math.max(a.yoke, b.yoke) <= 1))
    return { fits, space, delay, moves: pack(start).length + 1 }
}
function study(rule: Rule, limit = 12) {
    let blocked = 0,
        bulkMoves = 0,
        choices = 0,
        full = 0,
        minutes = 0,
        moves = 0,
        trips = 0
    const jobs = [...road, ...work, ...walks]
    for (const [i, [name, n, tool, input, output]] of jobs.entries()) {
        const project = i < road.length
        const report = []
        for (const [p, kit] of kits.entries()) {
            const extras = project && name === 'stair' && !p ? 'shield shield casting' : ''
            // On the maker's ladder run, leave one of four rolls in town to fit the two lengths.
            const trim = project && name === 'ladder' && p === 2 && rule === 'A' ? 1 : 0
            const base = [...kit.slice(trim), ...words(tool), ...words(extras)]
            const stores = project ? words(site[Math.floor(i / 2)] ?? '') : []
            const visit = (lots: number, extra: string[]) =>
                measure(
                    rule,
                    [...base, ...extra, ...stores, ...copies(input, lots)],
                    [...base, ...extra, ...copies(output, lots)],
                    limit,
                )
            const repeats = project ? n + ((!p && name === 'stair') || (p && name === 'pole') ? 2 : 0) : 1
            let clicks = 0,
                count = 0,
                free = Infinity,
                left = project ? 1 : n
            while (left) {
                let lots = left
                while (lots && !visit(lots, []).fits) {
                    lots--
                }
                if (!lots) {
                    blocked += repeats
                    break
                }
                const leg = visit(lots, [])
                if (rule === 'C') {
                    minutes += repeats * leg.delay
                }
                const alternative = visit(lots, p === 0 ? [...copies('chip', 12), 'roll', 'roll'] : ['roll', 'roll'])
                if (!alternative.fits || (rule === 'C' && alternative.delay > leg.delay)) {
                    choices++
                }
                if (rule !== 'C' && leg.space === 0) {
                    full += repeats
                }
                free = Math.min(free, leg.space)
                bulkMoves += leg.moves + 2 * (repeats - 1)
                clicks += leg.moves * repeats
                count += repeats
                left -= lots
            }
            moves += clicks
            trips += count
            report.push([count, free, clicks].join('/'))
        }
        if (rule === 'A' && limit === 12) {
            console.log(name, ...report)
        }
        if (i === road.length - 1 || i === road.length + work.length - 1 || i === jobs.length - 1) {
            console.log(rule, limit, project ? 'road' : i === jobs.length - 1 ? 'other walks' : 'work', {
                trips,
                minutes,
                moves,
                bulkMoves,
                choices,
                full,
                blocked,
            })
            if (rule === 'A' && limit === 12) {
                assert.equal(blocked, 0)
                assert.equal(trips, project ? 243 : i === jobs.length - 1 ? 15 : 105)
            }
            trips = minutes = bulkMoves = moves = choices = full = blocked = 0
        }
    }
}
test('Ten installations and one ordinary return basket of every good for each carrier', () => {
    assert.equal(road.length, 10)
    assert.equal(work.length, 25)
    assert.deepEqual(load(copies('chip', 13)), { places: 2, yoke: 0, loops: 2, time: 2 })
    for (const limit of [10, 11, 12, 13, 14]) {
        study('A', limit)
    }
    study('B')
    study('C')
})

test('Paid collection takes the output. How much can one worker supply?', () => {
    // Number of whole recipes in the advertised run. No cart carries the worker's personal kit.
    const lots: Record<string, number> = {
        sheaf: 20,
        wood: 12,
        fiber: 10,
        scale: 4,
        rime: 10,
        rolls: 5,
        wax: 20,
        ladder: 4,
        shield: 4,
        bench: 2,
        chips: 4,
        knife: 3,
        rod: 3,
        shell: 2,
        jar: 4,
        casting: 4,
        flue: 3,
        stove: 2,
        pin: 4,
    }
    let orders = 0
    for (const [id, , tool, inputs] of work) {
        const count = lots[id]
        if (count === undefined) {
            continue
        }
        orders++
        const rows = kits.map((kit) => {
            const slots = 12 - pack([...kit, tool]).length
            const size = words(inputs).length
            const carry = size ? Math.min(count, Math.floor(slots / size)) : count
            assert.ok(carry)
            return [carry, Math.ceil(count / carry), slots - carry * size].join('/')
        })
        console.log(id, ...rows)
    }
    assert.equal(orders, 19)
})
