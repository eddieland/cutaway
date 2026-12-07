/**
 * Small pictures made in advance, the way 2D games ship them: drawn once into a sheet, copied into the frame many
 * times. Here each is written out as text, one letter a pixel, with a key that says what each letter's color is.
 */
import type { Sprite } from './technique.ts'

export type Rgb = readonly [number, number, number]

function toLinear(byte: number): number {
    return (byte / 255) ** 2.2
}

/** A color from its sRGB bytes, as the linear light the pictures hold. */
export function rgb(hex: number): Rgb {
    return [toLinear((hex >> 16) & 255), toLinear((hex >> 8) & 255), toLinear(hex & 255)]
}

/** A sprite from rows of letters. A space, or a letter missing from `key`, is empty. */
export function spriteFromText(rows: readonly string[], key: Readonly<Record<string, Rgb>>): Sprite {
    const heightPx = rows.length
    const widthPx = Math.max(...rows.map((row) => row.length))
    const color = new Float32Array(widthPx * heightPx * 3)
    const cover = new Uint8Array(widthPx * heightPx)
    for (const [y, row] of rows.entries()) {
        for (let x = 0; x < row.length; x++) {
            const paint = key[row[x] ?? ' ']
            if (paint === undefined) {
                continue
            }
            const at = y * widthPx + x
            cover[at] = 1
            color.set(paint, at * 3)
        }
    }
    return { widthPx, heightPx, color, cover }
}

/** A sprite filled by a function of its pixel, which returns undefined where it is empty. */
export function spriteFromFunction(
    widthPx: number,
    heightPx: number,
    paint: (x: number, y: number) => Rgb | undefined,
): Sprite {
    const color = new Float32Array(widthPx * heightPx * 3)
    const cover = new Uint8Array(widthPx * heightPx)
    for (let y = 0; y < heightPx; y++) {
        for (let x = 0; x < widthPx; x++) {
            const shade = paint(x, y)
            if (shade !== undefined) {
                const at = y * widthPx + x
                cover[at] = 1
                color.set(shade, at * 3)
            }
        }
    }
    return { widthPx, heightPx, color, cover }
}

/** Bytes a sheet of sprites takes on the card: four a pixel. Sent once, before the first frame. */
export function sheetBytes(sprites: readonly Sprite[]): number {
    let bytes = 0
    for (const sprite of sprites) {
        bytes += sprite.widthPx * sprite.heightPx * 4
    }
    return bytes
}

/**
 * Bytes one copied sprite costs a frame, once its sheet is on the card: a rectangle's four corners, each a place
 * on the screen and a place on the sheet, as four floats.
 */
export const QUAD_BYTES = 4 * 4 * 4
