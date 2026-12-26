import { readFile, writeFile } from 'node:fs/promises'

import { format } from 'oxfmt'

import { options, people, roles, town } from './town.ts'

type Cell = number | string
type Row = Cell[]
type Result = ReturnType<typeof town>
const old = town('old')
const runs = options.map((key) => ({ key, r: key === 'old' ? old : town(key) }))
runs.push({ key: 'together', r: town('together', 17, 1 / 3) }, { key: 'orders', r: town('orders', 17, 0) })
const names = ['Old', 'Punt', 'Lights', 'Bell', 'All three', 'Paired', 'Orders', 'All at ⅓ odds', 'Orders alone']
const med = (a: number[]) => a.toSorted((x, y) => x - y)[Math.floor((a.length - 1) / 2)] ?? 0
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
function table(labels: string, body: Row[]) {
    const header = labels.split('|')
    const line = (r: Row) => `| ${r.map((c) => c.toLocaleString('en-US')).join(' | ')} |`
    return [line(header), line(header.map(() => '---')), ...body.map((row) => line(row))].join('\n')
}
function close(r: Result) {
    const last = r.daily.at(-1)
    if (!last) {
        throw new Error('Missing close')
    }
    return last
}
const summary = table(
    'Town|Buyers|Spent|10 h|60 d total|Richest 30|Share|Blocked|No order',
    runs.map(({ r }, i) => {
        const { top, coins } = close(r)
        const { punt, lights, bell } = r.ledger
        return [
            names[i] ?? '',
            r.cast.filter((p) => p.boat + p.lights + p.bells > 0).length,
            punt + lights + bell,
            med(r.cast.map((p) => p.ten)),
            coins,
            top,
            pct(top, coins),
            sum(r.cast.map((p) => p.blocked)),
            r.jobs.empty,
        ]
    }),
)
const who = table(
    'Life|Heads|Min|Odds|10 h|Day 60|Total|In top 30',
    roles.map((role) => {
        const a = old.cast.filter((p) => p.role === role)
        const [n, min, chance] = people[role]
        const richest = old.cast.toSorted((x, y) => y.coins - x.coins).slice(0, 30)
        return [
            role,
            n,
            min,
            pct(chance, 1),
            med(a.map((p) => p.ten)),
            med(a.map((p) => p.coins)),
            sum(a.map((p) => p.coins)),
            richest.filter((p) => p.role === role).length,
        ]
    }),
)
function priceRow(d: Result['daily'][number]) {
    return [d.day, ...d.prices, ...d.bids]
}
const quotes = table(
    'Day|Roll|Shaft|Chip|Repair|Fitting|Weapon|Sheaf*|Wood*|Stone*',
    old.daily.filter((d) => [1, 6, 10, 19, 30, 45, 60].includes(d.day)).map((d) => priceRow(d)),
)
function fields(name: string, values: Record<string, number>, trial?: string): Row {
    const row: Row = [name, ...Object.values(values)]
    if (trial) {
        row.unshift(trial)
    }
    return row
}
const goods = table(
    'Good|Start|Cut or made|To bench|Road|Eaten at home|Placed or kept|Left',
    Object.entries(old.book).map(([item, b]) => fields(item, b)),
)
const blanks = table(
    'Strip|Lives|Circuit h|Last gap min|Empty evenings through 40 h',
    ['Blade', 'Bow', 'Spark', 'Maker', 'Round'].map((life) => {
        const sample = old.cast.filter((p) => {
            if (p.role === 'maker') {
                return life === 'Maker'
            }
            return p.circuit > 0 && (life === 'Round' ? p.build === 'Round' : p.build === 'Pure' && p.style === life)
        })
        const times = Array.from({ length: 10 }, (_, i) => med(sample.map((p) => p.doors[i] ?? 0)))
        const empty = Array.from({ length: 20 }, (_, i) => i + 1).filter(
            (i) => !times.some((t) => Math.ceil(t / 120) === i),
        )
        const first = 1 + Math.ceil(Math.max(...times) / 120)
        const gap = med(sample.map((p) => p.circuit - (p.doors[8] ?? 0)))
        return [
            `[${life}](worth/${life.toLowerCase()}.png)`,
            sample.length,
            (med(sample.map((p) => p.circuit)) / 60).toFixed(2),
            gap,
            [...empty.filter((n) => n < first), `${first}–20`].join(', '),
        ]
    }),
)
const { freight, fares, dues, loan, escort, imports, bought, sold, gear, relief } = old.ledger
const money = table('Account|Start|External in|External out|From other|To other|Left', [
    ['Players', 36000, fares, dues + loan + escort, sold, bought + gear, close(old).coins],
    ['Co-op', 6000, freight + relief, imports, bought + gear, sold, old.till],
])
const kit = old.cast.filter((p) => p.kit)
const coverage = table('10 h|Purse|Full kit offered|Kit price|Kits covered', [
    [
        'Old',
        med(old.cast.map((p) => p.ten)),
        kit.length,
        med(kit.map((p) => p.kit)),
        med(kit.map((p) => Math.floor(p.ten / p.kit))),
    ],
])
const file = (name: string) => new URL(name, import.meta.url)
const path = file('../WORTH.md')
let md = await readFile(path, 'utf8')
for (const [key, value] of Object.entries({ summary, who, quotes, goods, blanks, money, coverage })) {
    const start = `<!-- ${key} -->`
    const end = `<!-- /${key} -->`
    const from = md.indexOf(start)
    const to = md.indexOf(end)
    if (from === -1 || to < from) {
        throw new Error(key)
    }
    md = `${md.slice(0, from)}${start}\n\n${value}\n\n${md.slice(to)}`
}
const formatted = await format('WORTH.md', md, { printWidth: 120, proseWrap: 'always' })
if (formatted.errors.length > 0) {
    throw new Error('Invalid report')
}
await writeFile(path, formatted.code)
async function csv(name: string, headers: string, body: Row[]) {
    await writeFile(file(name), [headers, ...body.map((row) => row.join(',')), ''].join('\n'))
}
await csv(
    'days.csv',
    'trial,day,players,top30,till,roll,shaft,chip,mend,fitting,weapon,sheaf,wood,stone',
    runs.flatMap(({ r }, i) =>
        r.daily.map((d) => [names[i] ?? '', d.day, d.coins, d.top, d.till, ...d.prices, ...d.bids]),
    ),
)
await csv(
    'flows.csv',
    'trial,item,open,made,input,road,meals,fitted,close',
    runs.flatMap(({ r }, i) => Object.entries(r.book).map(([g, b]) => fields(g, b, names[i]))),
)
await csv(
    'coins.csv',
    'trial,entry,coins_or_count',
    runs.flatMap(({ r }, i) => {
        const all = {
            ...r.ledger,
            players: close(r).coins,
            till: r.till,
            ...r.road,
            ...r.jobs,
            participants: r.cast.filter((p) => p.boat + p.bells + p.lights > 0).length,
            fighterIdle: sum(r.cast.filter((p) => p.role === 'fighter').map((p) => p.idle)),
            blocked: sum(r.cast.map((p) => p.blocked)),
            residentBlocked: r.missed,
            missedMeals: r.hungry,
            trips: sum(r.cast.map((p) => p.trips)),
            activeSeconds: r.active,
            quietSeconds: r.quiet,
        }
        return Object.entries(all).map(([k, v]) => [names[i] ?? '', k, v])
    }),
)
