import { frameAt, has, put, stripOf } from '../page/art.ts'
import { choose, costOf, make, say, wordsOf } from '../page/dom.ts'
import type { Room } from '../page/dom.ts'
import { stage } from '../page/stage.ts'

const TOOLS = [
    ['the hero as he is', 'hands/before', 'The picture the game has. The sword is part of it.'],
    ['edit, cheap', 'hands/pixen', 'One generation. The sword is gone, but his wax hands turned to skin.'],
    ['edit, older', 'hands/old', 'One generation, and clean. The best value of the lot.'],
    ['edit, flash', 'hands/flash', 'Five generations.'],
    [
        'edit, pro',
        'hands/pro',
        'Ten generations. A small pale fist where the grip was, the coat untouched. We kept this.',
    ],
    ['painted out, old', 'hands/inpaint-old', 'Only the masked pixels may change. The old model leaves scraps.'],
    ['painted out, flash', 'hands/inpaint-flash', 'The mask holds, and the hilt is still there.'],
] as const

export const HANDS: Room = {
    id: 'hands',
    short: 'Hands',
    title: 'First, take the sword away',
    build: (host) => {
        say(
            host,
            'Found weapons need empty hands, and he was drawn with a sword. Seven ways to ask for the same thing: ' +
                '“remove the sword, his right hand hangs empty”.',
        )
        const tools = TOOLS.filter(([, name]) => has(name))
        let shown = tools[0]?.[1] ?? ''
        stage(host, {
            height: 48,
            width: 64,
            zoom: [5, 8],
            label: 'The hero, before and after each edit',
            draw: ({ paint, w }) => put(paint, shown, 0, w / 2, 47),
        })
        const pick = choose(
            host,
            'Tool',
            tools.map(([name, value]) => ({ name, value })),
            (value) => {
                shown = value
                const [, , words = ''] = tools.find(([, it]) => it === value) ?? []
                note.textContent = words
                cost.textContent = costOf(stripOf(value).ids)
            },
        )
        const note = say(host, '')
        const cost = say(host, '', 'cost')
        pick(has('hands/pro') ? 'hands/pro' : 'hands/before')
    },
}

const MOVES = [
    ['stand', 'hand/stand'],
    ['run', 'hand/run'],
    ['jump', 'hand/jump'],
    ['throw', 'hand/throw'],
    ['cast', 'hand/cast'],
    ['thrust', 'hand/thrust'],
    ['kneel', 'hand/kneel'],
    ['hurt', 'hand/hurt'],
    ['climb', 'hand/climb'],
    ['die', 'hand/die'],
    ['swing, take 1', 'hand/swing'],
    ['take 2', 'hand/swing-b'],
    ['take 3', 'hand/swing-c'],
] as const

/** A clip that plays, its frames below to stop on, and the words it came from. */
export function player(host: HTMLElement, clips: readonly (readonly [string, string])[], high: number): void {
    const known = clips.filter(([, name]) => has(name))
    let clip = known[0]?.[1] ?? ''
    let since = 0
    let held: number | null = null
    stage(host, {
        height: high,
        width: 96,
        zoom: [4, 6],
        label: 'The chosen move',
        draw: ({ paint, w, dt }) => {
            since += dt
            const { n, fps, loop } = stripOf(clip)
            if (!loop && since > n / fps + 0.7) {
                since = 0
            }
            put(paint, clip, held ?? frameAt(clip, since), w / 2, high - 4)
        },
    })
    const film = make('div', 'film')
    host.append(film)
    const showFilm = (): void => {
        const { n, w, h } = stripOf(clip)
        film.replaceChildren(
            ...Array.from({ length: n }, (_, i) => {
                const frame = make('button')
                frame.type = 'button'
                frame.setAttribute('aria-label', `Frame ${i + 1}`)
                frame.style.setProperty('--art', `url("${import.meta.env.BASE_URL}art/${clip}.png")`)
                frame.style.setProperty('--w', String(w))
                frame.style.setProperty('--h', String(h))
                frame.style.setProperty('--n', String(n))
                frame.style.setProperty('--i', String(i))
                frame.addEventListener('pointerenter', () => {
                    held = i
                })
                frame.addEventListener('pointerleave', () => {
                    held = null
                })
                return frame
            }),
        )
    }
    const pick = choose(
        host,
        'Move',
        known.map(([name, value]) => ({ name, value })),
        (value) => {
            clip = value
            since = 0
            held = null
            showFilm()
            words.textContent = wordsOf(stripOf(value).ids[0] ?? '')
            cost.textContent = costOf(stripOf(value).ids)
        },
    )
    const words = say(host, '', 'prompt')
    const cost = say(host, '', 'cost')
    pick(clip)
}

export const MOVES_ROOM: Room = {
    id: 'moves',
    short: 'Moves',
    title: 'One picture, and words, become moves',
    build: (host) => {
        say(
            host,
            'Every move below came from that one picture and a sentence. All but the swing are first takes, one ' +
                'generation each. Say “swing” and it draws him a blade he does not have: takes 2 and 3 are the fight ' +
                'against that.',
        )
        player(host, MOVES, 72)
    },
}
