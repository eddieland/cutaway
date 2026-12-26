import { beatSec } from '../life.ts'
import { gate } from '../menus/gate.ts'
import { cues, icons } from '../menus/index.ts'
import { picture, sizeKey, volume } from '../menus/roll.ts'
import { isolate, poseName } from '../studies/scene.ts'
import { arms, bout, skill, distance, edge, rivals, styles, timer, until } from './bout.ts'
import type { Blow, Build, Fighter, Order, Rival, Style } from './bout.ts'
import { noise } from './noise.ts'
import { yard } from './yard.ts'

function node<T extends HTMLElement>(selector: string, kind: new () => T): T {
    const el = document.querySelector<T>(selector)
    if (!(el instanceof kind)) {
        throw new TypeError(`Missing ${selector}`)
    }
    return el
}
const key = (id: string) => node(`#${id}`, HTMLButtonElement)
for (const el of document.querySelectorAll<HTMLButtonElement>('button')) {
    el.classList.add('bw-button')
    const art = icons.find((k) => k === el.dataset['icon'])
    if (art) {
        picture(el, art)
    }
}
node('#crest i', HTMLElement).innerHTML = gate
node('#options', HTMLElement).prepend(sizeKey())
const touch = cues()

const land = node('#land', HTMLCanvasElement)
const scene = yard(land, node('#ink', HTMLCanvasElement))
const sound = noise()
const guide = node('#guide', HTMLDialogElement)
const rival = node('#rival', HTMLSelectElement)
const pace = node('#pace div', HTMLElement)
const fight = key('fight')
const note = node('#note', HTMLElement)
const message = node('#event', HTMLElement)
const order = node('#order', HTMLElement)
const stance = key('stance')
const profiles: Build[] = ['Pure', 'Half', 'Round']
const choices: Order[] = [...styles, 'answer', 'eat', 'flare', 'back', 'close']
const names: Record<Order, string> = {
    wait: 'Auto',
    Blade: 'Reed knife',
    Bow: 'Rook bow',
    Spark: 'Kiln rod',
    answer: 'Answer',
    eat: 'Hearth roll',
    flare: 'Flare',
    back: 'Back',
    close: 'Close',
}
let build: Build = 'Pure'
let style: Style = 'Blade'
let name: Rival = 'Malt rook'
let seed = 729
let game = bout(style, build, name, seed)
let phase: 'ready' | 'running' | 'ended' = 'ready'
let queued: Order = 'wait'
let plan: Order = 'wait'
let fraction = 0
let lastFrame = -1
let intent = game.preview('wait', 'wait')
let quiet = 0
let hits = ''
let prior = seed
const next = key('next')
const retry = key('retry')
const lesson = node('#lesson', HTMLElement)
function target() {
    return game.guest ? 'Kiln ram' : name
}
function hint() {
    if (game.guest) {
        return 'Outshoot mudPie. Deal 28 and survive to win the brass.'
    }
    if (name === 'Malt rook') {
        return 'Two pecks in a row. Answer as the wings lift.'
    }
    if (name === 'Kiln ram') {
        return 'Back out of the stomp. Ring to finish it first.'
    }
    if (name === 'Fen latch') {
        return 'Answer the small claw. Back away from the big one.'
    }
    return build === 'Round'
        ? 'Switch freely or train Defense with Guard.'
        : 'Answer their swing to strike first. Risk a sure hit.'
}
function forecast() {
    const { right: b, left: a } = intent
    const alert = a.hp <= arms[b.weapon].low + arms[b.weapon].spread - 1 + Math.floor(skill(b) / 10) + (b.armed ? 5 : 0)
    if (intent.a.first) {
        return intent.b.first ? 'Bells clash · Both hit' : 'You go first · Risk a sure hit'
    }
    if (intent.b.attempt && !intent.b.inside) {
        return 'Clear of the strike'
    }
    if (intent.b.first || intent.b.attempt) {
        let danger = intent.b.first ? 'Answer' : b.armed ? 'Flare' : arms[b.weapon].name
        if (b.weapon === 'Peck') {
            danger = b.second ? 'Second peck' : 'First peck'
        }
        if (b.weapon === 'Claw') {
            danger = 'Small claw'
        }
        if (b.weapon === 'Crush') {
            danger = 'Crush'
        }
        if (b.weapon === 'Hoof') {
            danger = 'Stomp'
        }
        return alert ? `Lethal · ${danger}!` : `${danger} next!`
    }
    if (b.home === 'Claw') {
        if (b.weapon === 'Crush') {
            return 'Big claw rising'
        }
        return b.openUntil > game.beat ? 'Shell pinned open' : 'Shell shut · Flare pierces'
    }
    if (b.home === 'Hoof' && b.due - game.beat === 2) {
        return 'Hooves rising · 2 beats'
    }
    return ''
}

function score(id: string, f: Fighter, label: string, due: number) {
    node(`#${id} strong`, HTMLElement).textContent = label
    node(`#${id} b`, HTMLElement).textContent = `${f.hp} / ${f.max}`
    node(`#${id} i`, HTMLElement).style.width = `${(100 * f.hp) / f.max}%`
    node(`#${id} span`, HTMLElement).textContent = `${f.weapon} · ${f.armed ? 'Flare' : f.beast ? 'Wild' : f.build}`
    const mark = node(`#${id} em`, HTMLElement)
    mark.classList.toggle('now', due === 1 && phase === 'running')
    mark.textContent =
        phase === 'ended'
            ? f.hp
                ? 'Standing'
                : 'Fallen'
            : phase === 'ready'
              ? id === 'foe'
                  ? rivals[name].role
                  : `${f.bells} bell${f.bells === 1 ? '' : 's'}`
              : due === 1
                ? id === 'hero' && intent.a.first && !intent.b.first
                    ? 'First!'
                    : 'Next!'
                : `In ${due}`
}
function outcome(blow: Blow, who: string) {
    if (blow.ringing && !blow.first) {
        return `${who} rang empty`
    }
    if (!blow.contact) {
        return ''
    }
    const what = blow.flare ? `${who} · Flare` : blow.first ? `${who} · Answer` : who
    return blow.damage ? `${what} hit ${blow.damage}` : `${what} · ${blow.contact}`
}
function show() {
    const { left: a, right: b, beat } = game
    const active = phase === 'running'
    document.body.dataset['phase'] = phase
    intent = game.preview(queued, plan)
    const youNext = intent.a.first || intent.a.attempt
    const rivalNext = intent.b.first || intent.b.attempt
    score('hero', a, 'You', youNext ? 1 : 1 + until(intent.left, intent.right, beat + 1))
    score('foe', b, target(), rivalNext ? 1 : 1 + until(intent.right, intent.left, beat + 1))
    node('#beat', HTMLElement).textContent = String(beat)
    fight.textContent = active ? 'Yield' : phase === 'ended' ? 'Again' : b.beast ? 'Hunt' : 'Duel'
    fight.classList.toggle('running', active)
    const won = phase === 'ended' && a.hp > 0 && !b.hp
    retry.hidden = phase !== 'ended'
    next.hidden = !won || rival.selectedIndex >= 3
    next.textContent = rival.selectedIndex === 2 ? 'Prize bout' : 'Next beast'
    lesson.textContent = game.guest ? `Brass · You ${55 - b.hp - game.points}   /   mudPie ${game.points}` : ''
    rival.disabled = active
    for (const id of profiles) {
        key(id).disabled = active
        key(id).setAttribute('aria-pressed', String(build === id))
    }
    for (const id of choices) {
        if (id === 'wait') {
            continue
        }
        const el = key(id)
        const weapon = id === 'Blade' || id === 'Bow' || id === 'Spark'
        const locked =
            id === 'answer'
                ? !a.bells || a.muted || a.weapon !== a.home
                : id === 'eat'
                  ? !a.food || a.hp === a.max
                  : id === 'flare'
                    ? a.charge < 3 || a.armed
                    : id === 'back'
                      ? !a.tile
                      : false
        el.disabled = !weapon && (!active || locked)
        el.classList.toggle('queued', id === queued)
        if (weapon) {
            el.setAttribute('aria-pressed', String(id === a.weapon))
        }
    }
    const stepBack = (b.weapon === 'Hoof' || b.weapon === 'Crush') && rivalNext && !key('back').disabled
    const reply = rivalNext && !key('answer').disabled && !stepBack
    key('answer').classList.toggle('live', reply)
    key('back').classList.toggle('live', stepBack)
    key('flare').classList.toggle('live', !rivalNext && !key('flare').disabled)
    key('eat').classList.toggle('live', !rivalNext && a.hp <= 8 && !key('eat').disabled)
    if (active && a.hp <= 8) {
        key('flare').classList.remove('live')
    }
    node('#answer b', HTMLElement).textContent = String(a.bells)
    node('#eat b', HTMLElement).textContent = String(a.food)
    node('#flare b', HTMLElement).textContent = a.armed ? 'On' : `${a.charge}/3`
    const trained = a.stance === 'Guard' ? 'Defense' : a.weapon === 'Bow' || a.weapon === 'Spark' ? a.weapon : 'Blade'
    const locked = build !== 'Round' && a.home !== a.weapon
    stance.disabled = build !== 'Round' || phase === 'ended'
    stance.textContent = locked
        ? 'Seal · No practice'
        : `${stance.disabled ? '' : '↻ '}${trained} +${a.practice[trained]}`
    const advantage = edge(a.weapon, b.weapon)
    const matchup = b.beast
        ? rivals[name].role
        : advantage > 0
          ? 'Advantage'
          : advantage < 0
            ? 'Disadvantage'
            : 'Even match'
    const gap = distance(a, b)
    if (phase === 'ready') {
        message.textContent = game.guest ? 'Race for the brass' : `Tap ${name} to ${b.beast ? 'hunt' : 'duel'}`
        note.textContent = hint()
        order.textContent = `${names[style]} · ${matchup}`
    } else if (active) {
        message.textContent =
            forecast() || (youNext ? 'Your swing next' : `${gap} tile${gap === 1 ? '' : 's'} apart · ${matchup}`)
        note.textContent = hits || 'Auto attack'
        order.textContent =
            queued === 'wait'
                ? a.armed
                    ? 'Flare armed'
                    : a.muted && a.bells
                      ? 'Swing to free the bell'
                      : locked
                        ? 'Switch home to ring'
                        : `Auto · ${gap} tile${gap === 1 ? '' : 's'} apart`
                : `Beat ${beat + 1} · ${names[queued]} queued`
    } else {
        message.textContent =
            !a.hp && !b.hp ? 'Double fall' : a.hp && b.hp ? 'You yielded' : a.hp ? 'Victory' : 'Defeat'
        note.textContent = hits
        if (game.guest && won) {
            message.textContent = game.points >= 28 ? 'mudPie wins the brass' : 'The brass is yours'
        }
        if (!a.hp && !game.guest) {
            lesson.textContent = hint()
        }
        order.textContent = `${beat} beats`
    }
}
function reset() {
    game = bout(style, build, name, seed)
    queued = plan = 'wait'
    phase = 'ready'
    fraction = 0
    quiet = 0
    hits = ''
    scene.reset(game)
    show()
}
function begin() {
    if (phase === 'running') {
        return
    }
    const guard = game.left.stance
    reset()
    game.left.stance = guard
    phase = 'running'
    prior = seed
    seed = (seed + 0x9e3779b9) >>> 0
    sound.wake()
    sound.sound(1023, 0.31, 0.08, true)
    scene.say(build === 'Round' ? 'nice coat' : build === 'Half' ? 'sold a bell?' : 'two bells again!')
    show()
}
function tick() {
    const { left: a, right: b } = game
    const before = a.hp
    const result = game.step(queued, plan)
    scene.resolve(result.a, result.b, result.shot)
    sound.play(a, result.a)
    sound.play(b, result.b)
    const log = []
    if (game.guest && result.shot) {
        sound.play(game.guest, result.shot)
        log.push(outcome(result.shot, 'mudPie'))
    }
    if (queued === 'eat') {
        log.push(`Ate +${Math.min(8, a.max - before)}`)
        sound.sound(2218, 0.25, 0.13)
    }
    if (plan === 'eat') {
        log.push(`${name} ate`)
    }
    if (queued === 'flare') {
        log.push('Flare armed')
    }
    if (queued === 'Blade' || queued === 'Bow' || queued === 'Spark') {
        log.push(names[queued])
    }
    if (result.a.contact) {
        log.push(outcome(result.a, 'You'))
    }
    if (result.b.contact) {
        log.push(outcome(result.b, target()))
    }
    if (log.length > 0) {
        hits = `${game.beat} · ${log.join(' · ')}`
        quiet = 0
    } else if (++quiet > 1) {
        hits = ''
    }
    if (result.a.ringing && !result.a.first) {
        scene.say('rang at thin air')
    } else if (result.b.contact === 'Short') {
        scene.say('nice feet')
    } else if (result.a.first && result.b.first) {
        scene.say('both rang!')
    } else if (result.a.first) {
        scene.say('heard that one')
    } else if (result.b.flare) {
        scene.say('mind the sparks')
    } else if (plan === 'eat' && !b.food) {
        scene.say('both rolls gone')
    } else if (result.a.damage >= 11) {
        scene.say('felt that from here')
    }
    if (!a.hp || !b.hp) {
        phase = 'ended'
        scene.say(!a.hp && !b.hp ? 'call it even?' : a.hp ? 'again again!' : a.food ? 'rolls in pocket!' : 'so close')
        sound.sound(103, 0.37, 0.18, true)
    }
    queued = 'wait'
    plan = rivals[name].smart ? timer(b, a, game.beat) : 'wait'
    show()
}
function command(action: Order) {
    sound.wake()
    if (phase !== 'running') {
        if (action === 'Blade' || action === 'Bow' || action === 'Spark') {
            style = action
            reset()
        }
        return
    }
    queued = queued === action ? 'wait' : action
    sound.sound(410, 0.048, 0.075, true)
    show()
}

function selectBuild(id: Build) {
    build = id
    reset()
}
for (const id of profiles) {
    key(id).addEventListener('click', () => selectBuild(id))
}
for (const id of choices) {
    if (id !== 'wait') {
        key(id).addEventListener('click', () => command(id))
    }
}
retry.addEventListener('click', () => {
    seed = prior
    begin()
})
next.addEventListener('click', () => {
    rival.selectedIndex++
    rival.dispatchEvent(new Event('change'))
})
stance.addEventListener('click', () => {
    game.left.stance = game.left.stance === 'Practice' ? 'Guard' : 'Practice'
    show()
})
rival.addEventListener('change', () => {
    const match = Object.keys(rivals).find((s): s is Rival => s === rival.value)
    if (match) {
        name = match
        reset()
    }
})
fight.addEventListener('click', () => {
    if (phase === 'running') {
        phase = 'ended'
        queued = 'wait'
        hits = 'Choose a rival or try the same bout again.'
        show()
    } else {
        begin()
    }
})
land.addEventListener('pointerdown', (e) => {
    if (phase !== 'running') {
        begin()
    } else if (e.clientX < land.clientWidth * 0.32) {
        command('back')
    } else if (e.clientX > land.clientWidth * 0.68) {
        command('close')
    } else {
        command('wait')
    }
})
key('sound').addEventListener('click', () => {
    const muted = sound.toggle()
    touch.toggle()
    volume(key('sound'), muted)
    key('sound').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute')
})
key('help').addEventListener('click', () => {
    touch.cloth()
    guide.showModal()
})
document.addEventListener('visibilitychange', () => {
    lastFrame = -1
})
function frame(ms: number) {
    const dt = lastFrame < 0 ? 0 : Math.min(0.25, (ms - lastFrame) * 0.001)
    lastFrame = ms
    if (!guide.open && !document.hidden) {
        if (phase === 'running') {
            fraction += dt / beatSec
            if (fraction >= 1) {
                fraction--
                tick()
            }
        }
        pace.style.transform = `scaleX(${phase === 'running' ? fraction : 0})`
        scene.draw(
            game,
            target(),
            phase === 'ready',
            phase === 'running' || poseName === 'fight' ? intent : undefined,
            poseName === 'fight' ? 0.22 : beatSec * (1 - fraction),
            dt,
        )
    }
    requestAnimationFrame(frame)
}
reset()
if (poseName === 'fight') {
    isolate(land)
    name = 'Kiln ram'
    game = bout('Blade', 'Pure', name, 1)
    queued = 'answer'
    for (let i = 0; i < 10; i++) {
        game.step(i === 5 ? 'eat' : 'wait', 'wait')
    }
    scene.reset(game)
    show()
}

requestAnimationFrame(frame)
