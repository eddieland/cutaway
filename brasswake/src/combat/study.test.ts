import assert from 'node:assert/strict'
import { test } from 'node:test'

import { beatSec } from '../life.ts'
import { dice } from '../mesh.ts'
import { bout, distance, rivals, styles, timer, until } from './bout.ts'
import type { Fighter, Order, Rival, Style, Build } from './bout.ts'

type Rule = 'Bell' | 'Chalk' | 'Plate'
const rules: Rule[] = ['Bell', 'Chalk', 'Plate']
const opponents: Rival[] = ['MrsKnife', 'teaTax', 'Kiln ram']

// Counterfactual rules stay here so the yard cannot accidentally play a mixture of games.
function seat(person: Fighter, other: Fighter, rule: Rule, smart: boolean, wall: number) {
    const capacity = person.bells
    if (rule !== 'Bell') {
        person.bells = 0
    }
    let chalk = capacity
    let last = 0
    let plate = capacity > 0 && rule === 'Plate'
    let slip = false
    let before = 0
    let start = 0
    function choose(beat: number): Order {
        if (!smart) {
            return 'wait'
        }
        const incoming = until(other, person, beat) === 1
        const ready = until(person, other, beat) === 1
        if (rule === 'Chalk' && capacity > 0) {
            before = person.hp
            start = person.tile
            slip = incoming && chalk > 0 && (person.tile !== wall || distance(person, other) > 1)
            if (slip) {
                return person.tile === wall ? 'close' : 'back'
            }
            if (!incoming && !ready && chalk < capacity && person.hp > 13) {
                chalk++
                person.due = Math.max(beat + 1, person.due) + 1
                return 'wait'
            }
        }
        const keepPlate = last > 0 || (plate && other.hp <= 24)
        const order = timer(keepPlate ? { ...person, food: 0 } : person, other, beat)
        if (order === 'eat') {
            plate = false
        }
        return order
    }
    function settle(beat: number) {
        if (slip && start !== person.tile) {
            chalk--
            person.hp = before
        }
        if (plate && !person.hp) {
            plate = false
            last = beat + (capacity === 2 ? 3 : 1)
        }
        if (last) {
            person.hp = beat <= last ? 1 : 0
        }
    }
    function collect(beat: number) {
        if (last === beat) {
            person.hp = 0
        }
    }
    return { choose, settle, collect }
}
function fight(
    rule: Rule,
    style: Style,
    name: Rival,
    smart: boolean,
    seed: number,
    build: Build = 'Pure',
    trace = false,
) {
    const game = bout(style, build, name, seed)
    const { left, right } = game
    const a = seat(left, right, rule, smart, 0)
    const b = seat(right, left, rule, rivals[name].smart, 7)
    let log = ''
    while (left.hp && right.hp && game.beat < 120) {
        const one = a.choose(game.beat)
        const two = b.choose(game.beat)
        const result = game.step(one, two)
        a.settle(game.beat)
        b.settle(game.beat)
        if (left.hp && right.hp) {
            a.collect(game.beat)
            b.collect(game.beat)
        }
        if (trace && (one !== 'wait' || two !== 'wait' || result.a.contact || result.b.contact)) {
            log += ` ${game.beat} ${one}/${two} ${left.hp}-${right.hp}`
        }
    }
    assert.ok(game.beat < 120 || rule === 'Chalk')
    if (trace) {
        console.log(rule, style, name, log)
    }
    return {
        result: Number(left.hp > 0) - Number(right.hp > 0),
        beats: game.beat,
        used: left.used,
        food: 2 - left.food,
    }
}
const pct = (n: number) => (n * 100).toFixed(1)
function measure(rule: Rule, name: Rival) {
    const random = dice(33791)
    const trials = 6000
    let click = 0
    let timed = 0
    let draw = 0
    let plain = 0
    let duration = 0
    let choice = 0
    let luck = 0
    let both = 0
    let caps = 0
    for (let i = 0; i < trials; i++) {
        const style = styles[i % 3] ?? 'Blade'
        const others: Rival[] = ['teaTax', 'oldMoss', 'SirSock', 'oldMoss', 'SirSock', 'teaTax']
        const rival = name === 'teaTax' ? (others[i % 6] ?? 'teaTax') : name
        const seed = Math.floor(random() * 2 ** 32)
        const c = fight(rule, style, rival, false, seed)
        const t = fight(rule, style, rival, true, seed)
        const r = fight(rule, style, rival, true, Math.floor(random() * 2 ** 32))
        click += Number(c.result === 1)
        timed += Number(t.result === 1)
        draw += Number(!t.result)
        plain += c.beats
        duration += t.beats
        caps += Number(t.beats === 120)
        const swap = c.result !== t.result
        const roll = t.result !== r.result
        choice += Number(swap)
        luck += Number(roll)
        both += Number(swap && roll)
    }
    console.log(
        rule,
        name,
        ...[click, timed, draw].map((n) => pct(n / trials)),
        (plain / trials).toFixed(1),
        (duration / trials).toFixed(1),
        ...[choice, luck, both, caps].map((n) => pct(n / trials)),
    )
}
function supplies(build: Build, style: Style) {
    const random = dice(68543)
    const trials = 6000
    let food = 0
    let beats = 0
    let wins = 0
    let dead = 0
    const used = { Blade: 0, Bow: 0, Spark: 0 }
    const names: Rival[] = ['mudPie', 'MrsKnife', 'SirSock', 'teaTax', 'oldMoss', 'Kiln ram']
    for (let i = 0; i < trials; i++) {
        const game = fight(
            'Bell',
            style,
            names[i % names.length] ?? 'mudPie',
            true,
            Math.floor(random() * 2 ** 32),
            build,
        )
        food += game.food
        beats += game.beats
        wins += Number(game.result > 0)
        dead += Number(game.result <= 0)
        for (const key of styles) {
            used[key] += game.used[key]
        }
    }
    console.log(
        build,
        style,
        pct(wins / trials),
        pct(dead / trials),
        ...[beats, food, used.Blade, used.Bow, used.Spark].map((n) => (n / trials).toFixed(2)),
        Math.round(3600 / ((beats * beatSec) / trials + 6)),
    )
}
test('Paired trials and player-side supply ledger', () => {
    for (const rule of rules) {
        for (const name of opponents) {
            measure(rule, name)
            fight(rule, 'Blade', name, true, 121, 'Pure', true)
        }
    }
    for (const style of styles) {
        supplies('Pure', style)
        supplies('Half', style)
        supplies('Round', style)
    }
})

test('Repeated feints against SirSock', () => {
    let normal = 0
    let trick = 0
    let longest = 0
    for (let seed = 1; seed <= 10000; seed++) {
        const game = bout('Blade', 'Pure', 'SirSock', seed)
        const { left, right } = game
        normal += Number(fight('Bell', 'Blade', 'SirSock', true, seed).result === 1)
        while (left.hp && right.hp && game.beat < 120) {
            game.step(
                game.beat === 1 || game.beat === 4 ? 'back' : timer(left, right, game.beat),
                timer(right, left, game.beat),
            )
        }
        trick += Number(left.hp > 0 && !right.hp)
        longest = Math.max(longest, game.beat)
    }
    console.log('ordinary, bait, longest', normal, trick, longest)
    assert.ok(longest < 120)
})
