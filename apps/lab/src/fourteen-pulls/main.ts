import { FixedClock } from '@cutaway/core'

import { muted, party, pause, skull, sound, tones } from './cast.ts'
import { BEATS, BOSS_HP, Fight, MOVES, REVERSE, WARNING } from './fight.ts'
import type { Move } from './fight.ts'
import { Huddle, victory } from './huddle.ts'
import { Sound } from './sound.ts'
import { sigil } from './spells.ts'
import { lettering } from './type.ts'
import { World } from './world.ts'
import type { Phase } from './world.ts'

import './style.css'

function find(selector: string): HTMLElement {
    const el = document.querySelector<HTMLElement>(selector)
    if (!el) {
        throw new Error(`Missing ${selector}`)
    }
    return el
}

const seconds = new FixedClock()
const huddle = new Huddle()
const audio = new Sound()
let seed = Number(new URLSearchParams(location.search).get('seed') ?? 14)
let fight = new Fight(seed)
const canvas = find('#world')
if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError('Missing arena')
}
const world = new World(canvas, fight)
const dialog = find('aside')
const note = find('#message')
const track = find('#clock div')
const bar = find('#bar')
const head = find('header')
const foot = find('footer')
const buttons = find('#moves')
const menu = find('#pause')
const mute = find('#sound')
const again = find('#reset')
const go = find('#continue')
const recap = find('#recap')
const beats = find('#beats')
const counter = find('#alive')
const hpText = find('#percent')
const gold = '#ffcc60'
const white = '#fff1d3'
const fill = Array.from({ length: 101 }, (_, i) => `scaleX(${i / 100})`)
const chooseS = 1.65
const hitS = 1.04
let phase: Phase = 'ready'
let selected: Move = 'Slam'
let preview: Move | null = null
let queued = false
let age = 0
let stop = 0
let menuOpen = false
let totalDeaths = 0
let totalTraps = 0
let lastHp = BOSS_HP

function show(parent: HTMLElement, word: string, color = white, size = 2): void {
    parent.replaceChildren(lettering(word, color, size))
    parent.setAttribute('aria-label', word)
}
function mark(word: string, move: Move | null, color = white): void {
    show(note, word, color)
    if (move) {
        const pic = sigil(move)
        pic.className = 'mark'
        note.prepend(pic)
    }
}
function resize(): void {
    world.resize(innerWidth, innerHeight, head.getBoundingClientRect().bottom + 7, foot.getBoundingClientRect().top - 4)
}

function updateHealth(): void {
    const hp = fight.hp / BOSS_HP
    lastHp = fight.hp
    bar.style.width = `${100 * hp}%`
    show(hpText, `${Math.ceil(hp * 100)}%`)
    show(counter, `${fight.alive}/12`)
    counter.prepend(party.guard)
}

function refresh(): void {
    for (const [i, key] of MOVES.entries()) {
        const b = buttons.children.item(i)
        if (b) {
            b.setAttribute('aria-pressed', String(phase !== 'ready' && selected === key))
            b.toggleAttribute('data-next', queued && selected === key)
            b.toggleAttribute(
                'data-trap',
                Boolean((phase === 'choose' || phase === 'ready') && fight.guess && REVERSE[fight.guess] === key),
            )
        }
    }
}

function prepare(ready: boolean): void {
    if (!ready) {
        fight.prepare()
    }
    phase = ready ? 'ready' : 'choose'
    age = 0
    const { guess, committed } = fight
    if (guess) {
        mark(`${committed} ${committed === 1 ? 'expects' : 'expect'} ${guess}`, guess, tones[guess][2])
    } else if (ready) {
        mark('Choose your first attack', null, gold)
    } else {
        mark(queued ? `Next  ${selected}` : `${selected} again?`, selected)
    }
    track.style.background = gold
    refresh()
}
function begin(): void {
    queued = false
    phase = 'warn'
    age = 0
    fight.cast(selected)
    huddle.record(fight, selected)
    audio.warn(selected)
    mark(selected, selected, tones[selected][2])
    track.style.background = tones[selected][0]
    refresh()
}
function select(move: Move): void {
    if (menuOpen || phase === 'finish' || fight.over) {
        return
    }
    audio.unlock()
    selected = move
    preview = null
    if (phase === 'ready') {
        begin()
    } else {
        audio.tone(280, 720, 0.11, 0.07)
        queued = true
        if (phase === 'choose' && !fight.guess) {
            mark(`Next  ${move}`, move)
        }
        refresh()
    }
}

function strike(): void {
    fight.strike()
    const { move, hits, kills, traps, dodged } = fight
    if (!move) {
        return
    }
    totalTraps += traps
    totalDeaths += kills
    phase = 'hit'
    stop = hits ? 6 : 3
    age = 0
    const pip = beats.children.item(fight.beat - 1)
    if (pip instanceof HTMLElement) {
        pip.style.background = tones[move][0]
    }
    audio.crash(move, hits)
    if (traps) {
        const extra = kills ? `  ${kills} fell` : ''
        mark(`Trap!  ${traps} caught${extra}`, null, gold)
        audio.tone(900, 120, 0.25, 0.18, 0.05)
    } else if (kills) {
        mark(`${hits} hit  ${kills} fell`, null, '#ff9055')
    } else if (hits) {
        mark(`${hits} hit  ${dodged} dodged`, null)
    } else {
        mark(dodged ? `${dodged} dodged` : 'Miss!', null, '#72ffbc')
    }
}

function finish(): void {
    phase = 'finish'
    age = 0
    if (fight.hp) {
        mark('Guild wiped', null, gold)
        audio.crash('Slam', 12)
        totalDeaths += fight.alive
    } else {
        mark('The crown falls', null, gold)
        audio.tone(330, 56, 1.1, 0.45)
    }
}

function decisionS(): number {
    // Show the whole prediction before locking a trap. Otherwise a queued cast only needs the run back.
    return queued && !fight.guess ? 1.3 : chooseS
}

function advance(): void {
    if (stop) {
        stop--
        return
    }
    seconds.step()
    age += seconds.stepS
    switch (phase) {
        case 'choose': {
            if (age >= decisionS()) {
                begin()
            }
            break
        }
        case 'warn': {
            if (fight.move && age >= WARNING[fight.move]) {
                strike()
            }
            break
        }
        case 'hit': {
            if (age > 0.62 && fight.hp !== lastHp) {
                updateHealth()
            }
            if (age >= hitS) {
                if (fight.over) {
                    finish()
                } else {
                    prepare(false)
                }
            }
            break
        }
        case 'finish': {
            if (age > 1.65 && !menuOpen) {
                report()
            }
            break
        }
        case 'ready': {
            break
        }
    }
}

function openPanel(title: string, cta: string): void {
    menuOpen = true
    dialog.hidden = false
    buttons.inert = true
    head.inert = true
    show(find('h2'), title, gold, 3)
    show(go, cta)
    recap.replaceChildren()
    again.hidden = false
}
function closePanel(): void {
    menuOpen = false
    dialog.hidden = true
    buttons.inert = false
    head.inert = false
    go.blur()
}

function report(): void {
    if (fight.hp) {
        openPanel('Guild huddle', `Pull ${fight.pull + 1} >`)
        huddle.regroup(fight, recap)
    } else {
        openPanel('You fell', 'Play again')
        again.hidden = true
        victory(fight, recap, totalDeaths, totalTraps)
    }
}

function pauseGame(): void {
    if (menuOpen || phase === 'finish') {
        return
    }
    openPanel('Paused', 'Resume')
    recap.append(
        lettering('Survive 12 attacks', white, 2),
        lettering('They learn repeats', gold, 2),
        lettering('Switch to trap them', gold, 2),
    )
}

function resetPull(): void {
    closePanel()
    show(find('#pull'), `Pull ${String(fight.pull).padStart(2, '0')}`, gold)
    beats.replaceChildren()
    for (let i = 0; i < BEATS; i++) {
        beats.append(document.createElement('i'))
    }
    beats.append(skull)
    updateHealth()
    stop = 0
    queued = false
    preview = null
    if (fight.pull === 1) {
        fight.prepare()
    }
    world.star = fight.pull === 1 ? 5 : huddle.star
    world.laggard = fight.pull === 1 ? 4 : huddle.laggard
    prepare(true)
    resize()
}
function restart(): void {
    seed++
    fight = new Fight(seed)
    totalDeaths = 0
    totalTraps = 0
    selected = 'Slam'
    resetPull()
}
function proceed(): void {
    audio.unlock()
    if (phase !== 'finish') {
        closePanel()
    } else if (fight.hp) {
        resetPull()
    } else {
        restart()
    }
}

function previewMove(move: Move | null): void {
    preview = move
}

find('h1').append(lettering('Fourteen', white, 6, '#ffdc9c'), lettering('Pulls', '#ffcf53', 6, '#ff8e39'))
for (const [i, move] of MOVES.entries()) {
    const b = document.createElement('button')
    const [accent, hot, , , dark] = tones[move]
    b.style.setProperty('--light', accent)
    b.style.setProperty('--hot', hot)
    b.style.setProperty('--deep', dark)
    const key = document.createElement('kbd')
    key.textContent = String(i + 1)
    b.setAttribute('aria-label', move)
    b.append(sigil(move), lettering(move, white, 3), key)
    b.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') {
            previewMove(move)
        }
    })
    b.addEventListener('pointerleave', () => previewMove(null))
    b.addEventListener('click', () => select(move))
    buttons.append(b)
}
menu.append(pause)
menu.addEventListener('click', pauseGame)
mute.append(sound)
mute.addEventListener('click', () => {
    audio.on = !audio.on
    audio.unlock()
    mute.replaceChildren(audio.on ? sound : muted)
    mute.setAttribute('aria-label', audio.on ? 'Mute sound' : 'Enable sound')
})
go.addEventListener('click', proceed)
again.addEventListener('click', restart)
globalThis.addEventListener('resize', resize)
document.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return
    }
    if (event.key === 'Escape' || event.key === 'p') {
        if (menuOpen && phase !== 'finish') {
            closePanel()
        } else {
            pauseGame()
        }
    }
    if (menuOpen && (event.key === ' ' || event.key === 'Enter') && document.activeElement !== again) {
        event.preventDefault()
        proceed()
    }
    const key = MOVES[Number(event.key) - 1]
    if (key) {
        select(key)
    }
})
document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase !== 'ready') {
        pauseGame()
    }
})
let lastMs = 0
function frame(ms: number): void {
    const steps = seconds.beginFrame((ms - lastMs) * 0.001)
    lastMs = ms
    if (!menuOpen) {
        for (let i = 0; i < steps; i++) {
            advance()
        }
    }
    if (!menuOpen) {
        const progress =
            phase === 'choose' ? 1 - age / decisionS() : phase === 'warn' && fight.move ? age / WARNING[fight.move] : 1
        track.style.transform = fill[Math.round(progress * 100)] ?? 'scaleX(1)'
        world.paint(fight, seconds.timeS, phase, age, selected, preview)
    }
    requestAnimationFrame(frame)
}
resetPull()
requestAnimationFrame(frame)
