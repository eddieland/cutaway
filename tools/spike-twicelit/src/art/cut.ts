/** From what came back to what the game loads. Costs nothing, so it is done anew every time. */
import type { Area } from '../play/rooms.ts'
import { ART_COLORS } from '../show/palette.ts'
import { SPRITES } from '../show/sprites.ts'
import type { SpriteName, SpriteSpec } from '../show/sprites.ts'
import type { Take } from './plan.ts'
import { blank } from './png.ts'
import type { Picture } from './png.ts'
import { boundsOf, dimmed, snuff, toFeet, toPalette, toSize, toStrip, toTileSheet } from './reduce.ts'
import type { Point, RawTile } from './reduce.ts'

/** These hang in the air. Everything else stands. */
const HANGS: ReadonlySet<SpriteName> = new Set(['flitch', 'drop', 'bead'])

/** How much of its light a backdrop keeps: it must never be taken for something to stand on. */
const BACK_LIGHT = 0.5

export interface Cut {
    readonly name: string
    readonly picture: Picture
    /** What a person should look at first. */
    readonly notes: readonly string[]
    /** For the hero: where his flame stands in each frame. The game draws it, as it says whether he can dash. */
    readonly wicks?: readonly Point[]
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

function finished(name: string, frames: readonly Picture[], notes: readonly string[]): Cut {
    const isHero = name.split('/')[0] === 'hero'
    const wicks: Point[] = []
    const clean = frames.map((frame) => {
        if (!isHero) {
            return toPalette(frame, ART_COLORS)
        }
        const { picture, wick } = snuff(frame, wicks.at(-1))
        wicks.push(wick)
        return toPalette(picture, ART_COLORS)
    })
    return { name, picture: toStrip(clean), notes, ...(isHero ? { wicks } : {}) }
}

export function cutBase(name: SpriteName, raw: Picture): Cut[] {
    const { size, anchor }: SpriteSpec = SPRITES[name]
    const picture = toSize(raw, size[0], size[1])
    const notes: string[] = []
    if (raw.w !== size[0] || raw.h !== size[1]) {
        notes.push(`came back as ${raw.w} by ${raw.h}, not ${size.join(' by ')}`)
    }
    const bounds = boundsOf(picture)
    if (bounds === null) {
        notes.push('empty')
    } else if (!HANGS.has(name) && Math.abs(bounds.bottom - anchor[1]) > 1) {
        notes.push(`its lowest pixel is at ${bounds.bottom}, and the list has it stand at ${anchor[1]}`)
    }
    const cuts = [finished(name, [picture], notes)]
    if (name === 'lever') {
        cuts.push(finished('lever/stand', [mirrored(picture), picture], []))
    }
    return cuts
}

export function cutTake(name: SpriteName, take: Take, raw: readonly Picture[]): Cut[] {
    const { size, anchor }: SpriteSpec = SPRITES[name]
    const clip = raw.map((frame) => toSize(frame, size[0], size[1]))
    return Object.entries(take.gives).map(([anim, numbers]) => {
        const picked = numbers.map((i) => clip[i] ?? blank(size[0], size[1]))
        const frames = take.feet === true ? picked.map((frame) => toFeet(frame, anchor[1])) : picked
        const steps = frames.slice(1).map((frame, i) => changed(frames[i] ?? frame, frame))
        const notes: string[] = []
        if (Math.max(0, ...steps) < 0.06) {
            notes.push('hardly moves')
        }
        if (numbers.some((i) => clip[i] === undefined)) {
            notes.push('some of its frames did not come')
        }
        return finished(`${name}/${anim}`, frames, notes)
    })
}

export function cutTiles(area: Area, tiles: readonly RawTile[]): Cut[] {
    const { sheet, missing } = toTileSheet(
        tiles.map(({ corners, picture }) => ({ corners, picture: toPalette(picture, ART_COLORS) })),
        16,
    )
    const notes = missing.length === 0 ? [] : [`no tile for the corners ${missing.join(', ')}`]
    return [{ name: `tiles/${area}`, picture: sheet, notes }]
}

/** Keeps its own colors, as so much soft light does not survive the palette, and loses half of its light. */
export function cutBack(area: Area, raw: Picture): Cut[] {
    return [{ name: `back/${area}`, picture: dimmed(raw, BACK_LIGHT), notes: [] }]
}
