import { noise } from '../combat/noise.ts'
import { beatSec } from '../life.ts'
import { note as cue } from '../sound/mix.ts'
import { Output } from '../sound/output.ts'
import { step } from '../sound/voices.ts'
import { picture } from './pictures.ts'
import { Run, held, stocked, long, name, purpose, stock } from './run.ts'
import type { Item, Slot, Stage } from './run.ts'
import { scene } from './scene.ts'

function find(selector: string) {
    const el = document.querySelector(selector)
    if (!(el instanceof HTMLElement)) {
        throw new TypeError(selector)
    }
    return el
}
const canvas = document.querySelector('canvas')
if (!canvas) {
    throw new Error('Missing road')
}
const draw = scene(canvas)
const shelf = find('#shelf')
const pack = find('#bag')
const gear = find('#gear')
const actions = find('#actions')
const note = find('p')
const tip = find('#tip')
const label = find('#label')
const goals = find('#goals')
const heading = find('h1')
const title = find('#title')
const capacity = find('#free')
const places: Record<Stage, string> = {
    gate: 'West Gate',
    stem: 'Brambleholt',
    cart: 'Cart bend',
    jig: 'River jig',
    rook: 'Roost path',
    fight: 'Roost path',
    clear: 'Roost path',
    home: 'Bellwick',
}
const output = new Output()
const sound = noise(output)
document.addEventListener('click', output.wake, true)
document.addEventListener('pointerdown', output.wake)
let prior: Stage = 'gate'
let sap = 0
let run = new Run()
let elapsed = 0
function reset() {
    run = new Run()
    paint()
}
find('#reset').addEventListener('click', reset)
function inspect(el: HTMLElement, k: Item) {
    const box = el.getBoundingClientRect()
    label.innerHTML = `<b>${name[k]}</b>${purpose[k]}`
    label.hidden = false
    label.style.left = `${Math.max(6, Math.min(innerWidth - 248, box.left + box.width / 2 - 121))}px`
    label.style.top = `${Math.max(4, box.top - label.offsetHeight - 6)}px`
}
function hide() {
    label.hidden = true
}
function action(text: string, fn: () => void, enabled = true) {
    const el = document.createElement('button')
    el.textContent = text
    el.disabled = !enabled
    el.addEventListener('click', () => {
        fn()
        paint()
    })
    actions.append(el)
}
type From = 'chest' | 'bag' | 'hand' | 'shoulder' | 'find' | 'ground'
function giveBack(index: number) {
    const k = run.ground[index]
    if (k && run.put(k)) {
        run.ground.splice(index, 1)
        run.report = `${name[k]} taken back.`
    } else {
        run.report = 'Make room before picking it up.'
    }
}
function move(from: From, index: number, k: Item, target?: HTMLElement) {
    const gap = target?.closest<HTMLElement>('#bag button')
    const to = gap ? Number(gap.dataset['index']) : undefined
    const equip = Boolean(target?.closest('#gear'))
    const source = Boolean(target?.closest('#source'))
    if (target && !gap && !equip && !source) {
        return
    }
    if (from === 'bag') {
        if (to !== undefined) {
            const other = run.bag[to]
            run.bag[to] = k
            run.bag[index] = other
        } else if (equip) {
            run.equip(index)
        } else {
            run.release(index)
        }
    } else if (from === 'hand' || from === 'shoulder') {
        if (to !== undefined && from === 'hand' && !run.bag[to]) {
            run.bag[to] = k
            run.hand = undefined
        } else if (!target || source) {
            run.release(from)
        }
    } else if (!source) {
        if (equip && !held(k) && !long(k)) {
            return
        }
        if (from === 'chest' && stocked(k)) {
            run.pack(k, to)
        } else if (from === 'find') {
            if (to !== undefined && run.bag[to] && k === 'scale' && run.scale) {
                run.release(to)
            }
            run.gather(k, to)
        } else if (from === 'ground') {
            giveBack(index)
        }
    }
    paint()
}
// Keep the browser's click path for keyboards and taps. Capture only once a pointer moves.
let gesture = false
function wire(el: HTMLButtonElement, k: Item, from: From, index: number) {
    el.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && !gesture) {
            inspect(el, k)
        }
    })
    el.addEventListener('pointerleave', hide)
    el.addEventListener('focus', () => {
        if (el.matches(':focus-visible')) {
            inspect(el, k)
        }
    })
    el.addEventListener('blur', hide)
    let consumed = false
    el.addEventListener('click', () => {
        if (!consumed) {
            move(from, index, k)
        }
        consumed = false
    })
    el.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0) {
            return
        }
        consumed = false
        let ghost: HTMLElement | undefined
        const timer = setTimeout(() => {
            consumed = true
            inspect(el, k)
        }, 420)
        const controller = new AbortController()
        const options = { signal: controller.signal }
        el.setPointerCapture(e.pointerId)
        el.addEventListener(
            'pointermove',
            (ev) => {
                if (!ev.buttons || ev.pointerId !== e.pointerId) {
                    return
                }
                if (!ghost && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) {
                    clearTimeout(timer)
                    consumed = gesture = true
                    hide()
                    ghost = document.createElement('div')
                    ghost.className = 'tile'
                    ghost.innerHTML = el.innerHTML
                    ghost.id = 'ghost'
                    document.body.append(ghost)
                }
                if (ghost) {
                    ghost.style.left = `${ev.clientX}px`
                    ghost.style.top = `${ev.clientY}px`
                }
            },
            options,
        )
        const end = (ev: PointerEvent) => {
            clearTimeout(timer)
            controller.abort()
            hide()
            gesture = false
            ghost?.remove()
            const target = document.elementFromPoint(ev.clientX, ev.clientY)
            if (ghost && ev.type === 'pointerup' && target instanceof Element) {
                const area = target.closest<HTMLElement>('button, section')
                if (area) {
                    move(from, index, k, area)
                }
            }
        }
        el.addEventListener('pointerup', end, options)
        el.addEventListener('pointercancel', end, options)
    })
}
function tile(parent: HTMLElement, k: Slot, from: From, index = 0, count = 1) {
    const el = document.createElement('button')
    el.className = 'tile'
    el.dataset['index'] = String(index)
    parent.append(el)
    if (!k) {
        el.classList.add('blank')
        el.disabled = true
        el.setAttribute('aria-label', 'Empty place')
        return
    }
    const amount =
        k === 'coins' ? 40 : k === 'sap' ? 10 : k === 'shafts' ? (from === 'chest' ? count * 6 : run.shots) : count
    el.innerHTML = picture(k) + (amount > 1 ? `<b>${amount}</b>` : '')
    const verb =
        from === 'chest' ? 'Pack' : from === 'find' || from === 'ground' ? 'Take' : run.atGate ? 'Return' : 'Drop'
    el.setAttribute('aria-label', `${verb} ${name[k]} ${amount}`)
    el.disabled = run.stage === 'fight' || run.stage === 'home'
    if (!el.disabled) {
        wire(el, k, from, index)
    }
}
function showBag() {
    pack.replaceChildren()
    gear.replaceChildren()
    for (const [i, k] of run.bag.entries()) {
        tile(pack, k, 'bag', i)
    }
    capacity.textContent = run.free ? `${12 - run.free} / 12` : 'Full · 12 / 12'
    for (const where of ['hand', 'shoulder'] as const) {
        const k = run[where]
        const group = document.createElement('div')
        gear.append(group)
        tile(group, k, where)
        const text = document.createElement('div')
        const braced = where === 'shoulder' && run.stage === 'fight' && Boolean(k)
        text.innerHTML = `<section><span>${where === 'hand' ? 'In hand' : braced ? 'Braced' : 'Shoulder'}</span>
   ${k ? name[k] : 'Empty'}</section>`
        group.append(text.firstElementChild ?? text)
    }
    goals.innerHTML = '<b>Bring home</b>'
    for (const k of ['sap', 'scale', 'ladder'] as const) {
        const done = run.count(k) > 0
        goals.insertAdjacentHTML(
            'beforeend',
            `<span class="${done ? 'done' : ''}">${picture(k)}
    ${k === 'ladder' ? 'Ladder' : name[k]}${done ? ' ✓' : ''}</span>`,
        )
    }
}
function status(big: string, small: string) {
    shelf.insertAdjacentHTML('afterbegin', `<article><em>${big}</em>${small}</article>`)
}
function fight() {
    const g = run.game
    if (!g) {
        return
    }
    const a = g.left
    title.textContent = 'Malt rook'
    tip.textContent = `Beat ${g.beat} · ${run.shots} shafts`
    const due = g.right.due - g.beat
    status(
        `You ${a.hp}/30 · Rook ${g.right.hp}/23`,
        `Peck in ${due} ${due === 1 ? 'beat' : 'beats'} · Shot in ${a.due - g.beat}<br>
 ${a.bells} bells · ${a.food} rolls ready · Flare ${a.armed ? 'armed' : `${a.charge}/3`}`,
    )
    const queue = (order: 'answer' | 'eat' | 'flare') => {
        run.order = order
        sound.seat()
        run.report = `Next beat · ${order}`
    }
    action('Answer', () => queue('answer'), Boolean(a.bells) && !a.muted)
    action('Eat', () => queue('eat'), Boolean(a.food) && a.hp < a.max)
    action('Flare', () => queue('flare'), a.charge === 3 && !a.armed)
    note.textContent = run.report || 'Shoot automatically. Answer just before a peck.'
}
function paint() {
    hide()
    const s = run.stage
    if (s !== prior && s !== 'fight') {
        output.send([cue(step(s === 'jig' ? 'planks' : 'earth', Boolean(run.shoulder) || !run.free), 'ground')])
    }
    if (run.drew > sap) {
        output.send([cue('full')])
    }
    sap = run.drew
    prior = s
    heading.textContent = places[s]
    showBag()
    shelf.replaceChildren()
    shelf.classList.remove('compact')
    actions.replaceChildren()
    tip.textContent = ''
    let hint = ''
    switch (s) {
        case 'gate': {
            title.textContent = 'Gate chest'
            tip.textContent = 'Hold for names'
            for (const key of Object.keys(stock)) {
                if (!stocked(key)) {
                    continue
                }
                const k = key
                tile(shelf, run.chest[k] ? k : undefined, 'chest', 0, run.chest[k])
            }
            hint = 'Tap to pack or return an item. Bring an axe, a flask and a way past the rook.'
            action('Set out', () => run.travel('stem'))
            break
        }
        case 'stem': {
            title.textContent = 'Lined stem'
            hint = run.ready
                ? 'Tap the spout to fill a flask. The shaft is already in place.'
                : 'An axe and an empty flask draw ten drops.'
            if (run.ready) {
                tile(shelf, 'sap', 'find')
                action('Draw sap', () => run.gather('sap'))
            } else {
                status(
                    run.drew ? 'Flask filled' : 'No sap yet',
                    run.drew ? 'Ten drops per flask.' : 'The tap needs an axe and an empty flask.',
                )
            }
            action('To the cart', () => run.travel('cart'))
            break
        }
        case 'cart': {
            title.textContent = 'Overturned cart'
            hint = run.free
                ? 'Load the spilled wood or save room for a mirror scale.'
                : 'Full. Tap a packed thing to drop it here.'
            if (run.wood) {
                tile(shelf, 'wood', 'find', 0, run.wood)
            }
            if (run.scale) {
                tile(shelf, 'scale', 'find')
            }
            if (run.wood && run.free) {
                action('Load wood', () => run.gather('wood'))
            }
            if (run.scale) {
                action('Take scale', () => run.gather('scale'))
            }
            if (!run.scale && run.stuck) {
                hint = 'A wedge would free another scale.'
            }
            action('To the jig', () => run.travel('jig'))
            break
        }
        case 'jig': {
            title.textContent = 'River jig'
            if (!run.count('ladder') && !run.ground.includes('ladder')) {
                tile(shelf, 'ladder', 'find')
                hint = run.shoulder
                    ? 'Leave your pole here to carry the ladder.'
                    : 'Even with a full satchel, you can shoulder a ladder.'
                action(run.shoulder ? 'Swap pole' : 'Lift ladder', () => run.gather('ladder'))
            } else {
                hint = 'A long load leaves no room to draw a bow.'
            }
            action('Head back', () => run.travel('rook'))
            break
        }
        case 'rook': {
            title.textContent = 'Malt rook'
            const carry = run.shoulder
            status(
                run.armed ? 'Bow ready' : 'Wings over the road',
                run.armed
                    ? `${run.shots} shafts · Two Answer bells. A fall costs your finds.`
                    : 'Bring a bow and shafts, or pay 40 coins for an escort.',
            )
            hint = carry
                ? 'Brace the load to fight. Slipping by means leaving it here.'
                : 'Slip past quietly or stand your ground.'
            if (run.armed) {
                action(carry ? 'Brace & shoot' : 'Shoot', () => {
                    elapsed = 0
                    run.start()
                    if (run.game) {
                        sound.play(run.game)
                    }
                })
            }
            if (run.count('coins')) {
                action('Hire · 40', () => run.hire())
            }
            action(carry ? 'Leave load' : 'Slip past', () => run.flee())
            break
        }
        case 'fight': {
            fight()
            return
        }
        case 'clear': {
            title.textContent = 'The way home'
            const reason = run.hired
                ? 'Your escort held the rook off.'
                : run.fled
                  ? 'You slipped past.'
                  : 'The rook fell.'
            status(
                reason,
                run.game
                    ? `${run.used} shafts spent · ${run.game.left.hp} health left.`
                    : run.hired
                      ? 'Paid 40 coins.'
                      : 'The heavy load would have given you away.',
            )
            hint =
                run.fled && run.used
                    ? 'Out of shafts. You escaped with your satchel.'
                    : `${run.goals} of 3 finds secured.`
            action(run.shoulder && run.game ? 'Lift & return' : 'Return home', () => run.travel('home'))
            break
        }
        case 'home': {
            title.textContent = run.fell ? 'Back after a fall' : 'Home again'
            status(
                `${run.goals} of 3 brought home`,
                `${run.count('sap') * 10} drops · ${run.count('scale')} scales ·
     ${run.count('ladder')} ladders · ${run.count('wood')} wood`,
            )
            hint = run.fell
                ? 'Loose finds lost. Your gear came home.'
                : `${run.used} shafts spent. Try another load on the same road.`
            action('Pack again', reset)
            break
        }
    }
    if (run.ground.length > 0) {
        tip.textContent = 'Drops stay here'
        for (const [i, k] of run.ground.entries()) {
            tile(shelf, k, 'ground', i)
        }
        shelf.classList.toggle('compact', shelf.childElementCount > 8)
    }
    note.textContent = run.report || hint
}
let last = 0
function frame(ms: number) {
    const dt = last ? Math.min(0.12, (ms - last) / 1000) : 0
    last = ms
    if (!document.hidden) {
        const place = run.stage === 'jig' ? 'river' : run.atGate || run.stage === 'home' ? 'dusk' : 'road'
        output.environment(place, ms / 1000, run.stage === 'fight', -1, run.stage === 'cart')
        if (run.stage === 'fight') {
            elapsed += dt
            if (elapsed >= beatSec) {
                elapsed -= beatSec
                const before = run.game?.left.food ?? 0
                const hit = run.beat()
                if (hit && run.game) {
                    sound.play(run.game, hit, 'wait', run.game.left.food < before, !run.shots)
                }
                paint()
            }
        }
        draw(run, dt, elapsed / beatSec)
    }
    requestAnimationFrame(frame)
}
paint()
requestAnimationFrame(frame)
