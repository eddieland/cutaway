import { bagSize, shotLimit } from '../bag/carry.ts'
import { arms } from '../combat/bout.ts'
import { name } from '../bag/run.ts'
import type { Item } from '../bag/run.ts'
import { gate } from '../menus/gate.ts'
import { icon } from '../menus/icons.ts'
import type { Icon } from '../menus/icons.ts'

import '../menus/type.css'
import './layout.css'
import './cloth.css'
import './press.css'
import './brass.css'

const params = new URLSearchParams(location.search)
const looks = ['cloth', 'press', 'brass']
const look = looks.find((key) => key === params.get('look')) ?? 'cloth'
const scenes = ['pack', 'fight', 'skill', 'sale', 'quiet']
const scene = scenes.find((key) => key === params.get('scene')) ?? 'pack'
const night = params.has('night')
const page = scene === 'pack' ? 'bag' : scene === 'fight' ? 'combat' : 'skills'
const stage = document.querySelector('iframe')
const main = document.querySelector('main')
if (!stage || !main) {
    throw new Error('Missing study')
}
document.body.className = `${look} ${scene}`
const path = scene === 'quiet' ? '/' : `/workshop/${page}`
stage.src = `${path}?menuPose=${scene}&skip&quality=high&people=350${night ? '&night' : ''}`

const pin = `<svg class="pin" aria-hidden="true" viewBox="0 0 72 72">
 <path fill="#b47534" d="M36 0 61 10 72 36 62 61 36 72 10 62 0 36 10 10z"/>
 <path fill="#ffdd89" d="M36 0 61 10 36 36 10 62 0 36 10 10z"/>
 <circle cx="36" cy="36" r="30" fill="#112728" stroke="#5f482c" stroke-width="3"/>
 <circle cx="36" cy="36" r="23" fill="none" stroke="#c89141" stroke-width="2" stroke-dasharray="2 4"/>
 <path fill="#ffe191" d="m36 9-7 21-16 6 16 6 7 21 7-21 16-6-16-6z"/>
 <path fill="#c67832" d="m36 9 7 21 16 6-23 0zm0 54-7-21-16-6h23z"/></svg>`
const mark = look === 'brass' ? pin : gate
const clock = night ? '23:40' : '12:15'
function words(title: string, detail: string) {
    return `<span class="words"><small>${detail}</small><strong>${title}</strong></span>`
}
function drawKey(pic: Icon, label: string, value = '') {
    return `<button class="key ${pic}">${icon(pic)}<span>${label}</span>${value && `<b>${value}</b>`}</button>`
}
function heading(title: string, detail: string) {
    return `<header>${mark}${words(title, detail)}<button aria-label="Close" class="exit">×</button></header>`
}
function place(where: string) {
    return `<div class="place plate">${icon(night ? 'moon' : 'sun')}${words(where, clock)}</div>`
}
const items: Item[] = ['sap', 'wedge', 'roll', 'roll', 'bow', 'shafts', 'coins', 'wood', 'wood', 'scale']
function pack() {
    const cells = Array.from({ length: bagSize }, (_, i) => {
        const k = items[i]
        if (!k) {
            return '<span class="cell empty"><span>Free</span></span>'
        }
        const n = k === 'sap' ? 10 : k === 'shafts' ? shotLimit : k === 'coins' ? 40 : 0
        const label =
            k === 'wood'
                ? 'Wood'
                : k === 'shafts'
                  ? 'Shafts'
                  : k === 'roll'
                    ? 'Bread'
                    : k === 'scale'
                      ? 'Scale'
                      : name[k]
        return `<button class="cell ${k}" aria-label="${name[k]}" aria-pressed="${k === 'scale'}">${icon(k)}
 <span>${label}</span>${n ? `<b>${n}</b>` : ''}</button>`
    }).join('')
    const gear = `<div class="gear">
 <div>${icon('axe')}${words('Axe', 'In hand')}</div>
 <div>${icon('ladder')}${words('Ladder', 'Shoulder')}</div></div>`
    const info = `<div class="totals"><span>10 / ${bagSize} places</span><span>Bread   2</span></div>`
    const action = `<div class="item">${icon('scale')}${words('Mirror scale', 'Selected')}
 <button class="accent">Drop here</button></div>`
    return `${place('River jig')}<section class="plate load">${heading('Satchel', 'West road')}${info}
 ${gear}<div class="cells">${cells}</div>${action}</section>`
}
function score(title: string, now: number, max: number, when: string) {
    return `<div class="score"><span>${title}</span><b>${now} / ${max}</b>
 <meter min="0" max="${max}" value="${now}" aria-label="${title} health"></meter><small>${when}</small></div>`
}
function fight() {
    return `<div class="plate scores">${score('You', 22, 30, 'First on 11')}
 <div class="tick"><small>Tick</small>10</div>${score('Kiln ram', 38, 55, 'Stomp on 11')}</div>
 <section class="plate deck">
 <div class="call"><span>${icon('knife')} ${arms.Blade.name}</span><strong>You strike first</strong>
 <span class="bells">${icon('bell')}${icon('bell')} 2 bells</span></div>
 <div class="ledger"><span>9 · You hit 10</span><span>11 · Answer queued</span></div>
 <div class="track"></div><div class="actions">
 ${drawKey('bell', 'Answer', '2')}${drawKey('roll', 'Bread', '1')}${drawKey('flare', 'Flare', '3/3')}
 ${drawKey('back', 'Back')}${drawKey('close', 'Close')}</div></section>`
}
function skill() {
    return `${place('Riverbank')}<section class="plate slip">${heading('Second echo', 'Cutting  ·  10 drawn')}
 <div class="story">${icon('sap')}<p>Catch two drops a tick earlier.</p></div>
 <div class="offer"><span>Sap  10 / 10</span><button class="accent">Wax pole</button></div></section>`
}
function sale() {
    return `${place('Riverbank')}<section class="plate slip">${heading('Nell', 'Lantern lodge')}
 <p>“I can raise the walk today. Will you sell me your pole?”</p>
 <div class="receipt">${icon('pole')} Waxed pole <span>${icon('coins')}18 coins</span></div>
 <div class="offer"><button>Keep it</button><button class="accent">Sell for 18</button></div></section>`
}
function quiet() {
    const speech = params.has('talk') ? '<div class="speech">who moved my tree</div>' : ''
    return `${place('Bellwick')}${speech}<nav class="plate">
 ${drawKey('map', 'Map')}${drawKey('bag', 'Satchel')}${drawKey('horn', 'Horn')}${drawKey('sound', 'Sound')}</nav>`
}
main.innerHTML =
    scene === 'pack'
        ? pack()
        : scene === 'fight'
          ? fight()
          : scene === 'sale'
            ? sale()
            : scene === 'skill'
              ? skill()
              : quiet()

// Review the same shot under another treatment without advancing a tick.
function change(key: string, value: string) {
    params.set(key, value)
    location.search = params.toString()
}
globalThis.addEventListener('keydown', (event) => {
    if (picker.open || event.ctrlKey || event.altKey || event.metaKey) {
        return
    }
    const index = Number(event.key) - 1
    const choice = looks[index]
    if (choice) {
        change('look', choice)
    }
    if (event.key === 'n') {
        if (night) {
            params.delete('night')
            location.search = params.toString()
        } else {
            change('night', '')
        }
    }
    const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (delta) {
        change('scene', scenes[(scenes.indexOf(scene) + delta + 5) % 5] ?? 'quiet')
    }
})

// Tapping a drawing brings up the comparison controls on phones.
const picker = document.createElement('dialog')
picker.setAttribute('aria-label', 'Compare studies')
function options(keys: string[], labels: string[], current: string) {
    return keys
        .map((key, i) => `<option value="${key}" ${key === current ? 'selected' : ''}>${labels[i]}</option>`)
        .join('')
}
picker.innerHTML = `<form>
 <label>Material<select name="look">
  ${options(looks, ['Dyer’s roll', 'Wharf press', 'Bellfounder’s rail'], look)}</select></label>
 <label>Moment<select name="scene">
  ${options(scenes, ['West road', 'The yard', 'Second echo', 'Nell', 'Bellwick'], scene)}</select></label>
 <label><input type="checkbox" name="night" ${night ? 'checked' : ''}> Night</label>
 <label><input type="checkbox" name="talk" ${params.has('talk') ? 'checked' : ''}> Voices in Bellwick</label>
 <button>Show study</button><button formmethod="dialog">Cancel</button>
</form>`
document.body.append(picker)
document.addEventListener('click', (event) => {
    if (event.target instanceof Node && !picker.contains(event.target)) {
        picker.showModal()
    }
})
