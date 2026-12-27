import type { Icon } from './icons.ts'
import { button, icon, tooltip } from './index.ts'

import './roll.css'

export function sizeKey() {
    const key = button('Aa')
    key.setAttribute('aria-label', 'Large letters')
    key.setAttribute('aria-pressed', 'false')
    key.addEventListener('click', () => {
        const large = document.body.classList.toggle('bw-large')
        key.setAttribute('aria-pressed', String(large))
        largeInk = large
    })
    return key
}

export function volume(key: HTMLButtonElement, muted: boolean) {
    key.innerHTML = icon(muted ? 'mute' : 'sound')
    key.setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
}

export function identify(key: HTMLButtonElement, name: string, note: string, known: boolean) {
    if (!known) {
        const tag = document.createElement('span')
        tag.textContent = name
        tag.className = 'tag'
        key.append(tag)
    }
    tooltip(key, `${name} · ${note}`)
}

// Keep the amount with the choice that spends or earns it.
export function price(key: HTMLButtonElement, coins: number) {
    const amount = document.createElement('span')
    amount.className = 'bw-price'
    amount.innerHTML = `${coins}${icon('coins')}`
    key.setAttribute('aria-label', `${key.textContent} for ${coins} ${coins === 1 ? 'coin' : 'coins'}`)
    key.append(amount)
}

export function picture(key: HTMLButtonElement, pic: Icon) {
    key.insertAdjacentHTML('afterbegin', icon(pic))
}

// Draw moving labels in the existing ink pass. Keep the fill solid even above a flame.
let largeInk = false
const phone = matchMedia('(max-width:760px), (pointer:coarse)')
export const still = matchMedia('(prefers-reduced-motion:reduce)')
export function label(c: CanvasRenderingContext2D, words: string, x: number, y: number, ink = '#fff7df', speech = false) {
    if (!words) {
        return
    }
    c.save()
    const size = largeInk ? 28 : phone.matches ? 23 : 20
    c.font = `${size}px "Bellwick Book", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const width = Math.ceil(c.measureText(words).width / 2) * 2 + 20
    const height = size + 10
    const left = Math.max(3, Math.min(Math.round(x - width / 2), c.canvas.width - width - 3))
    const top = Math.max(3, Math.min(Math.round(y - height / 2), c.canvas.height - height - 3))
    c.beginPath()
    c.roundRect(left, top, width, height, 7)
    c.fillStyle = '#142743'
    c.fill()
    c.strokeStyle = '#7b90a4'
    c.stroke()
    if (speech && x > left + 12 && x < left + width - 12) {
        const edge = top + height
        c.beginPath()
        c.moveTo(x - 10, edge - 1)
        c.lineTo(x, edge + 10)
        c.lineTo(x + 8, edge - 1)
        c.fill()
        c.stroke()
    }
    c.fillStyle = ink
    c.fillText(words, left + width / 2, top + height / 2 + 1)
    c.restore()
}
