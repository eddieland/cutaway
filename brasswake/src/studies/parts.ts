import { bagSize, shotLimit } from '../bag/carry.ts'
import { name, purpose } from '../bag/run.ts'
import type { Item } from '../bag/run.ts'
import {
    bar,
    button,
    cues,
    dialog,
    headLabel,
    icon,
    icons,
    list,
    number,
    panel,
    slot,
    tabs,
    toast,
    tooltip,
} from '../menus/index.ts'

import './parts.css'

const view = document.querySelector('main')
const score = document.querySelector('header')
const tray = document.querySelector('footer')
const frame = document.querySelector('iframe')
if (!view || !tray || !score || !frame) {
    throw new Error('Missing stage')
}

const sound = cues()
const notice = toast()
const head = headLabel('Ladder on shoulder')
frame.after(head.node)
new ResizeObserver(() => {
    head.place(frame.clientWidth * 0.45, frame.clientHeight * 0.31)
}).observe(frame)

// Inspect both sizes together, including the less familiar world tools.
const gallery = list(
    ...icons.map((key) => {
        const row = document.createElement('div')
        row.innerHTML = icon(key) + icon(key)
        row.append(key)
        return row
    }),
)
gallery.className += ' gallery'

const contents: Item[] = ['sap', 'wedge', 'roll', 'roll', 'bow', 'shafts', 'coins', 'wood', 'wood', 'scale']
const counts: Partial<Record<Item, number>> = { sap: 10, shafts: shotLimit, coins: 40 }
const load = document.createElement('div')
load.className = 'load'
const total = number(contents.length, 2)
const count = document.createElement('div')
count.append(total, ` / ${bagSize} places`)
const grid = document.createElement('div')
grid.className = 'grid'
load.append(count, grid)
function recount() {
    total.textContent = String(grid.querySelectorAll(':enabled').length)
}
for (const item of contents) {
    const key = slot(name[item], item, counts[item])
    tooltip(key, purpose[item])
    const drop = button('Drop here', 'drop')
    const prompt = dialog(name[item], list(purpose[item]), drop)
    document.body.append(prompt)
    key.addEventListener('click', () => {
        sound.cloth()
        prompt.showModal()
    })
    drop.addEventListener('click', () => {
        prompt.close()
        const empty = slot('Free')
        empty.disabled = true
        key.replaceWith(empty)
        prompt.remove()
        recount()
        sound.brass()
        notice.show(`${name[item]} left by the jig.`)
        pack.focus()
    })
    grid.append(key)
}
for (let i = contents.length; i < bagSize; i++) {
    const free = slot('Free')
    free.disabled = true
    grid.append(free)
}
const pages = tabs('West road', { Satchel: load, '32 / 64 px': gallery })
const sheet = panel('West road', pages)
view.append(sheet)

const pack = button('Bag', 'bag')
const yard = button('Yard', 'bell')
const type = button('Aa')
type.setAttribute('aria-label', 'Large letters')
type.setAttribute('aria-pressed', 'false')
const audio = button('Sound', 'sound')
audio.setAttribute('aria-pressed', 'true')
const keys = document.createElement('nav')
keys.append(pack, yard, type, audio)
tray.append(notice.node, keys)

function life(who: string, hp: number, max: number) {
    const row = document.createElement('div')
    row.append(who, document.createElement('br'), ' ', number(hp, 2), ` / ${max}`, bar(who, hp, max))
    return row
}
score.append(life('You', 22, 30), 'Tick 10', life('Ram', 38, 55))
function showPack(open: boolean) {
    sheet.hidden = !open
    pack.setAttribute('aria-expanded', String(open))
}
showPack(true)
yard.setAttribute('aria-pressed', 'false')
pack.addEventListener('click', () => {
    sound.cloth()
    showPack(sheet.hidden === true)
    if (sheet.hidden === false) {
        pages.querySelector<HTMLButtonElement>('button[aria-selected=true]')?.focus()
    }
})
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet.hidden === false && !document.querySelector('dialog[open],:popover-open')) {
        showPack(false)
        pack.focus()
    }
})
yard.addEventListener('click', () => {
    const fight = score.hidden === true
    sound.brass()
    yard.setAttribute('aria-pressed', String(fight))
    showPack(!fight)
    pack.disabled = fight
    score.hidden = !fight
    head.node.hidden = fight
    frame.title = fight ? 'The yard' : 'West road'
    frame.src = fight ? '/workshop/combat?menuPose=fight' : '/workshop/bag?menuPose=pack'
})
type.addEventListener('click', () => {
    const large = document.body.classList.toggle('bw-large')
    type.setAttribute('aria-pressed', String(large))
})
audio.addEventListener('click', () => {
    const muted = sound.toggle()
    audio.innerHTML = icon(muted ? 'mute' : 'sound')
    audio.append(muted ? 'Muted' : 'Sound')
    audio.setAttribute('aria-pressed', String(!muted))
    sound.brass()
})
