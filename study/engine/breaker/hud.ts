import { el, setText } from './app/dom.ts'
import { START, END, blocks } from './room.ts'
import type { Ride } from './room.ts'

import './style.css'

function button(name: string, title: string, caption: string) {
    const node = el('button', name, caption)
    node.type = 'button'
    node.setAttribute('aria-label', title)
    return node
}

export function deck() {
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-label', 'The slab in Breaker')
    const panel = el('main', 'panel')
    const score = el('b', 'score')
    const best = el('span', 'best')
    const room = el('div', 'room', '03 / THE SLAB')
    const bar = el('div', 'bar')
    const progress = el('div', 'progress')
    bar.append(progress)
    for (const block of blocks) {
        const tick = el('i', 'tick')
        tick.style.left = `${((block.x - START) / (END - START)) * 100}%`
        bar.append(tick)
    }
    const speed = el('b', 'speed')
    const time = el('span', 'time')
    const hint = el('div', 'hint', 'STEER THROUGH THE BLOCKS')
    const restart = button('retry', 'Restart', '↻')
    const pause = button('pause', 'Pause', '')
    const resume = button('resume', 'Ride', 'Ride')
    const title = el('h1', 'title', 'Breaker')
    const sheet = el('section', 'sheet')
    const prompt = el('p', 'prompt')
    sheet.append(title, prompt, resume)
    const controls = el('div', 'controls')
    controls.append(el('span', '', '‹   Low'), el('span', '', 'High   ›'))
    const foot = el('footer', 'foot')
    foot.append(speed, el('small', '', 'KM/H'), time)
    const head = el('header', 'head')
    head.append(score, best, restart, pause)
    panel.append(room, head, bar, foot, controls, hint, sheet)
    document.body.append(canvas, panel)
    let first = true
    return {
        canvas,
        pause,
        restart,
        resume,
        show(ride: Ride, paused: boolean, record: number, lean: number) {
            const { rider } = ride
            setText(score, `${ride.score} / ${blocks.length}`)
            setText(best, `BEST  ${record}`)
            setText(speed, String(Math.round(Math.hypot(rider.vx, rider.vy, rider.vz) * 3.6)))
            setText(time, `${rider.timeS.toFixed(2)} s`)
            progress.style.width = `${Math.min(100, ((rider.x - START) / (END - START)) * 100)}%`
            panel.dataset['lean'] = String(lean)
            hint.hidden = rider.timeS > 2 || paused
            sheet.hidden = !paused
            pause.hidden = paused
            if (!paused) {
                first = false
            }
            if (paused) {
                setText(title, ride.done ? (rider.x >= END ? 'Clear' : 'Wipeout') : first ? 'Breaker' : 'Paused')
                setText(
                    prompt,
                    ride.done ? `${ride.score} of ${blocks.length} blocks` : 'Hold left or right to steer · A / D',
                )
                setText(resume, ride.done ? 'Ride again' : first ? 'Ride' : 'Resume')
            }
        },
    }
}
