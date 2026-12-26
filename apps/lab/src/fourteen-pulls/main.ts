import { bays, amount } from './fight.ts'
import type { Bay } from './fight.ts'
import { scene } from './hall.ts'
import { Round } from './round.ts'
import { soundscape } from './sound.ts'

import './tide.css'

function find<T extends HTMLElement>(result: T | null): T {
    if (!result) {
        throw new Error('Missing element')
    }
    return result
}
const house = find(document.querySelector<HTMLElement>('#house'))
const floor = find(document.querySelector<HTMLElement>('#floor'))
const dialog = find(document.querySelector('dialog'))
const sound = find(document.querySelector<HTMLElement>('#sound'))
const visit = find(document.querySelector<HTMLElement>('#visit'))
const call = find(document.querySelector<HTMLElement>('#call'))
const hint = find(document.querySelector<HTMLElement>('#hint'))
const draw = scene(find(document.querySelector('canvas')))
const keys = [...document.querySelectorAll<HTMLButtonElement>('#keys button')]
const leftLabel = find(document.querySelector<HTMLElement>('#keys span'))
const label = ['left', 'middle', 'right']
function notches(selector: string, tag: string) {
    const container = find(document.querySelector<HTMLElement>(selector))
    return Array.from({ length: amount }, () => {
        const node = document.createElement(tag)
        container.append(node)
        return node
    })
}
const rack = notches('#rack', 'i')
const stops = notches('#stops', 'b')
const runs = notches('#runs', 'b')

function newRound() {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1
    return new Round(seed)
}

let r = newRound()
let audio: ReturnType<typeof soundscape> | undefined
function order(title: string, detail: string) {
    call.textContent = title
    hint.textContent = detail
}

function cue() {
    const { phase, fight: f } = r
    const { play } = f
    if (phase === 'start') {
        order('You are the gate.', 'Tap a bay to crush the wedge carrier.')
    } else if (phase === 'drop') {
        order(`Dropping ${label[r.bay ?? 0] ?? 'left'}`, '')
    } else if (phase === 'drain') {
        if (!r.cut) {
            order('You held.', 'Two piles of scrap make a wedge.')
        } else if (r.saved) {
            order('Scraps pin a catch.', 'Their next rope will slip.')
        } else {
            order('They crossed.', 'One catch lost.')
        }
    } else if (phase === 'impact' || (phase === 'cross' && f.turn > 0)) {
        if (f.visit === 1 && f.turn >= 2 && f.turn <= 5) {
            const lesson = [
                '',
                '',
                'Drop before the white rings run out.',
                'Seven crossings cost a catch.',
                'Seven wedges pin the gate open.',
                'Seven stops hold them off.',
            ]
            order(r.saved ? 'Stopped!' : 'They crossed.', lesson[f.turn] ?? '')
        } else if (r.saved) {
            const fall = r.victim ? `${r.victim} fell.` : ''
            const count = f.visit === 1 ? 'Seven stops hold the gate.' : f.stops === 6 ? 'One more stop.' : ''
            order(r.rope ? 'Rope cut!' : 'Stopped!', `${fall} ${count}`.trim())
        } else if (r.bay === undefined && phase === 'impact') {
            order('Too late.', 'They crossed.')
        } else {
            order('They crossed.', r.rope ? 'The rope pulled them clear.' : 'Seven crossings cost a catch.')
        }
    } else if (phase === 'cross') {
        const returnCue =
            f.visit === 2 ? 'Watch for a taut rope.' : f.hall.scrap ? 'They only need the scraps.' : 'The seven return.'
        order(`Visit ${String(f.visit)}`, returnCue)
    } else if (phase === 'ready') {
        if (f.visit === 1) {
            order('Stop the carrier.', `${play.driver} has the wedge.`)
        } else if (play.slipped) {
            order('The wedge slipped!', 'Strike the wedge carrier.')
        } else if (f.visit <= 3 && play.taut) {
            order('Rope tight!', `Drop on ${play.mate} at the far end.`)
        } else if (f.visit <= 3) {
            order('No rope.', 'Strike the wedge carrier.')
        } else if (play.taut) {
            order('Rope tight!', 'Hit the hauler.')
        } else if (play.slack) {
            order('Rope slack.', 'Strike the wedge carrier.')
        } else {
            order('Stop the carrier.', 'Follow the wedge.')
        }
    } else if (phase === 'pin') {
        order('The seventh wedge.', '')
    } else if (phase === 'heave') {
        order('All seven heave.', '')
    } else if (phase === 'wait') {
        order('Let the fleet through.', 'Tap anywhere.')
    } else if (phase === 'raise') {
        order('The gate rises.', '')
    } else {
        const scraps = f.hall.pins.filter((pin) => pin === 'scrap').length
        const result = scraps === 7 ? 'All seven catches went to scrap.' : `${scraps} of seven wedges made of scrap.`
        order('The fleet is home.', `${f.visit} visits. ${result}`)
    }
}

function sync(changed: boolean) {
    house.dataset['phase'] = r.phase
    const { fight: f } = r
    const ending = f.over
    house.classList.toggle('ending', ending)
    sound.classList.toggle('mute', !r.sound)
    sound.setAttribute('aria-label', r.sound ? 'Mute sound' : 'Enable sound')
    visit.textContent = String(f.visit).padStart(2, '0')
    const { play } = f
    const mover = play.taut ? play.mate : play.driver
    const where = label[play.taut ? play.other : play.carrier]
    if (r.phase === 'ready' || r.phase === 'start') {
        floor.setAttribute('aria-label', `${mover} ${play.taut ? 'hauls' : 'carries the wedge'} in the ${where} bay.`)
    } else {
        floor.removeAttribute('aria-label')
    }
    find(document.querySelector<HTMLElement>('#rack')).setAttribute(
        'aria-label',
        `${f.hall.pins.length} of seven pinned`,
    )
    for (const [i, slot] of rack.entries()) {
        const pin = f.hall.pins[i]
        slot.className = pin ? `won ${pin}` : i === f.hall.pins.length && f.hall.scrap ? 'split' : ''
        stops[i]?.classList.toggle('lit', i < f.stops)
        runs[i]?.classList.toggle('lit', i < f.runs)
    }
    for (const [i, key] of keys.entries()) {
        key.disabled = r.phase !== 'start' && r.phase !== 'ready' && r.phase !== 'wait'
        key.classList.toggle('pressed', r.phase === 'drop' && r.bay === i)
        key.setAttribute('aria-label', ending ? 'Raise the gates' : `Drop ${label[i]} gate`)
    }
    leftLabel.textContent = ending ? 'Raise all three' : 'Left'
    cue()
    audio?.(r, changed)
}

function tap(bay: Bay) {
    if (r.paused) {
        return
    }
    if (r.sound && typeof AudioContext !== 'undefined') {
        audio ??= soundscape()
    }
    const current = r.phase
    r.tap(bay)
    if (current !== r.phase) {
        sync(true)
    }
}
floor.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) {
        return
    }
    const key = e.target instanceof Element ? e.target.closest('button') : null
    if (key instanceof HTMLButtonElement && !r.fight.over) {
        const bay = bays[keys.indexOf(key)]
        if (bay !== undefined) {
            tap(bay)
        }
        return
    }
    const bounds = floor.getBoundingClientRect()
    const b = bays[Math.floor((3 * (e.clientX - bounds.left)) / bounds.width)]
    if (b !== undefined) {
        tap(b)
    }
})
for (const [i, key] of keys.entries()) {
    key.addEventListener('click', (e) => {
        if (!e.detail) {
            tap(bays[i] ?? 0)
        }
    })
}

function pause() {
    if (r.paused) {
        return
    }
    r.paused = true
    dialog.showModal()
    sync(false)
}
function resume() {
    dialog.close()
    r.paused = false
    sync(false)
}
function reset() {
    const old = r.sound
    r = newRound()
    r.sound = old
    resume()
}

find(document.querySelector<HTMLElement>('#pause')).addEventListener('click', pause)
find(document.querySelector<HTMLElement>('#resume')).addEventListener('click', resume)
find(document.querySelector<HTMLElement>('#restart')).addEventListener('click', reset)
find(document.querySelector<HTMLElement>('#again')).addEventListener('click', reset)
dialog.addEventListener('cancel', resume)
sound.addEventListener('click', () => {
    r.sound = !r.sound
    if (r.sound && typeof AudioContext !== 'undefined') {
        audio ??= soundscape()
    }
    sync(false)
})

document.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) {
        return
    }
    const index = bays[Number(e.key) - 1]
    if (index !== undefined) {
        tap(index)
    }
    if ((e.key === 'Escape' || e.key === 'p') && !r.paused) {
        e.preventDefault()
        pause()
    }
})
document.addEventListener('visibilitychange', () => {
    if (document.hidden && r.phase !== 'home' && r.phase !== 'start') {
        pause()
    }
})

let last = 0
function frame(time: number) {
    const current = r.phase
    r.tick(Math.min(80, time - last))
    last = time
    if (current !== r.phase) {
        sync(true)
    }
    if (!r.paused) {
        draw(r)
    }
    requestAnimationFrame(frame)
}
sync(false)
requestAnimationFrame(frame)
