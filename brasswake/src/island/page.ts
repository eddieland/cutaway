import { bagSize, shotLimit } from '../bag/carry.ts'
import { name } from '../bag/run.ts'
import { arms, builds, flareCharge, styles } from '../combat/bout.ts'
import type { Build, Order } from '../combat/bout.ts'
import { forecast } from '../combat/forecast.ts'
import { noise } from '../combat/noise.ts'
import { workshop } from '../knock.ts'
import { gate } from '../menus/gate.ts'
import { button as menuButton, cues, icon as picture, slot } from '../menus/index.ts'
import type { Icon } from '../menus/index.ts'
import { identify, price, sizeKey, still, volume } from '../menus/roll.ts'
import { clamp } from '../mesh.ts'
import { beat } from '../skills/cut.ts'
import { note as cue } from '../sound/mix.ts'
import { Output } from '../sound/output.ts'
import { step } from '../sound/voices.ts'
import { canExplore } from './explore.ts'
import { bids, goods, lotLimit, orders, Passage, prices, seeds } from './passage.ts'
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
if (!(sound instanceof HTMLButtonElement)) {
    throw new TypeError('Missing sound control')
}
find('.keys').prepend(sizeKey())
find('#title').insertAdjacentHTML('afterbegin', gate)
map.insertAdjacentHTML('afterbegin', picture('map'))
bag.insertAdjacentHTML('afterbegin', picture('bag'))
const output = new Output()
const combatSound = noise(output)
const fx = workshop(output)
const touch = cues(fx)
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
    'Malt rook': 'Practice for the pole prize. Answer when the wings lift.',
    'Kiln ram': 'Practice for the prize. Step back as the forefeet rise.',
    'Prize bout': 'Win brass for the pole. Outscore mudPie against the ram.',
    'Fen latch': 'Win a scale for the diver’s fare. Answer the nip. Back from the crush.',
}
let hud: 'bag' | 'kit' | undefined
let now = 0
let expires = 0
let sceneLine = 0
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
let selected: { good: Good; index: number } | undefined
function quantity(n: number, unit: string) {
    return `${n} ${unit}${n === 1 ? '' : 's'}`
}
// Only the current purpose. Recompute it after a loss, trade or dropped tool as well as a success.
const opening = [
    'I’ve got mail for Bellwick.\nThere goes my ferry!',
    'I missed it! The wheel can call the ferry back.',
    'The wheel’s broken. It needs a flagpole to call the ferry.',
    'Choose at the wheel.\nCraft a pole or beat the archer\nto call the ferry.',
]
function aim() {
    if (state.opening) {
        return opening[sceneLine] ?? ''
    }
    if (state.sailing) {
        return ended ? 'Mail delivered to Bellwick.' : 'Mail aboard · Bound for Bellwick'
    }
    if (state.overview && !hud && !p.job) {
        if (p.installed) {
            return `Ferry · ${p.passengers} booked`
        }
        if (p.pole || p.brass) {
            return p.pole ? 'Fit pole at wheel' : 'Buy pole at wheel'
        }
        return p.flask.sap || p.stock.wood
            ? `Pole · Wood ${p.stock.wood} · Sap ${p.flask.sap}/10`
            : 'Fix wheel for ferry'
    }
    if (p.game && !p.verdict) {
        return ''
    }
    if (p.installed) {
        return state.away
            ? 'Wheel fixed · The ferry is coming back!'
            : `Ferry here · ${p.passengers} booked\nBoard for Bellwick`
    }
    if (p.pole || p.brass) {
        return p.pole
            ? 'Flagpole ready · Fix the wheel to call the ferry.'
            : 'Brass won · Buy the ferry pole at the wheel.'
    }
    if (grounded && nearby()) {
        return 'Pole on ground · Lift it for the wheel.'
    }
    if (state.site === 'nell' || state.site === 'boat') {
        return `${p.passengers} booked · Fix the wheel for the ferry.`
    }
    if (state.site === 'prize') {
        return p.game ? 'No ferry pole yet · Retry or craft one.' : 'Buy a pole to call the ferry.'
    }
    if (p.game && (p.foe === 'Malt rook' || p.foe === 'Kiln ram')) {
        return 'Practice over · Win a pole in the prize bout.'
    }
    if (state.site === 'wheel') {
        return 'The flag belongs in that gap.'
    }
    if (p.job === 'wax') {
        return p.shared ? 'The miller is helping with the flagpole.' : 'Making the missing pole for the wheel.'
    }
    if (p.job === 'bind') {
        return p.booked('shafts') ? 'Binding bow shots.' : `${bids.shafts.units} shafts buy the ranger a seat at Nell’s.`
    }
    if (state.site === 'field' || state.site === 'oven') {
        return p.booked('roll')
            ? 'Miller booked · Bake bread for the road.'
            : p.stock.roll >= bids.roll.units
              ? 'Rolls ready · Book the miller at Nell’s.'
              : `Miller’s fare · ${p.stock.sheaf} sheaves · ${p.stock.roll}/${bids.roll.units} rolls`
    }
    if (p.stock.scale && !p.sold.scale) {
        return 'Scale won · Book the diver at Nell’s.'
    }
    if (p.flask.full) {
        return p.stock.wood ? 'Wood and sap ready. Make the missing pole.' : 'Sap ready · Get wood for the flagpole.'
    }
    if (p.stock.wood || p.flask.sap || state.site === 'stem' || state.site === 'cap' || state.site === 'bench') {
        return `Ferry flagpole · ${p.stock.wood ? 'Wood ready' : 'Need wood'} · Sap ${p.flask.sap}/10`
    }
    if (p.passengers) {
        return `${p.passengers} booked · Craft or win a ferry pole.`
    }
    return opening[3] ?? ''
}
function remind() {
    expires = 0
    say.textContent = aim()
}
function note(line: string, seconds = 4) {
    if (!line) {
        return
    }
    say.textContent = line
    expires = now + seconds
}
function button(parent: HTMLElement, label: string, action: () => void, id = '', hot = false) {
    const b = menuButton(label)
    if (id) {
        b.id = id
    }
    if (hot) {
        b.classList.add('bw-primary')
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
    const opener = hud === 'bag' ? bag : hud === 'kit' ? kit : map
    const keyboard = document.activeElement?.matches(':focus-visible') === true
    if (hud) {
        hud = undefined
    } else if (state.overview) {
        state.overview = false
    } else {
        state.site = undefined
        p.job = undefined
    }
    selected = undefined
    paint()
    if (keyboard) {
        opener.focus()
    }
}
function heading(title: string, info = '', sign?: Icon) {
    button(panel, '×', close, 'leave').setAttribute('aria-label', 'Close')
    const h = add('h2', title)
    if (sign) {
        h.insertAdjacentHTML('afterbegin', picture(sign))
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
    if (!p.brass && !p.pole && !p.installed && (k === 'prize' || k === 'bench')) {
        note(k === 'prize' ? 'To the yard · Win brass for the ferry pole.' : 'To the bench · Wax the ferry pole.')
    } else if (k === 'nell') {
        note('To Nell · Book a neighbor’s seat.')
    } else if (k !== 'wheel' && k !== 'boat') {
        note(`${sites[k].title} · ${aim()}`)
    }
}
function link(parent: HTMLElement, k: Site, label = sites[k].title, hot = false) {
    return button(parent, label, () => go(k), `to-${k}`, hot)
}
function act(line: string) {
    paint()
    note(line)
}
function job(parent: HTMLElement, key: Job, title: string, high = false) {
    const end = p.lotCount(key) * p.lotTime(key)
    const caption = key === 'cap' || end === 0 ? title : `${title} · ${Number(end.toFixed(1))}s`
    const b = button(
        parent,
        caption,
        () => {
            struck = -1
            act(p.start(key, high))
        },
        high ? 'high' : key === 'cap' ? 'low' : `work-${key}`,
        !p.check(key) && key !== 'cap' && (key !== 'bind' || !p.flask.full),
    )
    if (key === 'cap' && high === p.flask.soft) {
        b.insertAdjacentHTML('afterbegin', picture('bell'))
        b.classList.add('bw-primary')
    }
    return b
}
const purpose: Record<Good, string> = {
    axe: 'Draw sap at the stem.',
    flask: 'Ten drops to wax a pole.',
    coins: 'Buy supplies from Nell.',
    roll: `Eat to restore health, or sell ${bids.roll.units}.`,
    wood: `Keep one for the pole or sell ${bids.wood.units}.`,
    shafts: `Spend one per bow shot or sell ${bids.shafts.units}.`,
    chips: 'Spend one per Spark shot.',
    sheaf: `Bake ${bids.roll.units} rolls at the oven.`,
    scale: 'Sell to Nell for passage.',
}
function drawing(k: Good): Icon {
    return k === 'flask' && p.flask.sap ? 'sap' : k
}
function selectGood(good: Good, index: number) {
    selected = { good, index }
    paint()
}
function satchel() {
    heading(
        `Satchel · ${bagSize - p.free} / ${bagSize}`,
        `Bread ${p.stock.roll} · ${quantity(p.stock.coins, 'coin')} · ${p.health} health`,
    )
    const slots = add('div', '', 'slots grid')
    let places = 0
    for (const k of goods) {
        const first = places
        const limit = k === 'coins' ? Infinity : k === 'shafts' || k === 'chips' ? shotLimit : 1
        for (let n = p.stock[k]; n > 0; n -= limit) {
            const count = k === 'flask' ? p.flask.sap : Math.min(n, limit)
            const title = drawing(k) === 'sap' ? 'Sap flask' : kind[k]
            const item = slot(title, drawing(k), limit > 1 || k === 'flask' ? count : undefined)
            const index = places - first
            const last = n <= limit
            item.id = `place-${k}-${index}`
            item.setAttribute(
                'aria-pressed',
                String(selected?.good === k && (last ? selected.index >= index : selected.index === index)),
            )
            identify(item, title, purpose[k], true)
            item.addEventListener('click', () => selectGood(k, index))
            slots.append(item)
            places++
        }
    }
    for (let n = places; n < bagSize; n++) {
        const empty = slot('Empty place')
        empty.disabled = true
        slots.append(empty)
    }
    const shoulder = add('p', p.pole ? 'Shoulder · Waxed pole' : 'Shoulder · Free', 'shoulder')
    if (p.pole) {
        shoulder.insertAdjacentHTML('afterbegin', picture('pole'))
    }
    const k = selected?.good
    if (k && p.stock[k]) {
        add('p', k === 'flask' ? `Sap · ${p.flask.sap} / 10` : kind[k], 'selection')
        const actions = row()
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
                true,
            )
        }
        if (k === 'wood' || k === 'flask') {
            link(actions, 'bench', 'Ferry pole')
        }
        if (k === 'axe') {
            link(actions, 'stem')
        }
        if (k === 'sheaf') {
            link(actions, 'oven')
        }
        link(actions, 'nell', 'Trade for seats')
    } else {
        add('p', `Cutting ${p.marks.Cutting} · Baking ${p.marks.Baking} · Binding ${p.marks.Binding} · Wear ${p.wear}`)
    }
    if (!p.free && p.stock.wood >= bids.wood.units && !p.sold.wood && !k) {
        link(row(), 'nell', `Earn ${bids.wood.pay} · Sell Nell ${bids.wood.units} lengths`)
    } else if (!k && !grounded && !p.job && !p.installed) {
        if (p.pole || p.brass) {
            link(row(), 'wheel', 'Call ferry · Fix wheel')
        } else {
            const routes = row()
            link(routes, 'bench', 'Craft pole')
            link(routes, 'prize', 'Win pole')
        }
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
    heading('Sleeves on loan', 'Practice stays here. Your seal stays safe.')
    const choices = row()
    choices.classList.add('rack')
    const choicesOfBuild: Build[] = ['Pure', 'Half', 'Round']
    for (const type of choicesOfBuild) {
        const choice = button(
            choices,
            type,
            () => {
                p.build = type
                paint()
            },
            type,
        )
        choice.insertAdjacentHTML('beforeend', `<span>${picture('bell')}${builds[type].bells}</span>`)
        choice.setAttribute('aria-label', `${type} · ${quantity(builds[type].bells, 'bell')}`)
        choice.setAttribute('aria-pressed', String(p.build === type))
    }
    const weapons = row()
    weapons.classList.add('rack')
    for (const s of styles) {
        const weapon = button(
            weapons,
            s,
            () => {
                p.style = s
                paint()
            },
            s,
        )
        weapon.setAttribute('aria-pressed', String(p.style === s))
        weapon.insertAdjacentHTML('afterbegin', picture(s === 'Blade' ? 'knife' : s === 'Bow' ? 'bow' : 'rod'))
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
function start(seedValue: number, wager = false) {
    const foe = state.site && sites[state.site].beast
    if (!foe) {
        return
    }
    seed = seedValue
    const error = p.engage(foe, seed, wager)
    if (!error && p.game) {
        combatSound.play(p.game)
    }
    shotClock = 0
    state.fraction = 0
    act(error)
}
function score(title: string, hp: number, max: number) {
    const side = document.createElement('div')
    side.innerHTML = `<strong>${title}</strong> <b>${hp} / ${max}</b><progress max="${max}" value="${hp}"></progress>`
    const mark = document.createElement('small')
    side.append(mark)
    vitals.append(side)
    return (due: number, first = false) => {
        mark.textContent = first ? 'First!' : due === 1 ? 'Next!' : `In ${due}`
        mark.classList.toggle('now', due === 1)
    }
}
function fight() {
    if (!p.game) {
        return
    }
    const g = p.game
    const a = g.left,
        b = g.right
    const race = g.guest ? `You ${55 - b.hp - g.points}  ·  mudPie ${g.points}  ·  Target ${p.target}` : ''
    if (p.verdict) {
        add('h2', race && p.verdict === 'Won' ? 'Won against the archer' : p.verdict)
        add('p', p.message)
        if (race) {
            add('p', race)
        }
        add('p', `Retry with ${p.health}/${a.max} health · ${quantity(p.stock.roll, 'roll')}`)
        const actions = row()
        const retryWager = p.wager && !p.brass
        button(actions, retryWager ? 'Retry · 34' : 'Retry · same dice', () => start(seed, retryWager), 'retry')
        if (retryWager) {
            button(actions, 'Pole only · 28', () => start(seed), 'lower')
        }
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
                'Book diver · Sell scale',
                () => {
                    p.game = undefined
                    go('nell')
                },
                'cash',
                true,
            )
        } else if (!p.installed && (p.brass || p.pole)) {
            button(
                actions,
                p.pole ? 'Fix ferry wheel · Fit pole' : 'Call ferry · Take brass to wheel',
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
    const heavy = b.weapon === 'Hoof' || b.weapon === 'Crush'
    const mine = score('You', a.hp, a.max)
    const tickLabel = document.createElement('div')
    tickLabel.innerHTML = `Tick<strong>${g.beat}</strong>`
    vitals.append(tickLabel)
    const foe = score(p.foe === 'Prize bout' ? 'Kiln ram' : p.foe, b.hp, b.max)
    const event = add('h2', '', 'forecast')
    const orderLine = add('p', '', 'order')
    function preview(queued = '') {
        const intent = g.preview(p.order, 'wait')
        const next = forecast(intent, g.beat)
        event.textContent = next.warning || `Their swing in ${next.right}`
        mine(next.left, intent.a.first)
        foe(next.right)
        const hit = p.last
        const impact =
            hit && (hit.a.attempt || hit.b.attempt) ? `Dealt ${hit.a.damage} · Took ${hit.b.damage}` : 'Auto attack'
        orderLine.textContent = queued ? `Tick ${g.beat + 1} · ${queued} queued` : p.message || impact
        return next
    }
    const { left, right } = preview()
    if (race) {
        add('p', `${p.wager ? 'Pole + ranger' : 'Ferry pole'} · ${race}`)
    }
    if (heavy) {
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
    function order(id: Order, label: string, sign: Icon, enabled = true, due = false, count = '') {
        function choose() {
            if (p.order !== id) {
                combatSound.seat()
            }
            p.order = id
            for (const el of actions.children) {
                el.classList.remove('live')
                el.setAttribute('aria-pressed', String(el.id === id))
            }
            preview(label)
        }
        const node = button(actions, label, choose, id)
        // Commit on contact. A tick can change between the press and release.
        node.addEventListener('pointerdown', (e) => {
            if (enabled && e.button === 0) {
                choose()
            }
        })
        node.disabled = !enabled
        node.setAttribute('aria-pressed', 'false')
        node.classList.toggle('live', due && enabled)
        node.insertAdjacentHTML('afterbegin', picture(sign) + (count ? `<b>${count}</b>` : ''))
    }
    order('answer', 'Answer', 'bell', a.bells > 0 && !a.muted, right === 1 && (!heavy || !a.tile), String(a.bells))
    order('eat', 'Bread', 'roll', a.food > 0 && a.hp < a.max, right !== 1 && a.hp <= 8, String(a.food))
    order(
        'flare',
        'Flare',
        'flare',
        a.charge === flareCharge && !a.armed,
        right !== 1 && a.hp > 8,
        a.armed ? 'On' : `${a.charge}/${flareCharge}`,
    )
    order('back', 'Back', 'back', a.tile > 0, right === 1 && heavy)
    order('close', 'Close', 'close')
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
    heading(`Nell · ${quantity(p.stock.coins, 'coin')}`, 'Earn coins or give a neighbor passage.')
    const source = { roll: 'field', shafts: 'bench', scale: 'latch', wood: 'cart' } as const
    const goodsLabel = { wood: 'wood', roll: 'rolls', shafts: 'shafts', scale: 'scale' }
    const benefit = { wood: 'Purse', roll: 'Miller', shafts: 'Ranger', scale: 'Diver' }
    for (const k of orders) {
        if (!p.booked(k)) {
            const b = bids[k]
            const ready = p.stock[k] >= b.units
            const title = ready ? 'sell' : 'find'
            const offer = button(
                row(),
                `${benefit[k]} · ${title} ${b.units} ${goodsLabel[k]}`,
                () => {
                    if (ready) {
                        act(p.sell(k))
                    } else {
                        go(source[k])
                    }
                },
                `sell-${k}`,
                ready,
            )

            offer.classList.add('offer')
            offer.insertAdjacentHTML('afterbegin', picture(drawing(k)))
            price(offer, b.pay)
            identify(offer, kind[k], purpose[k], true)
        }
    }
    if (p.installed) {
        link(row(), 'boat', 'Return to ferry')
    }
    const buy = row()
    for (const k of ['roll', 'shafts', 'chips'] as const) {
        const item = button(
            buy,
            k === 'roll' ? 'Buy roll' : k === 'shafts' ? 'Buy shaft' : 'Buy chip',
            () => act(p.buy(k)),
            `buy-${k}`,
        )
        price(item, prices[k])
        identify(item, kind[k], purpose[k], true)
    }
}
function station(site: Site) {
    const spot = sites[site]
    if (spot.beast) {
        const foe = spot.beast
        heading(spot.title, challenges[foe], 'bell')
        const fuel = p.style === 'Blade' ? '' : ` · ${p.ammunition} shots`
        add('p', `${p.build} · ${p.style} · ${p.health} health${fuel}`)
        add('small', 'Loose cargo at risk')
        const canBet = foe === 'Prize bout' && !p.booked('shafts') && !p.brass && !p.installed && !p.pole
        if (foe === 'Prize bout') {
            add('p', 'The blue archer shoots every 4 ticks.')
            if (canBet) {
                add('p', 'Fall short and win nothing.')
            }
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
        button(
            actions,
            foe === 'Prize bout' ? 'Pole money · Deal 28' : p.pole ? 'Brace & fight' : 'Fight',
            () => start(seeds[foe]),
            'engage',
            true,
        )
        if (canBet) {
            button(row(), 'Pole + ranger’s seat · Risk 34', () => start(seeds[foe], true), 'wager')
        }
    } else if (site === 'wheel') {
        heading(
            'Ferry wheel',
            p.installed ? 'The ferry sails for Bellwick.' : 'Call the ferry from Bellwick. Replace the missing pole.',
        )
        if (p.installed) {
            const actions = row()
            link(actions, 'boat', 'Board for Bellwick', true)
            if (p.passengers < 3) {
                link(actions, 'nell', 'Bring neighbors')
            }
        } else if (p.pole || p.brass) {
            button(
                row(),
                p.pole ? 'Call ferry · Fit flagpole' : 'Call ferry · Buy pole with brass',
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
            link(row(), 'bench', 'Craft a flagpole · Wood + sap')
            link(row(), 'prize', 'Win a flagpole · Beat the archer')
            link(row(), 'nell', 'Optional seats · Sell to Nell')
        }
    } else if (site === 'boat') {
        heading(
            'Bellwick',
            p.installed
                ? `${p.passengers} of 3 passengers supplied. Sail any time.`
                : 'Call the ferry from town. The wheel needs a flagpole.',
        )
        const actions = row()
        if (p.installed) {
            const sail = button(
                actions,
                state.away ? 'Ferry approaching' : p.passengers ? 'Cross to Bellwick' : 'Sail alone to Bellwick',
                () => {
                    state.sailing = 0.001
                    state.site = undefined
                    paint()
                },
                'sail',
                true,
            )
            sail.disabled = state.away > 0
        } else {
            link(actions, 'wheel', 'Call ferry · Fix wheel', true)
        }
        if (p.passengers < 3) {
            link(actions, 'nell', 'Book a neighbor · Nell')
            const wanted = add('div')
            wanted.id = 'recipe'
            for (const k of ['roll', 'shafts', 'scale'] as const) {
                if (!p.booked(k)) {
                    wanted.insertAdjacentHTML('beforeend', picture(k) + bids[k].units)
                }
            }
        }
    } else if (site === 'nell') {
        trade()
    } else if (site === 'cart') {
        heading('Wood for the flagpole', `Keep one length · ${p.cart} in cart · ${p.free} free`)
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
            if (!p.sold.wood && p.stock.wood >= bids.wood.units) {
                link(actions, 'nell', `Earn ${bids.wood.pay} · Sell ${bids.wood.units}`)
            }
            link(actions, 'bench', 'Craft flagpole')
        }
    } else if (site === 'stem' || site === 'cap') {
        const active = site === 'cap'
        heading(active ? 'Sleeping cap' : 'Lined stem', 'Seal the flagpole with ten drops of sap.')
        const actions = row()
        if (p.flask.full) {
            link(actions, 'bench', 'Wax the ferry pole', true)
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
            link(actions, 'cap', 'Faster sap · Try the cap')
        }
    } else if (site === 'bench') {
        heading(
            'Ferry flagpole',
            p.pole ? 'On your shoulder. Fit it to call the boat.' : 'Ferry repair · 1 wood + 10 sap',
        )
        if (p.pole) {
            link(row(), 'wheel', 'Call ferry · Fit pole to wheel', true)
        } else {
            const recipe = add('div')
            recipe.id = 'recipe'
            const sap = `${picture('sap')}${p.flask.sap}/10`
            recipe.innerHTML = `${picture('wood')}${p.stock.wood} + ${sap} = ${picture('pole')}`
            const actions = row()
            if (!p.stock.wood) {
                link(actions, 'cart', 'Get wood · Cart')
            }
            if (!p.flask.full) {
                link(actions, 'stem', 'Get sap · Stem')
            }
            if (p.stock.wood && p.flask.full) {
                job(actions, 'wax', 'Wax pole · Keep bread')
                if (!p.booked('roll') && p.stock.roll) {
                    add('p', '“Share a roll and take me too?”')
                    button(
                        row(),
                        `Pole + miller · 1 roll · ${p.lotTime('wax', true)}s`,
                        () => {
                            struck = -1
                            act(p.start('wax', false, true))
                        },
                        'share',
                    )
                }
            }
            if (p.stock.wood) {
                job(row(), 'bind', 'Bow ammo · Spend wood')
            }
        }
    } else if (site === 'field') {
        heading('Low field', `Feed the miller. One sheaf bakes ${bids.roll.units} rolls.`)
        const actions = row()
        if (p.free) {
            job(actions, 'reap', 'Cut sheaves')
            if (p.lotCount('reap') === lotLimit.reap) {
                button(
                    actions,
                    `One · ${p.lotTime('reap')}s`,
                    () => {
                        struck = -1
                        act(p.start('reap', false, false, true))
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
            job(actions, 'bake', `Bake ${bids.roll.units}`)
        } else {
            link(actions, 'field')
        }
        if (!p.booked('roll')) {
            link(actions, 'nell', `Book miller · Sell ${bids.roll.units}`)
        }
    }
}
function paint() {
    const focused = document.activeElement
    const previous = focused instanceof HTMLButtonElement && focused.matches(':focus-visible') ? focused.id : ''
    panel.replaceChildren()
    vitals.replaceChildren()
    tick = undefined
    progress = undefined
    remind()
    panel.hidden = false
    bar.hidden = Boolean(p.game ?? state.sailing)
    markers.hidden = Boolean(p.game ?? hud ?? p.job ?? state.sailing)
    markers.classList.toggle('map', state.overview)
    const wheel = find('#pin-wheel')
    wheel.textContent = p.installed || state.overview ? sites.wheel.title : 'Fix wheel'
    wheel.classList.toggle('bw-primary', !p.installed && !state.overview)
    find('#pin-rook').textContent = state.overview ? sites.rook.title : 'Spar rook'
    find('#map span').textContent = state.overview ? 'Return' : 'Map'
    find('#bag span').textContent = `Bag ${bagSize - p.free}/${bagSize}`
    kit.innerHTML = `${picture('bell')}Sleeves`
    kit.setAttribute('aria-expanded', String(hud === 'kit'))
    bag.setAttribute('aria-expanded', String(hud === 'bag'))
    map.setAttribute('aria-pressed', String(state.overview))
    document.body.classList.toggle('battle', Boolean(p.game))
    document.body.classList.toggle('docked', !p.game && Boolean(hud || p.job || state.site || ended))
    panel.classList.toggle('pack', hud === 'bag')
    panel.classList.toggle('shop', !hud && state.site === 'nell')
    if (p.game) {
        fight()
    } else if (hud === 'bag') {
        satchel()
    } else if (hud === 'kit') {
        sleeves()
    } else if (state.sailing) {
        if (ended) {
            add('h2', 'Bellwick post')
            const aboard = quantity(p.passengers, 'passenger')
            const purse = quantity(p.stock.coins, 'coin')
            add('p', `${aboard} · ${purse} · ${quantity(p.stock.roll, 'Hearth roll')}`)
            add('p', `Cutting ${p.marks.Cutting} · Binding ${p.marks.Binding} · Baking ${p.marks.Baking}`)
            if (p.miller || p.ranger) {
                add('p', p.miller && p.ranger ? 'Miller and ranger home.' : p.miller ? 'Miller home.' : 'Ranger home.')
            }
            add('p', 'Sleeves returned. The town opens fresh.')
            const actions = row()
            button(actions, 'First island', () => {
                location.href = '/island'
            })
            button(
                actions,
                'Enter Bellwick',
                () => {
                    location.href = '/?skip'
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
    if (previous) {
        const next = document.querySelector<HTMLButtonElement>(`#${CSS.escape(previous)}`)
        if (previous === hud) {
            panel.querySelector<HTMLButtonElement>('button:enabled:not(#leave)')?.focus()
        } else if (next && !next.disabled && next.offsetWidth > 0) {
            next.focus({ preventScroll: true })
        } else if (!panel.hidden) {
            panel.querySelector<HTMLButtonElement>('button:enabled')?.focus()
        }
    }
}

// Preserve the coast on a narrow map. Fan short leaders out to clear the island.
const callout: Record<Site, [number, number]> = {
    boat: [0.51, -236],
    wheel: [0.4, -178],
    latch: [0.74, -120],
    prize: [0.87, -60],
    oven: [0.23, -120],
    field: [0.1, -62],
    cart: [0.12, 58],
    cap: [0.16, 122],
    bench: [0.31, -4],
    nell: [0.57, 26],
    stem: [0.4, 188],
    rook: [0.66, 138],
    ram: [0.86, 76],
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
    const overWater = state.opening && !still.matches && now > 2.55 && now < 9.6
    markers.classList.toggle('crossing', overWater)
    for (const pin of pins) {
        const { key, node } = pin
        const a = sites[key]
        const mapMode = state.overview
        const range = Math.hypot(a.x - w.x, a.z - w.z)
        const visible = mapMode || (!state.site && (range < 6.9 || key === 'wheel' || (key === 'boat' && p.installed)))
        const h = mapMode ? 0 : key === 'wheel' ? 3 : a.h
        const projected = view.project(a.x, h, a.z)
        const x = Math.round(view.sx)
        const y = Math.round(view.sy)
        pin.show = visible && projected && x >= 31 && x <= view.width - 31 && y > 97 && y < view.height - 110
        pin.x = x
        pin.y = y
        if (overWater) {
            pin.show = key === 'wheel'
            pin.x = view.width / 2
            pin.y = Math.min(view.height - 152, view.height * 0.72)
        }
        if (mapMode) {
            pin.show = true
            if (view.width < 930) {
                const [u, v] = callout[key]
                pin.x = Math.round(view.width * u)
                pin.y = Math.round(view.height * 0.5 + v * Math.min(1.2, view.height / 610))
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
            node.style.setProperty('--x', `${pin.x}px`)
            node.style.top = `${pin.y}px`
        }
    }
}
let originX = 0
let originY = 0
let tilt = 0
let yaw = 0
let dragged = false
let blocked = false
// Two fingers zoom and one turns the view, as in town.
const fingers = new Map<number, PointerEvent>()
let spread = 0
function separation() {
    const [a, b] = fingers.values()
    return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0
}
function hold(e: PointerEvent) {
    originX = e.clientX
    originY = e.clientY
    tilt = state.pitch
    yaw = state.yaw
}
canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) {
        return
    }
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, e)
    dragged = fingers.size > 1
    blocked = !canExplore(!panel.hidden, state) || (dragged && blocked)
    spread = separation()
    hold(e)
    if (!blocked) {
        takeControl()
    }
})
canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId) || !canvas.hasPointerCapture(e.pointerId)) {
        return
    }
    fingers.set(e.pointerId, e)
    blocked ||= !canExplore(!panel.hidden, state)
    if (fingers.size > 1) {
        const distance = separation()
        if (!blocked && distance > 0 && spread > 0) {
            state.zoom = clamp((state.zoom * distance) / spread, 0.52, 1.62)
        }
        spread = distance
        return
    }
    const dx = e.clientX - originX,
        dy = e.clientY - originY
    if (Math.hypot(dx, dy) > 5) {
        dragged = true
        if (!blocked) {
            state.yaw = yaw - dx * 0.007
            state.pitch = clamp(tilt - dy * 0.005, 0.13, 1.29)
        }
    }
})
canvas.addEventListener('wheel', (e) => {
    if (canExplore(!panel.hidden, state)) {
        takeControl()
        state.zoom = clamp(state.zoom - e.deltaY * 0.001, 0.52, 1.62)
    }
})
function lift(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) {
        return false
    }
    const [left] = fingers.values()
    if (left) {
        hold(left)
    }
    return true
}
canvas.addEventListener('pointercancel', lift)
canvas.addEventListener('lostpointercapture', lift)
canvas.addEventListener('pointerup', (e) => {
    if (!lift(e) || dragged || e.button !== 0) {
        return
    }
    if (blocked || !canExplore(!panel.hidden, state)) {
        if (!p.game && !state.sailing && (hud || state.site)) {
            close()
        }
        return
    }
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left,
        y = e.clientY - rect.top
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
function takeControl() {
    if (state.opening) {
        state.opening = false
        remind()
    }
}
bar.addEventListener('click', takeControl, true)
markers.addEventListener('click', takeControl, true)
document.addEventListener('pointerdown', audio)
document.addEventListener('keydown', audio)
document.addEventListener('click', audio, true)
sound.addEventListener('click', () => {
    quiet = combatSound.toggle()
    volume(sound, quiet)
})
volume(sound, false)
bar.addEventListener('click', () => touch.cloth())
panel.addEventListener('click', (event) => {
    if (!p.game && event.target instanceof Element && event.target.closest('button')) {
        touch.brass()
    }
})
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
    if (state.opening) {
        const line = now < 3.5 ? 0 : now < 8 ? 1 : now < 13 ? 2 : 3
        if (line !== sceneLine) {
            sceneLine = line
            remind()
        }
    }
    if (!p.installed) {
        state.away = Math.min(1, state.away + dt / 8)
    } else if (state.away > 0) {
        state.away = Math.max(0, state.away - dt / 3)
        if (!state.away) {
            if (state.site === 'boat' && !hud) {
                paint()
            }
            remind()
        }
    }
    if (expires && expires <= now) {
        remind()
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
            b.classList.toggle('bw-primary', ready)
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
                combatSound.play(g, result, 'wait', g.left.food < food, !p.ammunition, p.target)
            }
            paint()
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
    state.opening = !stageName
    state.away = stageName && !p.installed ? 1 : 0
    paint()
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
