import { text } from '../art.ts'
import { fighter, baseDamage, distance, maxDamage, styles } from '../combat/bout.ts'
import type { Order } from '../combat/bout.ts'
import type { Input } from '../input.ts'
import type { Icon } from '../menus/icons.ts'
import { picture } from '../menus/roll.ts'
import type { View } from '../renderer.ts'
import { gateAdvice, names } from './field.ts'
import { guidance, orderAvailable, shelter } from './guidance.ts'
import type { Road } from './field.ts'
import { trophy } from './prizes.ts'
import type { Contest } from './road.ts'
import { bird, driveGoal, gate, shelteredSalt, shrine, sites, sow } from './road.ts'
import { gauge } from './gauge.ts'
import { reading, stages, well } from './well.ts'
import { dial } from './wheel.ts'
import { bush, truffle } from '../west/cargo.ts'
import { habits } from './rutsow.ts'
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
const icons: Icon[] = ['knife', 'bow', 'rod', 'bell', 'roll', 'flare', 'back', 'close']
const labels = [...styles, 'Answer', 'Eat', 'Flare', 'Back', 'Close']

export function panel(
    ink: HTMLCanvasElement,
    view: View,
    road: Road,
    ui: Input,
    unlock: () => void,
    clearSound: () => void,
) {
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
                if (e.isPrimary && e.button === 0 && !b.disabled && !document.hidden) {
                    unlock()
                    run()
                }
            })
            b.addEventListener('keydown', (e) => {
                if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
            })
        }
        b.addEventListener('click', (e) => {
            if (document.hidden || (parent.tagName === 'NAV' && e.detail > 0)) {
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
    const offerTip = add('small', card, 'road-tip')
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
    const weapon = button(footer, () => {
        road.command(styles[(styles.indexOf(road.style) + 1) % styles.length] ?? 'Blade')
    })
    weapon.setAttribute('aria-label', 'Change weapon')
    gear.className = weapon.className = 'cycle'
    const start = button(footer, () => road.challenge(), 'challenge')
    const choice = add('footer', card, 'east-choice')
    const drive = button(choice, () => road.challenge(true))
    label(drive, 'Drive off')
    const caps = button(choice, () => road.trail())
    const find = button(choice, () => road.east.search())
    label(find, 'Search the holes')
    const pell = button(choice, () => road.returnToPell())
    label(pell, 'Walk to Pell')
    const travel = add('footer', card, 'travel')
    const onward = button(travel, () => road.walkOn(), 'onward')
    const map = button(travel, () => {
        ui.open = 1
    })
    label(map, 'World map')
    const trough = add('footer', card, 'east-choice')
    const take = button(trough, () => road.mill.take())
    label(take, 'Take the axle bush')
    const rigger = button(trough, () => road.returnToRigger())
    label(rigger, 'Walk to the rigger')
    const low = gauge(root)
    const scores = add('section', root, 'scores')
    function score() {
        const side = add('div', scores, 'health')
        const caption = add('b', side)
        const bar = add('em', add('i', side))
        return (name: string, hp: number, max: number) => {
            label(caption, `${name}   ${hp} / ${max}`)
            bar.style.transform = `scaleX(${hp / max})`
        }
    }
    const mine = score()
    const theirs = score()
    function leaveFight() {
        clearSound()
        road.leaveFight()
        requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('#tool-1')?.focus())
    }
    const leave = button(scores, () => {
        if (!road.fight?.wheel) return leaveFight()
        clearSound()
        road.walkOn()
    }, 'leave-fight')
    label(leave, 'Leave fight')
    globalThis.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && road.fight && !document.hidden) {
            leaveFight()
        }
    })
    const miss = add('span', scores, 'road-miss')
    const deck = add('section', root, 'orders')
    const read = add('div', deck)
    const warning = add('b', read, 'warning')
    const clock = add('i', add('div', read, 'clock'))
    const prompt = add('span', read)
    const ledger = add('small', read)
    const keys = add('nav', deck)
    const buttons = orders.map((order, i) => {
        const b = button(keys, () => road.command(order))
        picture(b, icons[i] ?? 'knife')
        b.append(labels[i] ?? '')
        if (order === 'answer') b.title = 'Strike first when hit in reach. You still take the blow if they survive.'
        const count = add('b', b)
        return { order, b, count }
    })
    const again = button(deck, () => road.retry(), 'again')
    const home = button(deck, () => road.returnToRigger(), 'again')
    label(home, 'Walk to the rigger')
    const range = add('div', deck, 'range')
    let last: Contest | undefined
    let lastTick = -1
    let lastOrder: Order = 'wait'
    let lastTurn = false
    function fightPanel(g: Contest) {
        const { left: a, right: b, site, move, tick } = g
        label(miss, road.strike)
        const shifting = road.turn < 1.55
        low.face.hidden = !g.wheel || !!road.result
        if (!low.face.hidden) {
            view.project(well.x, road.mill.actor.body.y + dial.y, well.z + dial.z)
            low.face.style.left = Math.round(view.sx) + 'px'
            low.face.style.top = Math.round(view.sy) + 'px'
        }
        home.hidden = !g.wheel || !!g.right.hp || !road.state.bag[bush] || road.mill.age < 2
        clock.style.transform = `scaleX(${road.fraction})`
        if (g === last && lastTick === tick && road.order === lastOrder && lastTurn === shifting) {
            return
        }
        last = g
        lastTick = tick
        lastOrder = road.order
        lastTurn = shifting
        mine('You', a.hp, a.max)
        const w = g.wheel
        label(leave, w ? 'Walk on' : 'Leave fight')
        if (w) theirs(stages[w.stage], w.seated, 8)
        else theirs(g.drive ? 'Nerve' : site.name, b.hp, b.max)
        const done = Boolean(road.result)
        label(again, w ? 'Retry · ' + stages[w.stage] : site === sow ? 'Retry · fresh loan · same dice' : 'Retry · same dice')
        range.classList.toggle('east', site === sow)
        again.hidden = !done || (w && !b.hp) || (site === sow && road.west.data.east !== 'ruts')
        range.hidden = done || site !== bird
        if (!range.hidden) {
            const now = distance(a, b)
            const after = g.projectedGap(road.order)
            const goal = move === 'fan' ? 'Shelter at 1' : move === 'bill' ? 'Safe at 3+' : 'Safe at 2'
            label(range, `Gap ${now} → ${after}  ·  ${goal}`)
        }
        if (site === sow && !done) {
            const ground = shelter(g, road.order)
            const lead = g.drive ? `Herded ${g.pushes}/${driveGoal}` : ''
            label(range, [lead, ground].filter(Boolean).join('  ·  '))
            range.hidden = !lead && !ground
        }
        keys.hidden = done
        clock.hidden = done
        ledger.hidden = !done
        if (done) {
            label(ledger, w || site === sow ? 'Loan returned · Satchel kept' : `Spent · ${road.spent}`)
            label(warning, road.result)
            label(prompt, road.lesson)
            return
        }

        const n = b.due - tick
        let hint = gateAdvice(move)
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
                const low = baseDamage(b)
                hint = `Answer now · risk ${low}–${maxDamage(b)}`
            }
        }
        let signal =
            road.message ||
            (site === sow ? `${names[move]} · ${n} ticks` : `Tick ${tick + 1}  ·  ${distance(a, b)} apart`)
        if (g.open) {
            signal = `Bank stopped her · Open for ${g.open} ${g.open === 1 ? 'tick' : 'ticks'}`
        } else if (shifting) {
            signal =
                a.bells && !a.muted && a.weapon === a.home
                    ? 'Other wrist · Answer the scoop!'
                    : 'Brass now on the scoop'
        } else if (n <= 2) {
            signal = `${names[move]} · ${n === 1 ? 'next tick' : '2 ticks'}`
        }
        label(warning, signal)
        const due = Math.max(1, a.due - tick)
        const next = road.order === 'wait' ? 'Auto' : labels[orders.indexOf(road.order)]
        const pursuing = site === bird && move !== 'fan' && n > 2 && g.projectedGap('wait') < distance(a, b)
        const timing = pursuing
            ? `She closes · ${names[move]} in ${n}`
            : `${next}  ·  Your swing in ${due}  ·  Theirs in ${n}`
        if (w) {
            low.show(reading(w, g.match, road.order))
            const gap = distance(a, b)
            const step = g.projectedGap(road.order)
            label(warning, `Gap ${gap}${step !== gap ? ' → ' + step : ''}   ·   ${a.weapon}   ·   Swing in ${due}`)
            const progress = `Stage ${w.stage + 1}/3   ·   Bucket ${w.seated + 1}/8   ·   Slips ${w.slips}/9`
            label(prompt, road.order === 'wait' ? progress : `${next} only · Tap again to clear`)
        } else if (site === gate) {
            label(prompt, n <= 2 ? hint : timing)
        } else {
            const cue = guidance(g)
            const queued =
                site === sow && road.order === 'answer'
                    ? 'Answer · strike first · no block'
                    : site === sow && (road.order === 'back' || road.order === 'close')
                      ? `${next} · One step queued · press to clear`
                      : `${next} queued · press again to clear`
            const explain = site === sow && tick < 2 ? 'Answer strikes first · no block' : timing
            label(prompt, road.order !== 'wait' ? queued : (cue?.text ?? explain))
        }
        for (const { order, b: btn, count } of buttons) {
            const num = order === 'answer' ? a.bells : order === 'eat' ? a.food : order === 'flare' ? a.charge : -1
            btn.hidden = !!w && order === 'answer'
            const slack = w && order === 'flare' && move !== 'recoil'
            label(count, num < 0 || slack ? '' : String(num))
            btn.disabled = !orderAvailable(g, order) || (!w && order === 'Bow' && road.state.pack.shoulder)
            btn.setAttribute('aria-pressed', String(order === a.weapon || (site === sow && order === road.order)))
            btn.dataset['queued'] = String(order === road.order)
        }
    }
    let lastStyle = ''
    let lastKit = ''
    let lastResult = ''
    let lastEast = ''
    function holeTip(carried: boolean) {
        const { dug, baked } = road.west.data
        if (!dug)
            return road.state.pack.full()
                ? 'Make room in your satchel. The truffle can wait.'
                : 'Something orange in the old ruts.'
        if (carried) return 'Pell will trade a warm roll for your cap truffle.'
        return baked ? 'Pell’s truffle loaf is in the oven.' : 'The root holes are empty.'
    }
    const tap = ui.tap
    ui.tap = (x, y, held) => Boolean(road.fight) || tap(x, y, held)
    return () => {
        const { seen, fight, state } = road
        if (!fight) {
            low.face.hidden = true
            last = undefined
        }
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
            fightPanel(fight)
            effects(c, view, road, fight)
            state.hits.draw(c, view, state.time, state.hero)
        } else {
            const { east, dug, baked } = road.west.data
            const here = site === sow
            const resolved = here && east !== 'ruts'
            const carried = !!state.bag[truffle]
            const habit = habits(state.time)
            const { well: flow, wellStage } = road.west.data
            const water = site === well && flow !== 'dry'
            const key = site === well ? [flow, wellStage, state.pack.full(), state.bag[bush]].join() : here
                ? [east, dug, baked, habit, carried, road.caps, state.walking, state.pack.full()].join()
                : ''
            if (
                lastEast === key &&
                sites[prizeIndex] === site &&
                road.style === lastStyle &&
                road.kit.name === lastKit &&
                road.result === lastResult
            ) {
                return
            }
            lastEast = key
            lastKit = road.kit.name
            lastResult = road.result
            label(title, road.result || site.name)
            label(kind, site.kind)
            label(line, road.lesson || site.note)
            const tip =
                site === shrine
                    ? 'Two rolls. Save them for the tolls.'
                    : site === bird
                      ? `Get under Salt wind to take only ${shelteredSalt} damage.`
                      : ''
            label(offerTip, tip)
            offerTip.hidden = !tip || Boolean(road.result)
            const index = sites.indexOf(site)
            if (index !== prizeIndex && jewelInk) {
                jewelInk.clearRect(0, 0, 30, 30)
                trophy(jewelInk, index, 14, 14)
                prizeIndex = index
            }
            label(onward, road.nextSite ? `Walk on · ${road.nextSite.kind} →` : 'Road’s end · Crownfrost')
            label(prize, here ? site.prize : `Win · ${site.prize}`)
            const { build, level } = road.kit
            const loan = fighter(road.style, build, 2)
            loan.level = level
            label(
                risk,
                `${here ? 'Loan' : 'Free'} · ${loan.hp} HP · ${loan.bells} bell${loan.bells === 1 ? '' : 's'} · Hit ${baseDamage(loan)}–${maxDamage(loan)}`,
            )
            label(gear, level === 1 ? 'Starter kit' : `Lv ${level} ${build === 'Half' ? 'mail' : 'light'}`)
            if (lastStyle !== road.style) {
                lastStyle = road.style
                label(weapon, road.style)
                picture(weapon, icons[styles.indexOf(road.style)] ?? 'knife')
            }
            label(start, road.result ? 'Fight again' : 'Fight')
            choice.hidden = !here
            drive.hidden = caps.hidden = !here || resolved
            find.hidden = !resolved || dug
            pell.hidden = !resolved || !carried
            footer.hidden = aside.hidden = resolved || water
            weapon.hidden = site === well
            trough.hidden = !water || (flow !== 'water' && !state.bag[bush])
            if (site === well) {
                label(onward, 'Walk on · Sun needles →')
                label(risk, `Loan · ${loan.hp} HP · 3 tools · 2 rolls`)
                label(gear, build === 'Half' ? 'Kit · Mail' : 'Kit · Light')
                label(start, wellStage ? 'Resume · ' + stages[wellStage] : 'Fight · Bow')
                label(title, water ? 'The wheel turns back' : well.name)
                offerTip.hidden = false
                take.hidden = flow !== 'water'
                rigger.hidden = !state.bag[bush]
                if (water) {
                    label(line, 'Clear water runs down to the east road.')
                    label(offerTip, flow === 'fitted' ? 'The axle bush turns in the Bellwick pulley.' :
                        flow === 'water' ? state.pack.full() ? 'Free one place. The axle bush can wait.' : 'A brass ring in the trough.' :
                        state.bag[bush] ? 'The rigger in Bellwick needs your axle bush.' : 'The axle bush is in the lodge chest.')
                } else {
                    label(offerTip, wellStage === 0 ? 'Match the pointer’s gap. Back widens it. Close narrows it. One order per tick.' :
                        wellStage === 1 ? 'Hold the stamped tool when the palms meet. One order per tick.' : 'Match gap and tool, one order per tick. Flare only on a split slot.')
                }
            }
            if (here) {
                label(onward, 'Walk on · Ochre Reach →')
                label(kind, resolved ? 'East road' : 'East road · ' + habit)
                if (resolved) {
                    label(
                        title,
                        east === 'mended'
                            ? 'East road mended'
                            : east === 'driven'
                              ? 'Driven to the hollow'
                              : 'A trail of caps',
                    )
                    label(
                        line,
                        east === 'mended'
                            ? 'Hobb rolls straight over the new boards.'
                            : 'She digs in the hollow now. The carts have the road back.',
                    )
                    label(offerTip, holeTip(carried))
                    offerTip.hidden = false
                } else {
                    label(caps, road.caps ? 'Lay the trail' : 'Lead with caps')
                    caps.disabled = state.walking
                    if (!road.result) label(line, 'Hobb · “' + site.note + '”')
                    label(
                        offerTip,
                        road.caps
                            ? 'Lay caps to the hollow and she’ll follow without a fight.'
                            : 'Tail up? Get behind the bank. Fight to mend the road. To drive her off, Close each time she’s stuck.',
                    )
                    offerTip.hidden = false
                }
            }
        }
        if (site === gate && fight && fight.tick < 4) {
            text(
                c,
                view.width < 520 ? '“Ring when the brass swings!”' : 'Wall watch · “Ring when the brass swings!”',
                view.width / 2,
                view.height < 500 ? 116 : 95,
                '#ffe19a',
                14,
            )
        }
    }
}
