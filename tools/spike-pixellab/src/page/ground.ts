/** Ground drawn from 16 corner tiles: a tile is chosen by which of its four corners are ground. */
import { imageOf } from './art.ts'
import type { Paint } from './art.ts'

export type IsGround = (col: number, row: number) => boolean

/** `isGround` is asked about corners, so a tile between corners always meets its neighbors. */
export function drawGround(
    paint: Paint,
    sheet: string,
    size: number,
    area: { readonly left: number; readonly top: number; readonly cols: number; readonly rows: number },
    isGround: IsGround,
): void {
    const image = imageOf(sheet)
    if (image === null) {
        return
    }
    const bit = (col: number, row: number, value: number): number => (isGround(col, row) ? value : 0)
    for (let row = 0; row < area.rows; row++) {
        for (let col = 0; col < area.cols; col++) {
            const tile = bit(col, row, 1) | bit(col + 1, row, 2) | bit(col, row + 1, 4) | bit(col + 1, row + 1, 8)
            if (tile > 0) {
                paint.drawImage(
                    image,
                    (tile % 4) * size,
                    Math.floor(tile / 4) * size,
                    size,
                    size,
                    Math.round(area.left + col * size),
                    area.top + row * size,
                    size,
                    size,
                )
            }
        }
    }
}
