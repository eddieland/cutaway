/** The page: rooms one below the other, and a ledge at the bottom that he walks along as you go down. */
import { DOOR } from '../rooms/door.ts'
import { FOES_ROOM, SIZES_ROOM } from '../rooms/foes.ts'
import { HANDS, MOVES_ROOM } from '../rooms/hands.ts'
import { LEDGER, make, many } from './dom.ts'
import type { Room } from './dom.ts'

import './style.css'

const ROOMS: readonly Room[] = [DOOR, HANDS, MOVES_ROOM, FOES_ROOM, SIZES_ROOM]

function byId(id: string): HTMLElement {
    const found = document.querySelector<HTMLElement>(`#${id}`)
    if (found === null) {
        throw new Error(`No #${id} on the page.`)
    }
    return found
}

const rooms = byId('rooms')
const ledge = byId('ledge')

for (const [i, room] of ROOMS.entries()) {
    const section = make('section', `room ${room.id}`)
    section.id = room.id
    section.append(make(i === 0 ? 'h1' : 'h2', '', room.title))
    rooms.append(section)
    room.build(section)
    const link = make('a', '', room.short)
    link.href = `#${room.id}`
    ledge.append(link)
}

const tries = Object.values(LEDGER)
const spent = Math.round(tries.reduce((sum, it) => sum + it.generations, 0))
rooms.append(make('footer', '', `So far: ${many(tries.length, 'try', 'tries')}, ${many(spent, 'generation')}.`))

const watcher = new IntersectionObserver(
    (seen) => {
        for (const { target, isIntersecting } of seen) {
            if (isIntersecting) {
                for (const link of ledge.querySelectorAll('a')) {
                    const here = link.hash === `#${target.id}`
                    link.classList.toggle('here', here)
                    if (here) {
                        ledge.scrollTo({ left: link.offsetLeft - ledge.clientWidth / 2, behavior: 'smooth' })
                    }
                }
            }
        }
    },
    { rootMargin: '-45% 0px -50% 0px' },
)
for (const section of rooms.querySelectorAll('section')) {
    watcher.observe(section)
}
