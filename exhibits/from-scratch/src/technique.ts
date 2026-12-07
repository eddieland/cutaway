/**
 * E1.2 From Scratch: a renderer on one page.
 *
 * A picture is a grid of numbers: three for every pixel. Everything a graphics card does is a way of deciding
 * those numbers quickly. This file decides them slowly, in plain script, so that each step can be read. Every
 * screen in the exhibit's hall is drawn by the functions below; the hall itself is drawn by the graphics card,
 * doing the same steps for a few million pixels at once.
 *
 *   createPicture   the grid: a color for each pixel, and a depth
 *   copySprite      2D: copy a small picture into the big one. Nothing else; order decides what covers what
 *   drawLine        the oldest 3D: join two points
 *   project         3D, step one: where on the picture does a point of the world land?
 *   fillTriangle    3D, step two: which pixels does a triangle cover, what is each one's color,
 *                   and is something nearer already there?
 *
 * Two words used throughout. A vertex is a corner of a triangle, with whatever it carries: a color, the way its
 * surface faces. A program is a small function that turns what a pixel was handed into a color; on a graphics
 * card it is called a fragment shader.
 *
 * `!` after an array read means "this index exists": TypeScript cannot prove it, and it costs nothing at run time.
 */
import type { Mat4 } from '@cutaway/core'

// ----- The picture -----

export interface Picture {
    readonly widthPx: number
    readonly heightPx: number
    /** Red, green and blue for each pixel, row by row from the top. Linear light, 0 to 1. */
    readonly color: Float32Array
    /** How far away the thing each pixel shows is: 0 at the nearest the eye can see, 1 at the farthest. */
    readonly depth: Float32Array
}

export function createPicture(widthPx: number, heightPx: number): Picture {
    const pixels = widthPx * heightPx
    // Black, and everything as far away as it can be: nothing has been drawn yet.
    return { widthPx, heightPx, color: new Float32Array(pixels * 3), depth: new Float32Array(pixels).fill(1) }
}

/** Start a frame: one color everywhere, and nothing in front of anything. */
export function clearPicture(picture: Picture, r: number, g: number, b: number): void {
    const { color, depth } = picture
    for (let i = 0; i < depth.length; i++) {
        color[i * 3] = r
        color[i * 3 + 1] = g
        color[i * 3 + 2] = b
        depth[i] = 1
    }
}

/** What a frame's work came to. The exhibit's counters are these, and its tests count them. */
export interface Tally {
    /** Points of the world moved onto the picture. */
    vertices: number
    /** Triangles that faced the eye and were filled. */
    triangles: number
    /** Pixels asked "are you inside?". */
    tested: number
    /** Pixels given a color. More than the picture holds, when things overlap. */
    colored: number
}

export function createTally(): Tally {
    return { vertices: 0, triangles: 0, tested: 0, colored: 0 }
}

/** Start counting a new frame. */
export function resetTally(tally: Tally): void {
    tally.vertices = 0
    tally.triangles = 0
    tally.tested = 0
    tally.colored = 0
}

// ----- 2D: copy -----

/** A small picture made in advance. `cover` is 1 where it shows something and 0 where it is empty. */
export interface Sprite {
    readonly widthPx: number
    readonly heightPx: number
    readonly color: Float32Array
    readonly cover: Uint8Array
}

/**
 * Copy a sprite into the picture with its top-left corner at (left, top). This is all of 2D drawing. There is
 * no depth: whatever is copied last is on top, so the order of the copies is the scene.
 */
export function copySprite(picture: Picture, sprite: Sprite, left: number, top: number, tally: Tally): void {
    for (let sy = 0; sy < sprite.heightPx; sy++) {
        const y = top + sy
        if (y < 0 || y >= picture.heightPx) {
            continue // off the top or the bottom
        }
        for (let sx = 0; sx < sprite.widthPx; sx++) {
            const x = left + sx
            const from = sy * sprite.widthPx + sx
            if (x < 0 || x >= picture.widthPx || sprite.cover[from] === 0) {
                continue // off the side, or an empty part of the sprite
            }
            const to = (y * picture.widthPx + x) * 3
            picture.color[to] = sprite.color[from * 3]!
            picture.color[to + 1] = sprite.color[from * 3 + 1]!
            picture.color[to + 2] = sprite.color[from * 3 + 2]!
            tally.colored += 1
        }
    }
}

// ----- Lines -----

/** Join two points of the picture: step along the longer direction, one pixel at a time. */
export function drawLine(
    picture: Picture,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number,
    tally: Tally,
): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= steps; i++) {
        const x = Math.floor(x0 + ((x1 - x0) * i) / steps)
        const y = Math.floor(y0 + ((y1 - y0) * i) / steps)
        if (x < 0 || y < 0 || x >= picture.widthPx || y >= picture.heightPx) {
            continue
        }
        const to = (y * picture.widthPx + x) * 3
        picture.color[to] = r
        picture.color[to + 1] = g
        picture.color[to + 2] = b
        tally.colored += 1
    }
}

// ----- 3D, step one: where does a point land? -----

/** A vertex once the camera has had its say: a place on the picture, and what the vertex carries. */
export interface Corner {
    /** Where it landed, in pixels from the picture's top-left corner. */
    x: number
    y: number
    /** 0 at the nearest the eye can see, 1 at the farthest. */
    depth: number
    /** One over its distance in front of the eye. Blending across a triangle needs it: see `fillTriangle`. */
    invW: number
    /** Its color. */
    r: number
    g: number
    b: number
    /** The way its surface faces. */
    nx: number
    ny: number
    nz: number
    /** Where it sits on a texture. */
    u: number
    v: number
}

export function createCorner(): Corner {
    return { x: 0, y: 0, depth: 0, invW: 1, r: 1, g: 1, b: 1, nx: 0, ny: 1, nz: 0, u: 0, v: 0 }
}

/**
 * Move one point of the world onto the picture. `camera` is a 4 by 4 matrix: sixteen numbers that hold where
 * the eye is, which way it looks and how wide it sees (core/mat4.ts builds it). Multiplying by it is three sums
 * and gives a point in the eye's own space, plus a fourth number, w: how far in front of the eye the point is.
 * Dividing by w is perspective. Far things have a large w, so they land nearer the middle and look small.
 *
 * Returns false for a point behind the eye, which has nowhere to land.
 */
export function project(camera: Mat4, x: number, y: number, z: number, picture: Picture, out: Corner): boolean {
    const cx = camera[0]! * x + camera[4]! * y + camera[8]! * z + camera[12]!
    const cy = camera[1]! * x + camera[5]! * y + camera[9]! * z + camera[13]!
    const cz = camera[2]! * x + camera[6]! * y + camera[10]! * z + camera[14]!
    const w = camera[3]! * x + camera[7]! * y + camera[11]! * z + camera[15]!
    if (w <= 1e-6) {
        return false
    }
    // After the divide, x and y run from -1 to 1 across what the eye sees. Stretch that over the pixels; y flips,
    // because up in the world is the top row of the picture and rows count downwards.
    out.x = (cx / w / 2 + 0.5) * picture.widthPx
    out.y = (0.5 - cy / w / 2) * picture.heightPx
    out.depth = cz / w
    out.invW = 1 / w
    return true
}

// ----- 3D, step two: fill a triangle -----

/** What one pixel is handed: where it is, and its share of what the triangle's three corners carry. */
export interface Fragment {
    /** The pixel, counted from the picture's top-left. */
    x: number
    y: number
    /** How much of each corner this pixel is: three weights that add up to 1. */
    wa: number
    wb: number
    wc: number
    r: number
    g: number
    b: number
    nx: number
    ny: number
    nz: number
    u: number
    v: number
}

export function createFragment(): Fragment {
    return { x: 0, y: 0, wa: 1, wb: 0, wc: 0, r: 1, g: 1, b: 1, nx: 0, ny: 1, nz: 0, u: 0, v: 0 }
}

/** A program: turn what a pixel was handed into its color, written into `out` as red, green, blue. */
export type Program = (fragment: Fragment, out: Float32Array) => void

export interface FillOptions {
    /** Keep the nearest thing at each pixel. Off, the last triangle drawn wins. */
    readonly depthTest: boolean
    /** Blend what the corners carry across the triangle. Off, every pixel gets corner a's values. */
    readonly blend: boolean
    /** Blend correctly for a triangle that leans away from the eye. Off, textures swim. */
    readonly perspective: boolean
}

/**
 * Twice the area of the triangle (a, b, p), with a sign: positive when p is on one side of the line from a to
 * b and negative on the other. Ask it of a triangle's three edges and a point is inside when all three agree.
 */
function edge(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
    return (by - ay) * (px - ax) - (bx - ax) * (py - ay)
}

/**
 * A pixel whose middle is exactly on an edge belongs to the triangle on its right, or below it when the edge is
 * level. Two triangles that share an edge then color every pixel along it once: never twice, never not at all.
 * (dx, dy) is the edge's direction, turned so that the inside of the triangle is where `edge` is positive.
 */
function ownsEdge(dx: number, dy: number): boolean {
    return dy > 0 || (dy === 0 && dx < 0)
}

const scratch = createFragment()
const rgb = new Float32Array(3)

export function fillTriangle(
    picture: Picture,
    a: Corner,
    b: Corner,
    c: Corner,
    program: Program,
    options: FillOptions,
    tally: Tally,
): void {
    // A triangle that faces the eye has its corners in counterclockwise order on the picture, which makes this
    // positive. One that faces away, or is seen edge-on, is skipped: it is the back of something.
    const area = edge(a.x, a.y, b.x, b.y, c.x, c.y)
    if (area <= 0) {
        return
    }
    tally.triangles += 1

    // Only pixels inside the triangle's bounding box can be inside the triangle.
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)))
    const right = Math.min(picture.widthPx - 1, Math.ceil(Math.max(a.x, b.x, c.x)))
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)))
    const bottom = Math.min(picture.heightPx - 1, Math.ceil(Math.max(a.y, b.y, c.y)))
    const ownsBc = ownsEdge(c.x - b.x, c.y - b.y)
    const ownsCa = ownsEdge(a.x - c.x, a.y - c.y)
    const ownsAb = ownsEdge(b.x - a.x, b.y - a.y)

    for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
            tally.tested += 1
            // Ask the three edges about the pixel's middle.
            const px = x + 0.5
            const py = y + 0.5
            const ea = edge(b.x, b.y, c.x, c.y, px, py)
            const eb = edge(c.x, c.y, a.x, a.y, px, py)
            const ec = edge(a.x, a.y, b.x, b.y, px, py)
            const inside =
                (ea > 0 || (ea === 0 && ownsBc)) && (eb > 0 || (eb === 0 && ownsCa)) && (ec > 0 || (ec === 0 && ownsAb))
            if (!inside) {
                continue
            }
            // The same three numbers, divided by the whole, are the pixel's weights: how near it is to each
            // corner. At corner a they are 1, 0, 0; in the middle a third each.
            let wa = ea / area
            let wb = eb / area
            let wc = ec / area

            // Depth blends straight across the picture. Is something nearer already here?
            const at = y * picture.widthPx + x
            const depth = wa * a.depth + wb * b.depth + wc * c.depth
            if (options.depthTest && depth >= picture.depth[at]!) {
                continue
            }
            picture.depth[at] = depth

            // The weights above are measured on the flat picture. On a triangle that leans away, the far half
            // is squeezed into fewer pixels, so each corner's weight is scaled by how near that corner is.
            if (options.perspective) {
                wa *= a.invW
                wb *= b.invW
                wc *= c.invW
                const sum = wa + wb + wc
                wa /= sum
                wb /= sum
                wc /= sum
            }
            if (!options.blend) {
                wa = 1
                wb = 0
                wc = 0
            }
            const f = scratch
            f.x = x
            f.y = y
            f.wa = wa
            f.wb = wb
            f.wc = wc
            f.r = wa * a.r + wb * b.r + wc * c.r
            f.g = wa * a.g + wb * b.g + wc * c.g
            f.b = wa * a.b + wb * b.b + wc * c.b
            f.nx = wa * a.nx + wb * b.nx + wc * c.nx
            f.ny = wa * a.ny + wb * b.ny + wc * c.ny
            f.nz = wa * a.nz + wb * b.nz + wc * c.nz
            f.u = wa * a.u + wb * b.u + wc * c.u
            f.v = wa * a.v + wb * b.v + wc * c.v

            // The pixel's own small program decides its color.
            program(f, rgb)
            picture.color[at * 3] = rgb[0]!
            picture.color[at * 3 + 1] = rgb[1]!
            picture.color[at * 3 + 2] = rgb[2]!
            tally.colored += 1
        }
    }
}
