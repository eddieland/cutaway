/**
 * Where world labels go on screen so that they can be read: none off the edge, none on top
 * of another. Plain arithmetic on rectangles, so it is tested without a browser.
 *
 * A label normally sits up and to the right of its anchor. If that spot is taken or runs
 * off the screen it tries the left side, then rows further up and down. A label with nowhere
 * to go is left out: the nearest ones are placed first, so the ones dropped matter least.
 */

/** Label height in CSS pixels, and the gap kept between a label and its anchor. */
export const LABEL_HEIGHT_PX = 18
const GAP_PX = 6
/** Rows above or below the anchor a label may be pushed to before it is dropped. */
const MAX_ROWS = 3

/** The width a label's text will take: monospace at 11 px, plus padding and the marker. */
export function labelWidthPx(text: string): number {
    return Math.ceil(text.length * 6.7) + 14
}

export class LabelLayout {
    /** Top-left corner of each placed label, two numbers per label; NaN when it was left out. */
    position = new Float32Array(64)
    #rects = new Float32Array(128)
    #placed = 0
    #viewportW = 0
    #count = 0

    begin(viewportWidthPx: number): void {
        this.#placed = 0
        this.#count = 0
        this.#viewportW = viewportWidthPx
    }

    /** Place the next label, anchored at (x, y). Returns its index into `position`. */
    add(xPx: number, yPx: number, widthPx: number): number {
        const index = this.#count
        this.#count += 1
        if (index * 2 + 2 > this.position.length) {
            const grown = new Float32Array(this.position.length * 2)
            grown.set(this.position)
            this.position = grown
        }
        this.position[index * 2] = Number.NaN
        this.position[index * 2 + 1] = Number.NaN
        for (let row = 0; row <= MAX_ROWS * 2; row++) {
            // Rows in the order 0, up 1, down 1, up 2, down 2, ...
            const step = Math.ceil(row / 2) * (row % 2 === 1 ? -1 : 1)
            const top = yPx - GAP_PX - LABEL_HEIGHT_PX + step * (LABEL_HEIGHT_PX + 2)
            for (let side = 0; side < 2; side++) {
                const left = side === 0 ? xPx + GAP_PX : xPx - GAP_PX - widthPx
                if (left < 0 || left + widthPx > this.#viewportW || this.#overlaps(left, top, widthPx)) {
                    continue
                }
                this.#keep(left, top, widthPx)
                this.position[index * 2] = left
                this.position[index * 2 + 1] = top
                return index
            }
        }
        return index
    }

    #overlaps(left: number, top: number, width: number): boolean {
        const rects = this.#rects
        for (let i = 0; i < this.#placed; i++) {
            const otherLeft = rects[i * 3] ?? 0
            const otherTop = rects[i * 3 + 1] ?? 0
            const otherWidth = rects[i * 3 + 2] ?? 0
            if (
                left < otherLeft + otherWidth &&
                otherLeft < left + width &&
                top < otherTop + LABEL_HEIGHT_PX &&
                otherTop < top + LABEL_HEIGHT_PX
            ) {
                return true
            }
        }
        return false
    }

    #keep(left: number, top: number, width: number): void {
        if (this.#placed * 3 + 3 > this.#rects.length) {
            const grown = new Float32Array(this.#rects.length * 2)
            grown.set(this.#rects)
            this.#rects = grown
        }
        this.#rects[this.#placed * 3] = left
        this.#rects[this.#placed * 3 + 1] = top
        this.#rects[this.#placed * 3 + 2] = width
        this.#placed += 1
    }
}
