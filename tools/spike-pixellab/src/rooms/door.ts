import { imageOf, stripOf } from '../page/art.ts'
import { make, press, say } from '../page/dom.ts'
import type { Room } from '../page/dom.ts'
import { drawGround } from '../page/ground.ts'
import { newHero } from '../page/hero.ts'
import { darken } from '../page/light.ts'
import { stage } from '../page/stage.ts'

const TILE = 16
const HIGH = 200
const FLOOR = 168
const LONG = 780
const ACTS = [
    ['swing', 'hand/swing-b'],
    ['throw', 'hand/throw'],
    ['cast', 'hand/cast'],
    ['kneel', 'hand/kneel'],
] as const

/** Corners that are ground: the floor, and a wall at each end. */
function isGround(col: number, row: number): boolean {
    return row >= FLOOR / TILE || col <= 1 || col >= LONG / TILE - 1
}

export const DOOR: Room = {
    id: 'door',
    short: 'In',
    title: 'What can PixelLab draw for Twicelit?',
    build: (host) => {
        const hero = newHero(170, [40, LONG - 40])
        let left = 0
        const shown = stage(host, {
            height: HIGH,
            zoom: [2, 4],
            label: 'The hero in a moonlit hall. Drag to walk him, tap to jump.',
            draw: ({ paint, w, t, dt }) => {
                hero.move(dt, left)
                left = Math.round(Math.max(0, Math.min(LONG - w, hero.walker.x - w / 2)))
                const back = imageOf('back/sill')
                const size = stripOf('back/sill')
                if (back !== null) {
                    const wide = LONG - w > 0 ? (size.w * 2 - w) / (LONG - w) : 0
                    const at = -Math.round(left * Math.max(0, Math.min(0.5, wide)))
                    for (let x = at; x < w; x += size.w) {
                        paint.drawImage(back, x, FLOOR - size.h + 30)
                    }
                }
                const cols = Math.ceil(w / TILE) + 2
                const first = Math.floor(left / TILE) - 1
                drawGround(
                    paint,
                    'tiles/sill',
                    TILE,
                    { left: first * TILE - left, top: FLOOR - TILE * 11, cols, rows: 14 },
                    (col, row) => isGround(col + first, row),
                )
                hero.draw(paint, hero.walker.x - left, FLOOR)
                const flicker = Math.sin(t * 9) * 2 + Math.sin(t * 23) * 1.5
                darken(paint, 0.72, [{ x: hero.walker.x - left, y: FLOOR - hero.walker.up - 30, radius: 74 + flicker }])
            },
        })
        hero.listen(shown)
        const row = make('div', 'choices')
        for (const [name, clip] of ACTS) {
            press(row, name, () => hero.act(clip))
        }
        host.append(row)
        say(host, 'Drag in the picture and he walks to your finger. Tap and he jumps. Arrow keys work too.', 'hint')
    },
}
