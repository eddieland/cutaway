/** From what came back to what the game loads. Costs nothing, so it is done anew every time. */
import type { Area } from '../play/rooms.ts'
import { SPRITES } from '../show/sprites.ts'
import type { SpriteName, SpriteSpec } from '../show/sprites.ts'
import { COLORS } from './plan.ts'
import type { Take } from './plan.ts'
import { blank } from './png.ts'
import type { Picture } from './png.ts'
import { boundsOf, holdAbove, toAnchor, toPalette, toSize, toStrip, toTileSheet } from './reduce.ts'
import type { RawTile } from './reduce.ts'

/** These hang in the air. Everything else stands. */
const HANGS: ReadonlySet<SpriteName> = new Set(['flitch', 'drop'])

export interface Cut {
    readonly name: string
    readonly picture: Picture
    /** What a person should look at first. The limits are guesses until there are pictures to set them by. */
    readonly notes: readonly string[]
}

function mirrored({ w, h, data }: Picture): Picture {
    const to = blank(w, h)
    for (let i = 0; i < w * h; i++) {
        const x = i % w
        to.data.set(data.subarray(i * 4, i * 4 + 4), (i - x + w - 1 - x) * 4)
    }
    return to
}

/** The part of the pixels in use that differ between two frames, from 0 to 1. */
export function changed(a: Picture, b: Picture): number {
    let used = 0
    let differ = 0
    for (let at = 0; at < a.data.length; at += 4) {
        const [one, two] = [a.data.subarray(at, at + 4).join(','), b.data.subarray(at, at + 4).join(',')]
        used += (a.data[at + 3] ?? 0) + (b.data[at + 3] ?? 0) > 0 ? 1 : 0
        differ += one === two ? 0 : 1
    }
    return used === 0 ? 0 : differ / used
}

function fitted(name: SpriteName, raw: Picture): Picture {
    const [w, h] = SPRITES[name].size
    return toPalette(toSize(raw, w, h), COLORS[name])
}

export function cutBase(name: SpriteName, raw: Picture): Cut[] {
    const { size, tall, anchor }: SpriteSpec = SPRITES[name]
    const [picture = raw] = toAnchor([fitted(name, raw)], anchor, HANGS.has(name))
    const notes: string[] = []
    if (raw.w !== size[0] || raw.h !== size[1]) {
        notes.push(`came back as ${raw.w} by ${raw.h}, not ${size.join(' by ')}`)
    }
    const bounds = boundsOf(picture)
    const height = bounds === null ? 0 : bounds.bottom - bounds.top
    if (height > tall * 1.3 || height < tall * 0.7) {
        notes.push(`${height} pixels tall, and the game is made for ${tall}`)
    }
    const cuts: Cut[] = [{ name, picture, notes }]
    if (name === 'lever') {
        cuts.push({ name: 'lever/stand', picture: toStrip([picture, mirrored(picture)]), notes: [] })
    }
    return cuts
}

export function cutTake(name: SpriteName, take: Take, raw: readonly Picture[], base: Picture): Cut[] {
    const { anchor } = SPRITES[name]
    const hangs = HANGS.has(name)
    const clip = raw.map((frame) => fitted(name, frame))
    const even = take.loop ? toAnchor(clip, anchor, hangs) : clip.flatMap((frame) => toAnchor([frame], anchor, hangs))
    return Object.entries(take.gives).map(([anim, parts]) => {
        const picked = parts.map((part) => even[Math.min(even.length - 1, Math.floor(part * even.length))] ?? base)
        const frames = take.hold === undefined ? picked : holdAbove(picked, base, take.hold)
        const steps = frames.slice(1).map((frame, i) => changed(frames[i] ?? frame, frame))
        const most = Math.max(0, ...steps)
        const notes: string[] = []
        if (take.loop && most < 0.06) {
            notes.push('hardly moves')
        } else if (most > 0.6) {
            notes.push(`${Math.round(most * 100)}% of it changes from one frame to the next`)
        }
        return { name: `${name}/${anim}`, picture: toStrip(frames), notes }
    })
}

export function cutTiles(area: Area, tiles: readonly RawTile[]): Cut[] {
    const { sheet, missing } = toTileSheet(
        tiles.map(({ corners, picture }) => ({ corners, picture: toPalette(picture, COLORS[area]) })),
        16,
    )
    const notes = missing.length === 0 ? [] : [`no tile for the corners ${missing.join(', ')}`]
    return [{ name: `tiles/${area}`, picture: sheet, notes }]
}
