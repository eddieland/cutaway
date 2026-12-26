import { cuts, hand } from './press.ts'
import { lamps, panorama, picture } from './quay.ts'
import { rows, span, stall, wares } from './stall.ts'

import './shop.css'

function el(id: string) {
    const node = document.querySelector<HTMLElement>(`#${id}`)
    if (!node) {
        throw new Error(id)
    }
    return node
}
const sheet = document.querySelector('dialog')
if (!sheet) {
    throw new Error('Missing shutter')
}
let seed = 121
let game = stall(seed)
const perSide = 12
const strip = el('rail')
const face = el('walker')
const sand = el('sand')
const pause = el('pause')
const sell = el('sell')
const clock = pause.querySelector('time')
el('seal').innerHTML = picture(cuts.bell)
el('view').innerHTML = panorama
el('stamp').innerHTML = picture(cuts.punt)
const tiles = rows.map((g) => {
    const tile = document.createElement('button')
    tile.innerHTML = `${picture(cuts[g])}<b>${wares[g][0]}</b><i></i><span></span>`
    const amount = tile.querySelector('i')
    const bill = tile.querySelector('span')
    if (!amount || !bill) {
        throw new Error(g)
    }
    el('wares').append(tile)
    tile.addEventListener('click', () => {
        game.buy(g)
        paint()
    })
    return { tile, g, amount, bill }
})
let lastVisitor = 0
function paint() {
    const { now, stock, tags, coins, next, served, note, count, started, west, east, taken, spent } = game.state
    const { g, life, why, color, name, side } = now
    const needed = wares[g][0]
    if (count !== lastVisitor) {
        face.innerHTML = picture(hand(life, color))
        el('name').textContent = name
        el('side').textContent = `${side} road`
        el('why').textContent = `“${why}”`
        el('want').innerHTML = picture(cuts[g])
        el('good').textContent = needed
        el('next').textContent = `Next · ${next.name} wants ${wares[next.g][0].toLowerCase()}`
        lastVisitor = count
    }
    el('view').classList.toggle('dusk', served >= 9)
    el('view').classList.toggle('night', west >= perSide && east >= perSide)
    const on = Math.min(west, perSide) + Math.min(east, perSide)
    strip.innerHTML = lamps(Math.min(west, perSide), Math.min(east, perSide), perSide)
    el('goal').textContent = on === perSide * 2 ? 'The lights meet!' : `Road lamps   ${on} / ${perSide * 2}`
    el('purse').textContent = `${coins}c`
    el('price').textContent = `${tags[g]}c`
    el('reply').textContent = note || (stock[g] ? game.reply() : 'Empty · pass')
    el('speech').classList.toggle('done', Boolean(note))
    face.classList.toggle('leaving', Boolean(note))
    for (const id of ['less', 'more', 'pass']) {
        el(id).toggleAttribute('disabled', Boolean(note))
    }
    sell.toggleAttribute('disabled', Boolean(note) || !stock[g])
    sell.textContent = note ? '…' : 'Offer'
    el('space').textContent = `${12 - game.room()}/12`
    el('instruction').textContent = game.room() ? 'Arrives with next buyer' : 'Full · sell to make room'
    el('score').textContent = `${served} served   ·   +${taken}c   −${spent}c`
    el('help').textContent = started
        ? 'Green tags save 2c once. Beat 110c by closing.'
        : 'Sell to light both banks. Beat 110c at closing.'
    for (const { tile, g: k, amount, bill } of tiles) {
        const cost = game.cost(k)
        const pending = game.state.coming[k]
        amount.textContent = pending ? `×${stock[k]} +${pending}` : `×${stock[k]}`
        const favor = game.state.favor.has(k)
        tile.classList.toggle('favor', favor)
        bill.textContent = `${favor ? 'Deal' : 'Buy'}  ${cost}c`
        tile.setAttribute('aria-label', `${wares[k][0]}, ${stock[k]} in stock, buy one for ${cost} coins`)
        tile.classList.toggle('selected', note ? k === next.g && !pending && !stock[k] : k === g && stock[k] > 0)
        tile.classList.toggle('empty', !stock[k])
        tile.disabled = coins < cost || !game.room()
    }
    if (!game.state.left) {
        showSheet()
    }
}

let previous = 0
function showSheet() {
    if (!sheet || sheet.open) {
        return
    }
    const { left, west, east, served, coins, capital } = game.state
    const joined = west >= perSide && east >= perSide
    const shut = game.room() === 12 && coins < 3
    el('title').textContent = left
        ? 'Cart on hold'
        : shut
          ? 'Out of brass'
          : joined
            ? 'The road is lit'
            : 'Last boat home'
    el('summary').textContent = left
        ? 'Use − and + to price. One offer each. Green tags save 2c once. Light twelve lamps on each bank. ' +
          'Orders arrive with the next buyer. Clear 110c to cover your cash and stock.'
        : `${served} served · ${west} west / ${east} east. ${coins}c in cash against ${capital}c to open. ` +
          `${Math.abs(coins - capital)}c ${coins >= capital ? 'ahead' : 'short'} after the crew takes leftovers.`
    el('again').textContent = left ? 'Resume' : 'Another shift'
    sheet.showModal()
}
function resume() {
    if (!game.state.left) {
        game = stall(++seed)
        lastVisitor = 0
        paint()
    }
    previous = 0
    sheet?.close()
}
el('less').addEventListener('click', () => {
    game.move(-1)
    paint()
})
el('more').addEventListener('click', () => {
    game.move(1)
    paint()
})
sell.addEventListener('click', () => {
    game.answer(true)
    paint()
})
el('pass').addEventListener('click', () => {
    game.answer(false)
    paint()
})
pause.addEventListener('click', showSheet)
sheet.addEventListener('cancel', (e) => {
    e.preventDefault()
    resume()
})
el('again').addEventListener('click', resume)
document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state.started) {
        showSheet()
    }
})
function frame(ms: number) {
    const s = game.state
    if (previous && s.started && !sheet?.open) {
        const before = s.count
        game.tick((ms - previous) / 1000)
        if (s.count !== before || !s.left) {
            paint()
        }
    }
    if (clock) {
        const seconds = Math.ceil(s.left)
        clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    }
    sand.style.transform = `scaleX(${s.patience / (s.note ? 2.4 : span)})`
    previous = ms
    requestAnimationFrame(frame)
}
paint()
requestAnimationFrame(frame)
