import { picture } from '../bag/pictures.ts'
import { name } from '../bag/run.ts'
import { badge } from '../combat/badges.ts'
import { arms, builds, styles } from '../combat/bout.ts'
import type { Build, Order } from '../combat/bout.ts'
import { noise } from '../combat/noise.ts'
import { clamp } from '../mesh.ts'
import { beat } from '../skills/cut.ts'
import { workshop } from '../skills/knock.ts'
import { note as cue } from '../sound/mix.ts'
import { Output } from '../sound/output.ts'
import { step } from '../sound/voices.ts'
import { bids, goods, orders, Passage, seeds } from './passage.ts'
import type { Good, Job } from './passage.ts'
import { scene } from './scene.ts'
import { keys, sites, Walker } from './shore.ts'
import type { Site } from './shore.ts'

function find(query: string) {
    const e = document.querySelector(query)
    if (!(e instanceof HTMLElement)) {
        throw new TypeError(query)
    }
    return e
}
const canvas = find('#sea')
const overlay = find('#ink')
if (!(canvas instanceof HTMLCanvasElement && overlay instanceof HTMLCanvasElement)) {
    throw new TypeError('Missing canvas')
}
const context = overlay.getContext('2d')
if (!context) {
    throw new Error('Missing ink')
}
const ink = context
const p = new Passage()
const w = new Walker()
const { state, view, draw, settle, knock } = scene(canvas, ink, p, w)
const panel = find('section')
const bar = find('nav')
const vitals = find('#vitals')
const markers = find('#markers')
const say = find('#say')
const map = find('#map')
const bag = find('#bag')
const kit = find('#kit')
const sound = find('#sound')
const output = new Output()
const combatSound = noise(output)
const fx = workshop(output)
const kind = { ...name, chips: 'Kiln chips', sheaf: 'Sheaf' }
const activity: Record<Job, string> = {
    stem: 'Drawing sap',
    cap: 'Sleeping cap',
    wax: 'Waxing pole',
    cut: 'Cutting wood',
    reap: 'Cutting sheaves',
    bake: 'Baking rolls',
    bind: 'Binding shafts',
}
const challenges = {
    'Malt rook': 'Two pecks. Answer when the wings lift.',
    'Kiln ram': 'Step back as the forefeet rise.',
    'Prize bout': 'Deal 28 before mudPie. Win the brass.',
    'Fen latch': 'Answer the nip. Back from the crush.',
}
let hud: 'bag' | 'kit' | undefined
let now = 0
let expires = 0
let seed = 0
let shotClock = 0
let struck = 0
let touched = false
let ended = false
let pile: { good: Good; loose: boolean }[] = []
let grounded = false
let droppedX = 0
let droppedZ = 0
let progress: HTMLProgressElement | undefined
let tick: HTMLElement | undefined
let selected: Good | undefined
function quantity(n: number, unit: string) {
    return `${n} ${unit}${n === 1 ? '' : 's'}`
}
function note(line: string, seconds = 4) {
    say.textContent = line
    expires = now + seconds
    say.style.setProperty('--top', `${find('main').getBoundingClientRect().top - 14}px`)
}
function button(parent: HTMLElement, label: string, action: () => void, id = '', hot = false) {
    const b = document.createElement('button')
    b.type = 'button'
    if (id) {
        b.id = id
    }
    b.textContent = label
    if (hot) {
        b.className = 'hot'
    }
    b.addEventListener('click', action)
    parent.append(b)
    return b
}
function add(tag: string, line = '', cls = '') {
    const node = document.createElement(tag)
    node.textContent = line
    node.className = cls
    panel.append(node)
    return node
}
function row() {
    return add('div', '', 'row')
}
function close() {
    if (hud) {
        hud = undefined
    } else {
        state.site = undefined
        p.job = undefined
    }
    selected = undefined
    paint()
}
function heading(title: string, info = '', sign = '') {
    button(panel, '×', close, 'leave').setAttribute('aria-label', 'Close')
    const h = add('h2', title)
    if (sign) {
        badge(h, sign)
    }
    if (info) {
        add('p', info)
    }
}
function nearby() {
    return Math.hypot(droppedX - w.x, droppedZ - w.z) < 1.6
}
function go(k: Site) {
    if (state.sailing || p.game) {
        return
    }
    hud = undefined
    p.job = undefined
    state.site = undefined
    state.overview = false
    state.yaw = 0
    w.visit(k)
    paint()
    note(sites[k].title)
}
function link(parent: HTMLElement, k: Site, label = sites[k].title, hot = false) {
    return button(parent, label, () => go(k), `to-${k}`, hot)
}
function act(line: string) {
    paint()
    note(line)
}
function job(parent: HTMLElement, key: Job, title: string, high = false) {
    const end =
        key === 'stem'
            ? (10 - p.flask.sap) * 5.4
            : key === 'cap'
              ? p.flask.end
              : key === 'wax'
                ? 3.6
                : key === 'cut' || key === 'reap'
                  ? Math.min(5, p.free) * 12
                  : key === 'bind'
                    ? Math.min(2, p.stock.wood) * 30
                    : 30
    const caption = key === 'cap' || end === 0 ? title : `${title} · ${Number(end.toFixed(1))}s`
    const b = button(
        parent,
        caption,
        () => {
            struck = -1
            act(p.start(key, high))
        },
        high ? 'high' : key === 'cap' ? 'low' : `work-${key}`,
        !p.check(key) && key !== 'cap',
    )
    if (key === 'cap' && high === p.flask.soft) {
        badge(b, 'bell')
        b.className = 'on'
    }
    return b
}
function icon(node: HTMLElement, k: Good) {
    if (k === 'sheaf' || k === 'chips') {
        badge(node, k === 'chips' ? 'spark' : 'sun')
    } else {
        node.insertAdjacentHTML('afterbegin', picture(k === 'flask' && p.flask.sap ? 'sap' : k))
    }
}
function selectGood(k: Good) {
    selected = k
    paint()
}
function satchel() {
    heading(
        `Bag · ${12 - p.free} / 12`,
        `${p.pole ? 'Waxed pole' : 'Free shoulder'} · ${quantity(p.stock.coins, 'coin')} · ${p.health} health`,
    )
    const slots = add('div', '', 'slots')
    let places = 0
    for (const k of goods) {
        const limit = k === 'coins' ? Infinity : k === 'shafts' || k === 'chips' ? 12 : 1
        for (let n = p.stock[k]; n > 0; n -= limit) {
            const item = button(slots, '', selectGood.bind(undefined, k))
            item.title = kind[k]
            item.setAttribute('aria-label', kind[k])
            icon(item, k)
            const count = k === 'flask' ? p.flask.sap : Math.min(n, limit)
            if (count > 1 || limit > 1 || k === 'flask') {
                item.insertAdjacentHTML('beforeend', `<b>${count}</b>`)
            }
            places++
        }
    }
    for (let n = places; n < 12; n++) {
        slots.append(document.createElement('i'))
    }
    const k = selected
    if (k && p.stock[k]) {
        const actions = row()
        add('p', k === 'flask' ? `Sap · ${p.flask.sap} / 10` : kind[k])
        if (k === 'roll') {
            button(actions, 'Eat', () => act(p.eat()), 'bite')
        }
        if (k === 'wood' || k === 'sheaf' || k === 'scale' || k === 'roll') {
            button(
                actions,
                'Drop here',
                () => {
                    if (!nearby()) {
                        pile = []
                        grounded = false
                    }
                    droppedX = w.x
                    droppedZ = w.z
                    const loose = k === 'roll' && p.loose.roll > 0
                    if (loose) {
                        p.loose.roll--
                    }
                    pile.push({ good: k, loose })
                    p.stock[k]--
                    act('Public pile. Anyone can take it.')
                },
                'drop',
            )
        }
        if (k === 'wood' || k === 'flask') {
            link(actions, 'bench', 'Wax pole')
        }
        if (k === 'axe') {
            link(actions, 'stem')
        }
        if (k === 'sheaf') {
            link(actions, 'oven')
        }
        link(actions, 'nell', 'Trade')
    } else {
        add('p', `Cutting ${p.marks.Cutting} · Baking ${p.marks.Baking} · Binding ${p.marks.Binding} · Wear ${p.wear}`)
    }
    if (!p.free && p.stock.wood >= 4 && !p.sold.wood && !k) {
        link(row(), 'nell', 'Nell buys four lengths')
    }
    if (p.pole || grounded || pile.length > 0) {
        const actions = row()
        if (p.pole) {
            button(
                actions,
                'Drop pole',
                () => {
                    if (!nearby()) {
                        pile = []
                    }
                    p.pole = false
                    grounded = true
                    droppedX = w.x
                    droppedZ = w.z
                    act('Pole left here. Open to anyone.')
                },
                'drop-pole',
            )
        } else if (grounded && nearby()) {
            button(actions, 'Lift pole', () => {
                p.pole = true
                grounded = false
                paint()
            })
        }
        const top = pile.at(-1)
        if (top && nearby()) {
            button(actions, `Take ${kind[top.good]}`, () => {
                if (p.free) {
                    p.stock[top.good]++
                    if (top.loose) {
                        p.loose.roll++
                    }
                    pile.pop()
                    paint()
                }
            })
        }
    }
}
function sleeves() {
    heading('Borrowed sleeves', 'Practice stays here. Your seal stays safe.', 'bell')
    const choices = row()
    const choicesOfBuild: Build[] = ['Pure', 'Half', 'Round']
    for (const type of choicesOfBuild) {
        const choice = button(
            choices,
            `${type} · ${builds[type].bells}`,
            () => {
                p.build = type
                paint()
            },
            type,
            p.build === type,
        )
        badge(choice, 'bell')
    }
    const weapons = row()
    for (const s of styles) {
        badge(
            button(
                weapons,
                s,
                () => {
                    p.style = s
                    paint()
                },
                s,
                p.style === s,
            ),
            s.toLowerCase(),
        )
    }
    add('p', `${arms[p.style].name} · ${p.health}/${p.max} health · ${quantity(builds[p.build].bells, 'bell')}`)
    button(
        row(),
        'Wear',
        () => {
            hud = undefined
            act(`Borrowed ${p.build} · ${p.style}`)
        },
        'wear',
        true,
    )
}
function start(seedValue: number) {
    const foe = state.site && sites[state.site].beast
    if (!foe) {
        return
    }
    seed = seedValue
    const error = p.engage(foe, seed)
    if (!error && p.game) {
        combatSound.play(p.game)
    }
    shotClock = 0
    state.fraction = 0
    act(error)
}
function fight() {
    const g = p.game
    if (!g) {
        return
    }
    const a = g.left,
        b = g.right
    const race = g.guest ? `You ${55 - b.hp - g.points}  ·  mudPie ${g.points}  ·  Target 28` : ''
    if (p.verdict) {
        add('h2', p.verdict)
        add('p', p.message)
        if (race) {
            add('p', race)
        }
        add('p', `Retry with ${p.health}/${a.max} health · ${quantity(p.stock.roll, 'roll')}`)
        const actions = row()
        button(actions, 'Retry · same dice', () => start(seed), 'retry')
        button(
            actions,
            'Leave',
            () => {
                p.game = undefined
                state.site = undefined
                paint()
            },
            'done',
        )
        if (p.foe === 'Fen latch' && p.stock.scale && !p.sold.scale) {
            button(
                actions,
                'Sell scale',
                () => {
                    p.game = undefined
                    go('nell')
                },
                'cash',
                true,
            )
        } else if (p.brass || p.pole) {
            button(
                actions,
                'Wheel',
                () => {
                    p.game = undefined
                    go('wheel')
                },
                'victory',
                true,
            )
        }
        return
    }
    vitals.innerHTML = `<div>You · ${a.hp}/${a.max}<progress max="${a.max}" value="${a.hp}"></progress></div>
    <div>${p.foe} · ${b.hp}<progress max="${b.max}" value="${b.hp}"></progress></div>`
    const left = Math.max(a.due - g.beat, 1)
    const right = Math.max(b.due - g.beat, 1)
    const incoming =
        b.weapon === 'Hoof' ? 'Stomp' : b.weapon === 'Peck' ? 'Peck' : b.weapon === 'Claw' ? 'Nip' : 'Crush'
    add('p', `You in ${left}  ·  ${incoming} in ${right}  ·  Beat ${g.beat + 1}`)
    if (race) {
        add('p', race)
    }
    if (b.weapon === 'Hoof' || b.weapon === 'Crush') {
        const retreat =
            left === 1 && right === 1 && p.style === 'Blade' ? 'Back risks swinging short.' : 'Back dodges on impact.'
        add('p', a.bells ? `${retreat} Answer risks certain damage.` : retreat, 'risk')
    }
    const clock = add('div')
    clock.id = 'clock'
    tick = document.createElement('i')
    clock.append(tick)
    const actions = row()
    actions.id = 'fight'
    function order(id: Order, label: string, sign: string, enabled = true, due = false) {
        const node = button(
            actions,
            label,
            () => {
                p.order = id
                combatSound.seat()
                for (const key of actions.children) {
                    key.classList.toggle('hot', node === key)
                }
            },
            id,
        )
        // Commit on contact. A beat can change between the press and release.
        node.addEventListener('pointerdown', (e) => {
            if (enabled && e.button === 0) {
                p.order = id
            }
        })
        node.disabled = !enabled
        node.classList.toggle('due', due && enabled)
        badge(node, sign)
    }
    order('back', 'Back', 'back', a.tile > 0, right === 1 && (b.weapon === 'Hoof' || b.weapon === 'Crush'))
    order('close', 'Close', 'close')
    order('eat', `Eat ${a.food}`, 'roll', a.food > 0 && a.hp < a.max)
    order(
        'answer',
        `Answer ${a.bells}`,
        'bell',
        a.bells > 0 && !a.muted,
        right === 1 && b.weapon !== 'Hoof' && b.weapon !== 'Crush',
    )
    order('flare', a.armed ? 'Armed' : `Flare ${a.charge}`, 'flare', a.charge === 3 && !a.armed, true)
}
function work(j: Job) {
    heading(activity[j], j === 'stem' || j === 'cap' ? `Sap · ${p.flask.sap} / 10` : `${p.free} free · ${p.lots} left`)
    progress = document.createElement('progress')
    progress.max = p.total
    panel.append(progress)
    const actions = row()
    if (j === 'cap') {
        button(
            actions,
            'Catch',
            () => {
                const late = p.remaining <= p.total - p.flask.ripe
                p.flask.catchDrop(late)
                fx.sound(late ? 'ripe' : 'drop')
                note(late ? 'Double catch' : 'One drop')
            },
            'catch',
        )
    }
    button(
        actions,
        'Stop',
        () => {
            p.job = undefined
            paint()
        },
        'stop',
    )
}
function trade() {
    heading(`Nell · ${quantity(p.stock.coins, 'coin')}`, 'Bread, shafts and a scale bring passengers.')
    for (const k of orders) {
        if (!p.sold[k]) {
            const b = bids[k]
            const source = { roll: 'field', shafts: 'bench', scale: 'latch', wood: 'cart' } as const
            const ready = p.stock[k] >= b.units
            const title = ready ? 'Sell' : 'Find'
            const offer = button(
                row(),
                `${title} ${b.units} × ${kind[k]} · ${b.pay} coins`,
                () => {
                    if (ready) {
                        act(p.sell(k))
                    } else {
                        go(source[k])
                    }
                },
                `sell-${k}`,
                p.stock[k] >= b.units,
            )

            icon(offer, k)
        }
    }
    if (p.installed) {
        link(row(), 'boat', 'Return to ferry')
    }
    const buy = row()
    for (const k of ['roll', 'shafts', 'chips'] as const) {
        button(
            buy,
            k === 'roll' ? 'Roll · 7' : k === 'shafts' ? 'Shaft · 3' : 'Chip · 3',
            () => act(p.buy(k)),
            `buy-${k}`,
        )
    }
}
function station(site: Site) {
    const spot = sites[site]
    if (spot.beast) {
        const foe = spot.beast
        heading(spot.title, challenges[foe], 'bell')
        const fuel = p.style === 'Blade' ? '' : ` · ${p.ammunition} shots`
        add('p', `${p.build} · ${p.style} · ${p.health} health${fuel}`)
        add('small', 'Borrowed · Loose cargo at risk')
        if (foe === 'Prize bout') {
            add('p', 'The blue archer shoots every fourth beat.')
        }
        if (foe === 'Malt rook') {
            add('p', 'Answer swings first. Survivors hit back.')
        }
        const actions = row()
        button(
            actions,
            'Sleeves',
            () => {
                hud = 'kit'
                paint()
            },
            'borrow',
        )
        button(actions, p.pole ? 'Brace & fight' : 'Fight', () => start(seeds[foe]), 'engage', true)
    } else if (site === 'wheel') {
        heading('Signal wheel', p.installed ? 'The ferry sails for Bellwick.' : 'One waxed pole turns the wheel.')
        if (p.installed) {
            const actions = row()
            if (p.passengers < 3) {
                link(actions, 'nell', 'Bring passengers', true)
            }
            link(actions, 'boat', 'Board ferry', p.passengers === 3)
        } else if (p.pole || p.brass) {
            button(
                row(),
                p.pole ? 'Fit pole' : 'Spend brass · fit pole',
                () => {
                    const line = p.fit()
                    fx.knock(true, 3, true)
                    fx.sound('small', 0.84, 0.12)
                    act(line)
                },
                'fit',
                true,
            )
        } else {
            const path = row()
            link(path, 'bench', 'Make pole')
            link(path, 'prize', 'Win brass')
            link(row(), 'nell', 'Three need passage · Nell pays')
        }
    } else if (site === 'boat') {
        heading(
            'Bellwick',
            p.installed
                ? `${p.passengers} of 3 passengers supplied. Sail any time.`
                : 'No signal. The wheel needs a flag.',
        )
        const actions = row()
        if (p.installed) {
            button(
                actions,
                p.passengers ? 'Cross to Bellwick' : 'Sail alone',
                () => {
                    state.sailing = 0.001
                    state.site = undefined
                    paint()
                },
                'sail',
                p.passengers === 3,
            )
        } else {
            link(actions, 'wheel', undefined, true)
        }
        if (p.passengers < 3) {
            link(actions, 'nell', 'Outfit crew', true)
            const wanted = add('div')
            wanted.id = 'recipe'
            for (const k of ['roll', 'shafts', 'scale'] as const) {
                if (!p.sold[k]) {
                    wanted.insertAdjacentHTML('beforeend', picture(k) + bids[k].units)
                }
            }
        }
    } else if (site === 'nell') {
        trade()
    } else if (site === 'cart') {
        heading('Straight wood', `${p.cart} in cart · ${p.free} free places`)
        const actions = row()
        if (p.cart && p.free) {
            button(actions, 'Load cart wood', () => act(p.load()), 'load', true)
        } else if (!p.cart && p.free) {
            job(actions, 'cut', 'Cut wood')
        }
        if (!p.free && !p.stock.wood) {
            add('p', 'Bag full. Drop something or sell to Nell.')
        }
        if (p.stock.wood) {
            if (!p.sold.wood) {
                link(actions, 'nell', 'Sell four')
            }
            link(actions, 'bench')
        }
    } else if (site === 'stem' || site === 'cap') {
        const active = site === 'cap'
        heading(active ? 'Sleeping cap' : 'Lined stem', `${p.flask.sap} / 10 sap · Axe and flask`)
        const actions = row()
        if (p.flask.full) {
            link(actions, 'bench', 'Wax pole', true)
        } else if (active && p.build !== 'Pure' && p.visits < 2) {
            add('p', `Scout twice or borrow Pure. Visits ${p.visits}/2.`)
            button(actions, 'Borrow sleeves', () => {
                hud = 'kit'
                paint()
            })
            link(actions, 'stem')
        } else if (active) {
            job(actions, 'cap', 'High', true)
            job(actions, 'cap', 'Low')
            add('p', 'Gold cuts softly. Catch late for double.')
            fx.sound(p.flask.soft ? 'high' : 'low')
        } else {
            job(actions, 'stem', 'Draw sap')
            link(actions, 'cap', 'Try the cap')
        }
    } else if (site === 'bench') {
        heading('Hot knife & jig')
        const recipe = add('div')
        recipe.id = 'recipe'
        recipe.innerHTML = `${picture('wood')}${p.stock.wood} + ${picture('sap')}${p.flask.sap}/10 = ${picture('pole')}`
        const actions = row()
        if (p.pole) {
            link(actions, 'wheel', 'Fit pole', true)
        } else {
            if (!p.stock.wood) {
                link(actions, 'cart')
            }
            if (!p.flask.full) {
                link(actions, 'stem')
            }
            if (p.stock.wood && p.flask.full) {
                job(actions, 'wax', 'Wax pole')
            }
            if (p.stock.wood) {
                job(actions, 'bind', 'Bind shafts')
            }
        }
    } else if (site === 'field') {
        heading('Low field', 'Borrow a hook. One sheaf bakes five.')
        const actions = row()
        if (p.free) {
            job(actions, 'reap', 'Cut sheaves')
            if (p.free >= 5) {
                button(
                    actions,
                    'One · 12s',
                    () => {
                        struck = -1
                        act(p.start('reap'))
                        p.lots = 1
                    },
                    'one',
                )
            }
        } else {
            add('p', 'Bag full. Bake or leave a sheaf.')
        }
        link(actions, 'oven')
    } else {
        heading('Common oven', `Peel ready · ${p.stock.sheaf} sheaves · ${p.stock.roll} rolls`)
        const actions = row()
        if (p.stock.sheaf) {
            job(actions, 'bake', 'Bake five')
        } else {
            link(actions, 'field')
        }
        link(actions, 'nell', 'Sell five')
    }
}
function paint() {
    panel.replaceChildren()
    vitals.replaceChildren()
    tick = undefined
    progress = undefined
    say.textContent = ''
    panel.hidden = false
    bar.hidden = Boolean(p.game ?? state.sailing)
    markers.hidden = Boolean(p.game ?? hud ?? p.job ?? state.sailing)
    markers.classList.toggle('map', state.overview)
    find('#map span').textContent = state.overview ? 'Return' : 'Map'
    find('#bag span').textContent = `Bag ${12 - p.free}/12`
    kit.textContent = 'Sleeves'
    badge(kit, 'bell')
    if (p.game) {
        fight()
    } else if (hud === 'bag') {
        satchel()
    } else if (hud === 'kit') {
        sleeves()
    } else if (state.sailing) {
        if (ended) {
            add('h2', 'Bellwick')
            const aboard = quantity(p.passengers, 'passenger')
            const purse = quantity(p.stock.coins, 'coin')
            add('p', `${aboard} · ${purse} · ${quantity(p.stock.roll, 'Hearth roll')}`)
            add('p', `Cutting ${p.marks.Cutting} · Binding ${p.marks.Binding} · Baking ${p.marks.Baking}`)
            add('p', 'Sleeves returned. The town opens fresh.')
            const actions = row()
            button(actions, 'First island', () => {
                location.href = '/island.html'
            })
            button(
                actions,
                'Enter Bellwick',
                () => {
                    location.href = '/old-world.html?skip'
                },
                'enter',
                true,
            )
        } else {
            panel.hidden = true
        }
    } else if (p.job) {
        work(p.job)
    } else if (state.site) {
        station(state.site)
    } else {
        panel.hidden = true
    }
}

// Preserve the coast on a narrow map. Fan short leaders out to clear the island.
const callout: Record<Site, [number, number]> = {
    boat: [0.59, -173],
    wheel: [0.4, -132],
    latch: [0.72, -100],
    prize: [0.87, -45],
    oven: [0.19, -103],
    field: [0.1, -56],
    cart: [0.12, 9],
    cap: [0.16, 108],
    bench: [0.36, -27],
    nell: [0.55, 15],
    stem: [0.37, 145],
    rook: [0.61, 115],
    ram: [0.86, 73],
}
const pins = keys.map((key) => {
    const a = sites[key]
    const node = button(markers, a.title, () => go(key), `pin-${key}`)
    return { key, node, x: 0, y: 0, show: false }
})
function position() {
    if (markers.hidden === true) {
        return
    }
    for (const pin of pins) {
        const { key, node } = pin
        const a = sites[key]
        const mapMode = state.overview
        const range = Math.hypot(a.x - w.x, a.z - w.z)
        const visible = mapMode || (!state.site && (range < 6.9 || key === 'wheel' || (key === 'boat' && p.installed)))
        const h = mapMode ? 0 : key === 'wheel' ? 5.5 : a.h
        const projected = view.project(a.x, h, a.z)
        const x = Math.round(view.sx)
        const y = Math.round(view.sy)
        pin.show = visible && projected && x >= 31 && x <= view.width - 31 && y > 97 && y < view.height - 110
        pin.x = x
        pin.y = y
        if (mapMode) {
            pin.show = true
            if (view.width < 930) {
                const [u, v] = callout[key]
                pin.x = Math.round(view.width * u)
                pin.y = Math.round(view.height * 0.5 + v * Math.min(view.width / 390, view.height / 610))
                ink.beginPath()
                ink.moveTo(x, y)
                ink.lineTo(pin.x, pin.y)
                ink.lineWidth = 3
                ink.strokeStyle = '#221807b0'
                ink.stroke()
                ink.lineWidth = 1.3
                ink.strokeStyle = '#ffd981'
                ink.stroke()
            } else if (key === 'bench') {
                pin.y -= 40
            }
        } else {
            for (const other of pins) {
                if (other === pin) {
                    break
                }
                if (other.show && Math.abs(other.x - x) < 104 && Math.abs(other.y - y) < 38) {
                    pin.show = false
                }
            }
        }
        node.hidden = !pin.show
        if (pin.show) {
            node.style.left = `${pin.x}px`
            node.style.top = `${pin.y}px`
        }
    }
}
let originX = 0
let originY = 0
let tilt = 0
let yaw = 0
let dragged = false
canvas.addEventListener('pointerdown', (e) => {
    originX = e.clientX
    originY = e.clientY
    tilt = state.pitch
    yaw = state.yaw
    dragged = false
    canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', (e) => {
    if (!canvas.hasPointerCapture(e.pointerId) || p.game || state.overview || state.sailing || p.job) {
        return
    }
    const dx = e.clientX - originX,
        dy = e.clientY - originY
    if (Math.hypot(dx, dy) > 5) {
        if (state.site) {
            state.site = undefined
            paint()
        }
        dragged = true
        state.yaw = yaw - dx * 0.007
        state.pitch = clamp(tilt - dy * 0.005, 0.13, 1.29)
    }
})
canvas.addEventListener('wheel', (e) => {
    state.zoom = clamp(state.zoom - e.deltaY * 0.001, 0.52, 1.62)
})
canvas.addEventListener('pointerup', (e) => {
    if (dragged || p.game || state.sailing) {
        return
    }
    if (hud || state.site) {
        close()
        return
    }
    const x = e.clientX,
        y = e.clientY
    let best = Infinity
    let target: Site | undefined
    for (const key of keys) {
        const a = sites[key]
        if (!view.project(a.x, a.h * 0.52, a.z)) {
            continue
        }
        const radius = Math.max(22, (view.f * (key === 'wheel' ? 2.89 : 1)) / view.depth)
        const d = Math.hypot(
            (x - view.sx) / radius,
            (y - view.sy) / Math.max(radius, (a.h * 0.48 * view.f) / view.depth),
        )
        if (d < 1 && d < best) {
            best = d
            target = key
        }
    }
    if (target) {
        go(target)
        return
    }
    const u = (x - view.width / 2) / view.f,
        v = (y - view.height / 2) / view.f
    const length = view.y / (view.sp + v * view.cp)
    if (length > 0) {
        const front = view.cp - v * view.sp
        w.walk(view.x + length * (u * view.co + front * view.si), view.z + length * (u * view.si - front * view.co))
        state.overview = false
        paint()
    }
})
let quiet = false
function audio() {
    if (!touched && !quiet) {
        touched = true
        combatSound.wake()
    }
}
document.addEventListener('pointerdown', audio)
document.addEventListener('click', audio, true)
sound.addEventListener('click', () => {
    quiet = combatSound.toggle()

    badge(sound, quiet ? 'quiet' : 'sound')
    sound.setAttribute('aria-label', quiet ? 'Enable sound' : 'Mute sound')
})
badge(sound, 'sound')
badge(find('#sun'), 'sun')
bag.addEventListener('click', () => {
    hud = hud === 'bag' ? undefined : 'bag'
    selected = undefined
    paint()
})
kit.addEventListener('click', () => {
    hud = hud === 'kit' ? undefined : 'kit'
    paint()
})
map.addEventListener('click', () => {
    state.overview = !state.overview
    hud = undefined
    if (!p.job) {
        state.site = undefined
    }
    state.yaw = 0
    state.zoom = 1
    state.pitch = 0.38
    paint()
})
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !p.game && !state.sailing) {
        close()
    }
})
function update(dt: number) {
    now += dt
    if (expires <= now && say.textContent) {
        say.textContent = ''
    }
    const strides = Math.floor(w.steps)
    const arrived = w.move(dt)
    output.environment('island', now, Boolean(p.game && !p.verdict))
    if (Math.floor(w.steps) !== strides) {
        const ground = w.z < -7 ? 'planks' : w.z > 6 ? 'shallows' : w.x < -7 ? 'grass' : 'earth'
        output.send([cue(step(ground, p.pole || !p.free), 'ground', 0, 0.8, strides % 2 ? 1 : 0.92)])
    }
    if ((grounded || pile.length > 0) && !nearby()) {
        grounded = false
        pile = []
    }
    if (arrived) {
        if (arrived === 'cap') {
            p.visits++
        }
        state.site = arrived
        hud = undefined
        state.overview = false
        paint()
    }
    if (p.job) {
        const j = p.job
        p.remaining -= dt
        if (progress) {
            progress.value = p.total - p.remaining
        }
        const contact = Math.floor((p.total - p.remaining) / (j === 'cap' ? beat : 0.9))
        if (contact > struck && (j !== 'cap' || contact < 2)) {
            fx.knock(j !== 'wax', contact % 4, false)
            struck = contact
            knock()
        }
        if (j === 'cap' && !hud) {
            const ready = p.remaining <= p.total - p.flask.ripe
            const b = find('#catch')
            b.classList.toggle('hot', ready)
            if (ready && b.textContent === 'Catch') {
                b.textContent = 'Catch ×2'
                fx.sound('ripe')
            }
        }
        if (p.remaining <= 0) {
            const message = p.finishLot()
            if (j === 'stem' || j === 'cap') {
                fx.sound(p.flask.full ? 'full' : 'drop')
            } else {
                fx.knock(false, 1, !p.job)
            }
            struck = -1
            act(message)
        }
    }
    if (p.game && !p.verdict) {
        shotClock += dt
        if (shotClock >= beat) {
            shotClock -= beat
            const food = p.game.left.food
            p.step()
            const g = p.game
            const result = p.last
            if (result) {
                settle(result)
                combatSound.play(g, result, 'wait', g.left.food < food, !p.ammunition)
            }
            paint()
            if (!p.verdict && p.message) {
                note(p.message, 1)
            }
        }
        state.fraction = shotClock / beat
        if (tick) {
            tick.style.transform = `scaleX(${state.fraction})`
        }
    }
    if (state.sailing && !ended) {
        state.sailing += dt
        if (state.sailing >= 9) {
            ended = true
            paint()
        }
    }
}
function stage() {
    const stageName = new URLSearchParams(location.search).get('stage')
    if (stageName === 'map') {
        state.overview = true
    }
    if (stageName === 'cooking') {
        p.stock.sheaf = 1
        state.site = 'oven'
        w.x = -6
        w.z = -4
        p.start('bake')
    }
    if (stageName === 'full') {
        p.load()
        hud = 'bag'
    }
    if (stageName === 'pole' || stageName === 'wheel') {
        p.pole = true
    }
    if (stageName === 'boat' || stageName === 'crossing') {
        p.installed = true
    }

    if (stageName === 'fight' || stageName === 'loss' || stageName === 'brass') {
        state.site = stageName === 'brass' ? 'prize' : 'ram'
        const a = sites[state.site]
        w.x = a.x
        w.z = a.z + 1
        if (stageName === 'brass') {
            p.brass = true
            state.site = 'wheel'
            w.x = -2
            w.z = -5
        } else {
            start(seeds['Kiln ram'])
            if (stageName === 'loss') {
                for (let i = 0; i < 11; i++) {
                    p.step()
                }
            }
        }
    }
    if (stageName === 'crossing') {
        state.sailing = 0.01
    }
    if (stageName === 'kit') {
        hud = 'kit'
    }
    if (stageName === 'oven') {
        p.stock.sheaf++
    }
    if (stageName === 'bench') {
        p.stock.wood = 1
        p.flask.sap = 10
    }
    if (stageName === 'nell') {
        p.load()
    }
    for (const key of keys) {
        if (key === stageName) {
            w.x = sites[key].x
            w.z = sites[key].z + 1
            state.site = key
        }
    }
    paint()
    if (!stageName) {
        note('Bellwick needs a flag.', 9)
    }
}
stage()
let last = 0
function frame(ms: number) {
    const elapsed = last ? (ms - last) / 1000 : 0
    last = ms
    if (!document.hidden) {
        const dt = clamp(elapsed, 0, 0.3)
        update(dt)
        draw(dt)
        position()
    }
    requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
