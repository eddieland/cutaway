import { frameAt, has, named, put, stripOf, urlOf } from '../page/art.ts'
import { choose, costOf, make, many, say, wordsOf } from '../page/dom.ts'
import type { Room } from '../page/dom.ts'
import { stage } from '../page/stage.ts'

/** Name, and the first part of what its clips are called. */
const FOES = [
    ['Bell diver', 'diver'],
    ['Monk', 'monk'],
    ['Widow', 'widow'],
    ['Candle spider', 'candle-spider'],
    ['Crow priest', 'crow-priest'],
    ['Slag hound', 'slag-hound'],
    ['Stoker', 'stoker'],
    ['Ringer', 'ringer'],
    ['Choir statue', 'choirboy'],
] as const

export const FOES_ROOM: Room = {
    id: 'foes',
    short: 'Foes',
    title: 'Who else lives in the castle',
    build: (host) => {
        say(
            host,
            'New foes for every area, drawn at the size the game would use, 48 pixels. Each cost one generation to ' +
                'draw and one for each move.',
        )
        const known = FOES.map(([name, id]) => [name, named(`anim/${id}-`)] as const).filter(
            ([, clips]) => clips.length,
        )
        if (known.length > 0) {
            let clips = known[0]?.[1] ?? []
            let at = 0
            let since = 0
            stage(host, {
                height: 64,
                width: 96,
                zoom: [4, 6],
                label: 'The chosen foe, moving',
                draw: ({ paint, w, dt }) => {
                    since += dt
                    const clip = clips[at] ?? ''
                    const { n, fps, loop } = stripOf(clip)
                    if (since > (loop ? 2.4 : n / fps + 0.4)) {
                        since = 0
                        at = (at + 1) % clips.length
                    }
                    put(paint, clips[at] ?? clip, frameAt(clips[at] ?? clip, since), w / 2, 60)
                },
            })
            const pick = choose(
                host,
                'Foe',
                known.map(([name, value]) => ({ name, value })),
                (value) => {
                    clips = value
                    at = 0
                    since = 0
                    cost.textContent = costOf(value.flatMap((it) => stripOf(it).ids))
                },
            )
            const cost = say(host, '', 'cost')
            pick(clips)
        }
        const all = named('cast/')
        say(host, `Everyone who came to the audition: ${many(all.length, 'picture')}, two takes of each.`)
        const crowd = make('div', 'crowd')
        for (const name of all) {
            const image = make('img', 'art')
            image.src = urlOf(name)
            image.width = stripOf(name).w
            image.height = stripOf(name).h
            image.loading = 'lazy'
            image.alt = wordsOf(name).split(', gothic')[0] ?? name
            image.title = image.alt
            crowd.append(image)
        }
        host.append(crowd)
    },
}

const DIVERS = [
    ['pixen', 'diver/pixen-3'],
    ['pixflux', 'diver/pixflux-1'],
    ['bitforge', 'diver/bitforge-1'],
    ['flash', 'diver/flash-1'],
    ['pro', 'diver/pro-1'],
] as const

export const SIZES_ROOM: Room = {
    id: 'sizes',
    short: 'Sizes',
    title: 'How small, how large',
    build: (host) => {
        say(host, 'The same sentence, from 16 pixels to 400. Move the dial.')
        const sizes = named('size/').toSorted((a, b) => stripOf(a).w - stripOf(b).w)
        let shown = sizes[0] ?? ''
        const frame = make('div', 'dial-frame')
        const image = make('img', 'art fit')
        image.alt = 'The hero at the chosen size'
        frame.append(image)
        host.append(frame)
        const dial = make('input')
        dial.type = 'range'
        dial.min = '0'
        dial.max = String(sizes.length - 1)
        dial.value = '3'
        dial.setAttribute('aria-label', 'Size')
        const note = make('p', 'cost')
        const show = (): void => {
            shown = sizes[Number(dial.value)] ?? shown
            image.src = urlOf(shown)
            note.textContent = `${stripOf(shown).w} × ${stripOf(shown).h} · ${costOf(stripOf(shown).ids)}`
        }
        dial.addEventListener('input', show)
        host.append(dial, note)
        show()

        const row = make('div', 'crowd')
        for (const [name, art] of DIVERS.filter(([, it]) => has(it))) {
            const figure = make('figure')
            const picture = make('img', 'art')
            picture.src = urlOf(art)
            picture.width = stripOf(art).w
            picture.height = stripOf(art).h
            picture.alt = `A drowned bell diver, drawn by ${name}`
            figure.append(picture, make('figcaption', '', name))
            row.append(figure)
        }
        say(host, 'And one sentence given to each of its models, for a drowned diver of 48 pixels.')
        host.append(row)
    },
}
