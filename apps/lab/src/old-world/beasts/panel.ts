import { text } from '../art.ts'
import { badge } from '../combat/badges.ts'
import { distance, styles } from '../combat/bout.ts'
import type { Order } from '../combat/bout.ts'
import type { Input } from '../input.ts'
import type { View } from '../renderer.ts'
import { advice, names } from './field.ts'
import type { Road } from './field.ts'
import { trophy } from './prizes.ts'
import type { Contest } from './road.ts'
import { encounters, gate } from './road.ts'
import { effects } from './spray.ts'

import './road.css'

function add(tag: string, parent: HTMLElement, cls = '') {
    const node = document.createElement(tag)
    node.className = cls
    parent.append(node)
    return node
}
function label(node: HTMLElement, value: string) {
    if (node.textContent !== value) {
        node.textContent = value
    }
}
const orders: Order[] = [...styles, 'answer', 'eat', 'flare', 'back', 'close']
const icons = ['blade', 'bow', 'spark', 'bell', 'roll', 'flare', 'back', 'close']
const labels = ['Blade', 'Bow', 'Spark', 'Answer', 'Eat', 'Flare', 'Back', 'Close']

export function panel(ink: HTMLCanvasElement, view: View, road: Road, ui: Input, unlock: () => void) {
    const c = ink.getContext('2d')
    if (!c) {
        throw new Error('Missing road overlay')
    }
    const root = document.createElement('div')
    root.id = 'road'
    document.body.append(root)
    function button(parent: HTMLElement, run: () => void, cls = '') {
        const b = document.createElement('button')
        b.className = cls
        parent.append(b)
        // Combat commits on press. The release may land on the far side of a tick.
        if (parent.tagName === 'NAV') {
            b.addEventListener('pointerdown', (e) => {
                if (e.button === 0 && !b.disabled) {
                    unlock()
                    run()
                }
            })
        }
        b.addEventListener('click', (e) => {
            if (parent.tagName === 'NAV' && e.detail > 0) {
                return
            }
            unlock()
            run()
        })
        return b
    }
    const card = add('section', root, 'offer')
    const header = add('header', card)
    const title = add('h2', header)
    const kind = add('small', header)
    const close = button(header, () => road.dismiss(), 'dismiss')
    label(close, '×')
    close.setAttribute('aria-label', 'Leave in peace')
    const line = add('p', card)
    const aside = add('aside', card)
    const jewel = document.createElement('canvas')
    jewel.height = jewel.width = 30
    jewel.setAttribute('aria-hidden', 'true')
    aside.append(jewel)
    const jewelInk = jewel.getContext('2d')
    let prizeIndex = -1
    const prize = add('b', aside)
    const risk = add('span', aside)
    const footer = add('footer', card)
    const gear = button(footer, () => road.changeKit())
    gear.setAttribute('aria-label', 'Change kit')
    const weapon = button(footer, () => road.command(styles[(styles.indexOf(road.style) + 1) % 3] ?? 'Blade'))
    const start = button(footer, () => road.challenge(), 'challenge')
    const scores = add('section', root, 'scores')
    function score() {
        const side = add('div', scores)
        const caption = add('b', side)
        const bar = add('em', add('i', side))
        return (name: string, hp: number, max: number) => {
            label(caption, `${name}   ${hp} / ${max}`)
            bar.style.transform = `scaleX(${hp / max})`
        }
    }
    const mine = score()
    const theirs = score()
    const deck = add('section', root, 'orders')
    const read = add('div', deck)
    const warning = add('b', read, 'warning')
    const clock = add('i', add('div', read, 'clock'))
    const prompt = add('span', read)
    const ledger = add('small', read)
    const keys = add('nav', deck)
    const buttons = orders.map((order, i) => {
        const b = button(keys, () => road.command(order))
        badge(b, icons[i] ?? '')
        b.append(labels[i] ?? '')
        const count = add('b', b)
        return { order, b, count }
    })
    const again = button(deck, () => road.retry(), 'again')
    label(again, 'Same rolls')
    let last: Contest | undefined
    let lastTick = -1
    let lastOrder: Order = 'wait'
    let lastTurn = false
    function fightPanel(g: Contest) {
        const { left: a, right: b, site, move, tick } = g
        const shifting = road.turn < 1.55
        clock.style.transform = `scaleX(${road.fraction})`
        if (g === last && lastTick === tick && road.order === lastOrder && lastTurn === shifting) {
            return
        }
        last = g
        lastTick = tick
        lastOrder = road.order
        lastTurn = shifting
        mine('You', a.hp, a.max)
        theirs(site.name, b.hp, b.max)
        const done = Boolean(road.result)
        again.hidden = !done
        keys.hidden = done
        clock.hidden = done
        ledger.hidden = !done
        if (done) {
            label(ledger, road.spent)
            label(warning, road.result)
            label(prompt, road.lesson)
            return
        }

        const n = b.due - tick
        let hint = advice[move]
        if (move === 'pound') {
            if (a.tile === 0) {
                hint = 'At the wall · no room to Back'
            } else if (n === 2) {
                hint = 'Hold · Back next tick'
            } else {
                hint = g.cart && b.tile === 4 ? 'Back now · tip the cart' : 'Back now · dodge both fists'
            }
        } else if (g.bell) {
            if (!a.bells || a.muted || a.weapon !== a.home || g.caught) {
                hint = 'Brass wrist · light hit'
            } else if (n === 2) {
                hint = 'Brass wrist · Answer next tick'
            } else {
                hint = 'Answer now · risk 4–7'
            }
        } else if (move === 'toll') {
            hint = a.food
                ? a.hp === a.max
                    ? 'Full health · save your bread'
                    : n === 1
                      ? 'Eat now · pay the toll'
                      : 'Wait · Eat next tick'
                : 'No bread left'
        } else if (move === 'fan') {
            hint = n === 1 && distance(a, b) === 1 ? 'Safe under her wings' : 'Close · follow her hop'
        }
        const signal = shifting
            ? 'Other wrist · Answer the scoop!'
            : n <= 2
              ? `${names[move]} · ${n === 1 ? 'next tick' : '2 ticks'}`
              : road.message || `Tick ${tick + 1}  ·  ${distance(a, b)} apart`
        label(warning, signal)
        const due = Math.max(1, a.due - tick)
        const next = road.order === 'wait' ? 'Auto' : labels[orders.indexOf(road.order)]
        label(prompt, n <= 2 ? hint : `${next}  ·  Your swing in ${due}  ·  Theirs in ${n}`)
        for (const { order, b: btn, count } of buttons) {
            const num = order === 'answer' ? a.bells : order === 'eat' ? a.food : order === 'flare' ? a.charge : -1
            label(count, num < 0 ? '' : String(num))
            btn.disabled =
                order === 'answer'
                    ? a.muted || !a.bells || a.weapon !== a.home
                    : order === 'eat'
                      ? !a.food || a.hp === a.max
                      : order === 'flare'
                        ? a.charge < 3 || a.armed
                        : order === 'back' && a.tile === 0
            btn.setAttribute('aria-pressed', String(order === a.weapon))
            btn.dataset['queued'] = String(order === road.order)
        }
    }
    let lastStyle = ''
    let lastKit = ''
    let lastResult = ''
    const tap = ui.tap
    ui.tap = (x, y, held) => Boolean(road.fight) || tap(x, y, held)
    return () => {
        const { seen, fight, state } = road
        const busy = ui.open !== -1 || ui.menu || state.flight
        if (root.hidden !== (!seen || busy)) {
            root.hidden = !seen || busy
        }
        if (!seen || busy) {
            return
        }
        if (card.hidden !== Boolean(fight)) {
            card.hidden = Boolean(fight)
        }
        if (deck.hidden !== !fight) {
            deck.hidden = scores.hidden = !fight
        }
        const { site } = seen
        if (fight) {
            c.clearRect(0, 0, view.width, view.height)
            fightPanel(fight)
            effects(c, view, road, fight)
            state.hits.draw(c, view, state.time)
        } else {
            if (
                encounters[prizeIndex] === site &&
                road.style === lastStyle &&
                road.kit.name === lastKit &&
                road.result === lastResult
            ) {
                return
            }
            lastKit = road.kit.name
            lastResult = road.result
            label(title, road.result || site.name)
            label(kind, site.kind)
            label(line, road.lesson || site.note)
            const index = encounters.indexOf(site)
            if (index !== prizeIndex && jewelInk) {
                jewelInk.clearRect(0, 0, 30, 30)
                trophy(jewelInk, index, 14, 14)
                prizeIndex = index
            }
            label(prize, `Win · ${site.prize}`)
            label(risk, 'Risk · supplies only')
            label(gear, road.kit.name)
            if (lastStyle !== road.style) {
                lastStyle = road.style
                label(weapon, road.style)
                badge(weapon, road.style.toLowerCase())
            }
            label(start, road.result ? 'Fight again' : 'Fight')
        }
        if (site === gate && fight && fight.tick < 4) {
            text(
                c,
                'Wall watch · “Ring when the brass swings!”',
                view.width / 2,
                view.height < 500 ? 116 : 95,
                '#ffe19a',
                14,
            )
        }
    }
}
