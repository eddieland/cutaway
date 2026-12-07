/**
 * What every game in the hall has in common: a world, a step of play, and the engine's work between the two. Each
 * frame, before the graphics card colors a single pixel, the engine answers the same questions: what is on screen,
 * in what order is it handed over, and what has to cross to the card. Every game answers them differently, and the
 * answers are why each kind of game looks the way it does.
 */
import type { Picture, Tally } from './technique.ts'

// ----- What the engine decided about one thing this frame -----

/** On screen, and handed to the card. */
export const FATE_DRAWN = 0
/** Outside what the camera sees: never handed over. */
export const FATE_OFF_SCREEN = 1
/** In front of the camera, but behind something solid. */
export const FATE_HIDDEN = 2
/** Too far away to be worth drawing. */
export const FATE_TOO_FAR = 3

/** Floats a box takes in `Boxes.data`: its middle, its half sizes, and its color. */
export const BOX_STRIDE = 9

/**
 * The world as the engine holds it, made of boxes: tiles, blocks, buildings, a character's arms. Each box belongs
 * to a thing, the unit the engine decides about. The bay's plinth shows these boxes, so the world you see on it is
 * the data, not a picture of it.
 */
export class Boxes {
    /** Per box: x, y, z of its middle; half its width, height and depth; red, green, blue. */
    readonly data: Float32Array
    /** Per box: the thing it belongs to. */
    readonly owner: Int32Array
    count = 0

    constructor(capacity: number) {
        this.data = new Float32Array(capacity * BOX_STRIDE)
        this.owner = new Int32Array(capacity)
    }

    add(
        owner: number,
        x: number,
        y: number,
        z: number,
        halfX: number,
        halfY: number,
        halfZ: number,
        color: ArrayLike<number>,
    ): number {
        const box = this.count
        if (box >= this.owner.length) {
            throw new Error(`Boxes: more than ${this.owner.length}`)
        }
        this.count += 1
        this.owner[box] = owner
        const at = box * BOX_STRIDE
        const d = this.data
        d[at] = x
        d[at + 1] = y
        d[at + 2] = z
        d[at + 3] = halfX
        d[at + 4] = halfY
        d[at + 5] = halfZ
        d[at + 6] = color[0] ?? 0
        d[at + 7] = color[1] ?? 0
        d[at + 8] = color[2] ?? 0
        return box
    }

    /** Move a box: things that walk. */
    moveTo(box: number, x: number, y: number, z: number): void {
        const at = box * BOX_STRIDE
        this.data[at] = x
        this.data[at + 1] = y
        this.data[at + 2] = z
    }
}

/** What the engine's last frame came to. The HUD shows the visited game's, and the tests count them. */
export interface FrameReport {
    /** Things in the world. */
    things: number
    drawn: number
    offScreen: number
    hidden: number
    tooFar: number
    /** Separate requests to the card: each one is a crate on the bay's conveyor. */
    drawCalls: number
    /** Everything handed to the card this frame, in bytes. */
    bytes: number
    /** Of those, meshes and pictures sent because they changed or came into reach: the large crates. */
    uploadBytes: number
    uploads: number
}

export function createReport(): FrameReport {
    return {
        things: 0,
        drawn: 0,
        offScreen: 0,
        hidden: 0,
        tooFar: 0,
        drawCalls: 0,
        bytes: 0,
        uploadBytes: 0,
        uploads: 0,
    }
}

export function resetReport(report: FrameReport, things: number): void {
    report.things = things
    report.drawn = 0
    report.offScreen = 0
    report.hidden = 0
    report.tooFar = 0
    report.drawCalls = 0
    report.bytes = 0
    report.uploadBytes = 0
    report.uploads = 0
}

/** Count one thing's fate into the report. */
export function tallyFate(report: FrameReport, fate: number): void {
    if (fate === FATE_DRAWN) {
        report.drawn += 1
    } else if (fate === FATE_OFF_SCREEN) {
        report.offScreen += 1
    } else if (fate === FATE_HIDDEN) {
        report.hidden += 1
    } else {
        report.tooFar += 1
    }
}

/** Where a game's world sits on its plinth: this world point goes to the plinth's middle, shrunk by `scale`. */
export interface Fit {
    readonly scale: number
    readonly x: number
    /** The world height that lands on the plinth's top. */
    readonly y: number
    readonly z: number
}

/** The picture every game draws: 4 by 3, as the screens are. */
export const PICTURE_PX = { width: 128, height: 96 } as const

export interface Game {
    readonly id: string
    readonly boxes: Boxes
    /** How many things the engine decides about. Things are numbered from 0. */
    readonly thingCount: number
    /** Per thing, its fate this frame (`FATE_*`). */
    readonly fate: Uint8Array
    /** Per thing, 1 if its mesh or pictures crossed to the card this frame. */
    readonly uploaded: Uint8Array
    /**
     * The draw list: the order things are handed to the card, as thing numbers. An entry of -1 is work that belongs
     * to no one thing, such as the backdrop or a finishing pass over the whole picture.
     */
    readonly list: Int32Array
    listLength: number
    readonly report: FrameReport
    readonly fit: Fit
    /**
     * What the game's camera sees, as line segments in the world (six numbers each): a rectangle for a 2D game, a
     * frustum for a 3D one. The plinth draws them over the world.
     */
    readonly view: Float32Array
    viewLength: number
    /** One fixed step of play. */
    step: (dtS: number) => void
    /** The engine's decisions for the frame about to be drawn: fills `fate`, `list` and `report`. */
    plan: () => void
    /** Draw the first `upTo` entries of the draw list into the picture. All of them is the finished frame. */
    draw: (picture: Picture, upTo: number, tally: Tally) => void
}

/** The twelve edges of a box as line segments, the way `Game.view` holds them. Returns how many floats it wrote. */
export function writeBoxLines(
    out: Float32Array,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
): number {
    let at = 0
    for (let edge = 0; edge < 12; edge++) {
        // Four edges along x, four along y, four along z: each joins two corners that differ in one axis.
        const axis = Math.floor(edge / 4)
        const a = (edge & 1) === 1
        const b = (edge & 2) === 2
        for (let end = 0; end < 2; end++) {
            const high = end === 1
            out[at++] = axis === 0 ? (high ? x1 : x0) : a ? x1 : x0
            out[at++] = axis === 1 ? (high ? y1 : y0) : axis === 0 ? (a ? y1 : y0) : b ? y1 : y0
            out[at++] = axis === 2 ? (high ? z1 : z0) : b ? z1 : z0
        }
    }
    return at
}
