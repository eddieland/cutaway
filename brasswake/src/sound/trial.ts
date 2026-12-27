import { beatSec, tickMs } from '../clock.ts'
import { bout } from '../combat/bout.ts'
import type { Order, Rival } from '../combat/bout.ts'
import { fightBeat } from './bout.ts'
import { note } from './mix.ts'
import { describe } from './output.ts'
import type { Output } from './output.ts'

// No alternative combat rules. This is the same Bow Pure as the listener test, with fixed finger positions.
export function trial(root: HTMLElement, audio: Output, stop: () => void) {
    const actions = document.createElement('div')
    const foes = document.createElement('select')
    const begin = document.createElement('button')
    const status = document.createElement('p')
    const choices: Rival[] = ['Malt rook', 'Kiln ram', 'Fen latch', 'Prize bout']
    for (const name of choices) {
        foes.add(new Option(name))
    }
    foes.setAttribute('aria-label', 'Practice opponent')
    begin.textContent = 'Fight by ear'
    begin.className = 'gold'
    actions.className = 'orders'
    status.setAttribute('role', 'status')
    const row = document.createElement('div')
    row.className = 'row'
    row.append(foes, begin)
    root.append(row, actions, status)
    let running = false
    let seed = 4
    let queued: Order = 'wait'
    let timer: ReturnType<typeof setTimeout> | undefined
    function cancel() {
        clearTimeout(timer)
        running = false
        queued = 'wait'
        foes.disabled = false
        begin.textContent = 'Fight by ear'
        actions.hidden = true
    }
    cancel()
    const orders: Order[] = ['answer', 'back', 'eat', 'flare']
    function bind(command: Order) {
        const button = document.createElement('button')
        button.textContent = command
        const queue = () => {
            if (running) {
                queued = command
                audio.send([note('seat')], 0, false)
            }
        }
        button.addEventListener('click', queue)
        document.addEventListener('keydown', (e) => {
            if (running && e.key.toLowerCase() === command.charAt(0) && !e.repeat && !e.ctrlKey && !e.metaKey) {
                queue()
            }
        })
        actions.append(button)
    }
    for (const command of orders) {
        bind(command)
    }
    begin.addEventListener('click', () => {
        if (running) {
            stop()
            status.textContent = 'Practice ended.'
            return
        }
        stop()
        audio.wake()
        const rival = choices[foes.selectedIndex] ?? 'Malt rook'
        const g = bout('Bow', 'Pure', rival, seed++)
        running = true
        actions.hidden = false
        foes.disabled = true
        begin.textContent = 'End practice'
        const origin = audio.now
        function advance() {
            const a = g.left
            const food = a.food
            const result = g.step(queued, 'wait')
            queued = 'wait'
            const sounds = fightBeat(g, result, 'wait', food > a.food)
            audio.send(sounds, 0, false)
            const events = describe(sounds)
            status.textContent = `Tick ${g.beat} · You ${a.hp} / ${rival} ${g.right.hp} · ${events || 'Rest'}`
            if (a.hp && g.right.hp) {
                const next = audio.now ? 1000 * (origin + (g.beat + 1) * beatSec - audio.now) : tickMs
                timer = setTimeout(advance, Math.max(50, next))
            } else {
                cancel()
            }
        }
        status.textContent = 'Bow Pure · Two bells and two rolls. Listen for the lift.'
        audio.send(fightBeat(g), 0, false)
        timer = setTimeout(advance, tickMs)
    })
    return cancel
}
