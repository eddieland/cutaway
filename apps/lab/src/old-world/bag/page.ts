import { beatSec } from '../life.ts'
import { icon as picture } from '../menus/icons.ts'
import { isolate, poseName } from '../studies/scene.ts'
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
let run = new Run()
let elapsed = 0
let walking = false
function go(stage: Stage) {
    run.travel(stage)
    walking = true
}

function reset() {
    run = new Run()
    walking = false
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
    if (run.stage === 'home' || walking) {
        return
    }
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
        } else if (run.trading) {
            run.exchange(index)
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
                run.exchange(to)
            } else {
                run.gather(k, to)
            }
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
    if (run.stage === 'home') {
        el.setAttribute('aria-label', name[k])
    }
    el.disabled = run.stage === 'fight'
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
        const text = document.createElement('section')
        const braced =
            where === 'shoulder' &&
            (run.stage === 'fight' || (run.stage === 'clear' && run.game !== undefined)) &&
            Boolean(k)
        text.innerHTML = `<span>${where === 'hand' ? 'In hand' : braced ? 'Braced' : 'Shoulder'}</span>
   ${k ? name[k] : 'Empty'}`
        group.append(text)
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
    heading.textContent = walking ? 'West road' : places[s]
    showBag()
    shelf.replaceChildren()
    shelf.classList.remove('compact')
    actions.replaceChildren()
    tip.textContent = ''
    if (walking) {
        title.textContent = 'On the road'
        status(places[s], s === 'home' ? 'The gate is in sight.' : 'Follow the road through the trees.')
        note.textContent = `Satchel · ${12 - run.free} of 12 places filled.`
        action('Walking…', reset, false)
        return
    }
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
            action('Set out', () => go('stem'))
            break
        }
        case 'stem': {
            title.textContent = 'Lined stem'
            hint = run.ready
                ? 'Draw sap into your flask. The shaft is already in place.'
                : 'An axe and an empty flask draw ten drops.'
            if (run.shoulder && run.count('axe') && run.count('flask')) {
                status('Both hands needed', 'Put the pole down to cut the stem.')
                hint = 'Take the pole back before you leave.'
                action('Set pole down', () => run.release('shoulder'))
            } else if (run.ready) {
                tile(shelf, 'sap', 'find')
                action('Draw sap', () => run.gather('sap'))
            } else {
                status(
                    run.drew ? 'Flask filled' : 'No sap yet',
                    run.drew ? 'Ten drops per flask.' : 'The tap needs an axe and an empty flask.',
                )
            }
            action('To the cart', () => go('cart'))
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
                action(run.free ? 'Take scale' : run.trading ? 'Cancel' : 'Swap for scale', () => {
                    if (run.trading) {
                        run.trading = false
                        run.report = ''
                    } else {
                        run.gather('scale')
                    }
                })
            }
            if (!run.scale && run.stuck) {
                hint = 'A wedge would free another scale.'
            }
            action('To the jig', () => go('jig'))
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
            action('Head back', () => go('rook'))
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
                ? run.armed
                    ? 'Brace the load to fight. Slipping by means leaving it here.'
                    : run.count('coins')
                      ? 'Hire a guard to keep your load.'
                      : 'Leave the load and slip past with your satchel.'
                : 'Slip past quietly or stand your ground.'
            if (run.armed) {
                action(carry ? 'Brace & shoot' : 'Shoot', () => {
                    elapsed = 0
                    run.start()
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
                      : 'The rook stays on the path behind you.',
            )
            hint =
                run.fled && run.used
                    ? 'Out of shafts. You escaped with your satchel.'
                    : `${run.goals} of 3 finds secured.`
            action(run.shoulder && run.game ? 'Lift & return' : 'Return home', () => go('home'))
            break
        }
        case 'home': {
            const scales = run.count('scale')
            title.textContent = run.fell ? 'Back after a fall' : 'Home again'
            status(
                `${run.goals} of 3 brought home`,
                `${run.count('sap') * 10} drops · ${scales} scale${scales === 1 ? '' : 's'} · ` +
                    `${run.count('ladder')} ladder${run.shoulder === 'ladder' ? '' : 's'} · ${run.count('wood')} wood`,
            )
            hint = run.fell
                ? 'Loose finds lost. Your gear came home.'
                : run.hired
                  ? '40 coins paid to the escort. Try another load.'
                  : run.fled
                    ? 'The rook kept the path. You kept your satchel.'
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
    const dt = last ? Math.min(0.35, (ms - last) / 1000) : 0
    last = ms
    if (!document.hidden) {
        if (run.stage === 'fight') {
            elapsed += Math.min(0.16, dt)
            if (elapsed >= beatSec) {
                elapsed -= beatSec
                run.beat()
                walking = run.fell
                paint()
            }
        }
        const arrived = draw(run, dt, elapsed / beatSec)
        if (walking && arrived) {
            walking = false
            paint()
        }
    }
    requestAnimationFrame(frame)
}
paint()
if (poseName === 'pack') {
    isolate(canvas)
    run.hand = 'axe'
    run.shoulder = 'ladder'
    run.shots = 12
    run.bag = ['sap', 'wedge', 'roll', 'roll', 'bow', 'shafts', 'coins', 'wood', 'wood', 'scale', undefined, undefined]
    run.travel('jig')
    draw(run, 1.3, 0)
}

requestAnimationFrame(frame)
