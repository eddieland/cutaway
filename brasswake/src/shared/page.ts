import { icon, icons } from '../menus/icons.ts'
import { beatMs, cueMs, policies } from './hunt.ts'
import type { Action, Policy } from './hunt.ts'
import { read } from './world.ts'
import { Yard } from './yard.ts'
import type { Pane } from './yard.ts'

document.documentElement.style.setProperty('--tick-time', `${beatMs}ms`)

function find<T extends Element>(selector: string, kind: new () => T, parent: ParentNode = document) {
    const el = parent.querySelector<T>(selector)
    if (!(el instanceof kind)) {
        throw new TypeError(`Missing ${selector}`)
    }
    return el
}

function node(selector: string, parent: ParentNode = document) {
    return find(selector, HTMLElement, parent)
}

const delay = find('#delay', HTMLInputElement)
const rough = find('#rough', HTMLInputElement)
const choice = find('#policy', HTMLSelectElement)
const start = find('#start', HTMLButtonElement)
const labels = { hunt: 'Hunt', answer: 'Answer', back: 'Back', eat: 'Eat', flare: 'Flare' }
const rule = {
    receipt: 'The yard calls the last tick. Your Answer has to make the trip back in time.',
    clock: 'Your clock calls the last tick from an earlier warning. A late bell stays on your sleeve.',
    reserve: 'Queue your Answer up to two ticks ahead. One order per tick. Changing the rule resets the race.',
}
const names = ['Lark', 'Pip']
let policy: Policy = 'reserve'
let yard: Yard
let origin = -1

function figures(el: HTMLElement, state: ReturnType<typeof read>) {
    const hero = find('.player', SVGElement, el)
    const ram = el.querySelector<SVGElement | HTMLElement>('.ram')
    if (!ram) {
        return
    }
    const boot = `${5 + state.boot * 12}%`
    const hoof = `${12 + state.hoof * 12}%`
    hero.style.left = boot
    ram.style.left = hoof
    hero.classList.toggle('fallen', !state.hp)
    ram.classList.toggle('fallen', !state.ram)
    const damage = el.querySelectorAll<HTMLElement>('.damage')
    for (const [i, mark] of damage.entries()) {
        mark.style.left = i ? hoof : boot
        const amount = i ? state.cut : state.stomp
        const swing = i ? state.swung || state.first : state.struck
        mark.textContent = amount ? `−${amount}` : swing ? 'Miss' : ''
    }
}

function pane(name: string, index: number) {
    const clone = node('section', find('template', HTMLTemplateElement).content).cloneNode(true)
    if (!(clone instanceof HTMLElement)) {
        throw new TypeError('Missing pane')
    }
    const el = clone
    node('#lanes').append(el)
    const get = (selector: string) => node(selector, el)
    const key = (selector: string) => find(selector, HTMLButtonElement, el)
    get('.ribbon strong').textContent = name
    const message = get('.message')
    const receipt = get('.receipt')
    const target = key('button.ram')
    target.setAttribute('aria-label', `${name} · Hunt the Kiln ram`)
    let beat = 0
    let due = 0
    let flash = Infinity
    let ring = false
    let locked = false
    let queued: { action: Action; at: number } | undefined
    let canRing = false

    function say(text: string, late = false) {
        receipt.classList.toggle('late', late)
        receipt.textContent = text
    }

    function click(action: Action) {
        if (action === 'hunt') {
            if (locked) {
                return
            }
            locked = true
            target.disabled = true
        }
        const at = action === 'answer' && ring ? due : beat + 1
        say(`${labels[action]} · Sending…`)
        yard.click(index + 1, action, at)
    }

    const hunt = () => click('hunt')
    target.addEventListener('click', hunt)
    for (const action of ['answer', 'eat', 'back', 'flare'] as const) {
        key(`.${action}`).addEventListener('click', () => click(action))
    }
    function reveal(now: number) {
        if (!ring && now >= flash) {
            ring = true
            el.classList.add('hot')
            message.textContent = canRing ? `Hooves up · Answer on ${due}` : `Stomp on ${due} · Step back`
        }
    }

    const client: Pane = {
        show(frame, now) {
            beat = frame.getUint32(0)
            const winner = frame.getUint16(12)
            const me = read(frame, 0)
            const other = read(frame, 1)
            const ended = !me.hp || !me.ram
            const active = me.started && !ended
            let result
            const prize = winner ? `${names[winner - 1]} wins the brass` : ''
            figures(get('.near'), me)
            figures(get('.far'), other)
            get('.far span').textContent = `${names[1 - index]} · ${other.hp} hp`
            get('.tick').textContent = `Tick ${beat}`
            get('.health div b').textContent = `${me.hp} / 30`
            get('.health div+div b').textContent = `${me.ram} / 55`
            find('.health meter', HTMLMeterElement, el).value = me.hp
            find('.health div+div meter', HTMLMeterElement, el).value = me.ram
            get('.answer b').textContent = String(me.bells)
            get('.eat b').textContent = String(me.food)
            get('.flare b').textContent = `${me.charge}/3`
            canRing = me.bells > 0 && !me.muted
            key('.answer').disabled = !active || !canRing
            key('.eat').disabled = !active || !me.food || me.hp === 30
            key('.back').disabled = !active
            key('.flare').disabled = !active || me.charge !== 3 || me.armed
            if (me.started) {
                locked = true
            }
            target.disabled = locked
            due = me.due
            flash = due ? cueMs(policy, due, now) : Infinity
            ring = false
            el.classList.remove('hot')
            if (!me.started) {
                result = prize || 'Tap your ram'
                if (!locked) {
                    say('Ready · Target once to auto-attack')
                }
            } else if (ended) {
                result = prize || (me.hp ? 'Ram down' : 'Fallen · Try again')
            } else if (me.rang) {
                result = me.first ? 'Answered · First strike' : 'Empty ring · Bell spent'
            } else if (me.struck) {
                result = me.stomp ? `Stomp · −${me.stomp} hp` : 'Stomp missed'
            } else {
                result = prize || (me.swung ? (me.cut ? `Blade · −${me.cut} hp` : 'Blade missed') : 'Hunting')
            }
            if (queued && beat >= queued.at) {
                const effect =
                    queued.action === 'answer'
                        ? me.first
                            ? 'Answered first'
                            : me.rang
                              ? 'Empty ring'
                              : 'Bell kept'
                        : queued.action === 'hunt'
                          ? 'Locked on'
                          : labels[queued.action]
                say(`Tick ${beat} · ${effect}`)
                queued = undefined
            }
            message.textContent = result
            reveal(now)
        },
        reply(action, at, status) {
            if (status === 'Queued') {
                queued = { action, at }
            }
            if (status === 'Late') {
                say(`Late · Tick ${at} closed. ${action === 'answer' ? 'Bell kept.' : 'Order dropped.'}`, true)
            } else {
                say(`${labels[action]} · ${status} · Tick ${at}`)
            }
        },
    }
    return {
        client,
        hunt,
        reveal,
        reset() {
            locked = false
            queued = undefined
        },
        get locked() {
            return locked
        },
    }
}
const panes = names.map((name, i) => pane(name, i))
for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) {
    const key = icons.find((name) => name === el.dataset['icon'])
    if (key) {
        el.insertAdjacentHTML('afterbegin', icon(key))
    }
}

function configure() {
    yard.delay = delay.valueAsNumber
    yard.rough = rough.checked
    node('output').textContent = `${yard.delay} ms each way`
    node('.link').textContent = 'Direct · 0 ms'
    node('.pane+.pane .link').textContent = `${yard.delay} ms each way`
}
function reset() {
    for (const p of panes) {
        p.reset()
    }
    policy = policies.find((p) => p === choice.value) ?? 'reserve'
    node('#explain').textContent = rule[policy]
    yard = new Yard(
        policy,
        panes.map((p) => p.client),
    )
    origin = -1
    for (const el of document.querySelectorAll('.pulse div')) {
        for (const animation of el.getAnimations()) {
            animation.currentTime = 0
        }
    }
    configure()
}
document.addEventListener('visibilitychange', () => {
    origin = -1
})
delay.addEventListener('input', configure)
rough.addEventListener('change', configure)
choice.addEventListener('change', reset)
node('#reset').addEventListener('click', reset)
start.addEventListener('click', () => {
    for (const p of panes) {
        p.hunt()
    }
})
function draw(time: number) {
    if (origin < 0) {
        origin = time - yard.now
    }
    yard.advance(time - origin)
    for (const p of panes) {
        p.reveal(yard.now)
    }
    start.disabled = panes[0]?.locked === true && panes[1]?.locked === true
    requestAnimationFrame(draw)
}
reset()
requestAnimationFrame(draw)
