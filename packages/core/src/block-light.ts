/**
 * Block light: a flood fill, and its undoing. E6.15 Torchlight is the exhibit that teaches it.
 *
 * Every cell of a grid of blocks holds a light level, 0 to 15. A torch's cell holds the torch's level, and each
 * cell passes one less to its six neighbors through the air:
 *
 *   level(cell) = the brightest of: its own torch, and each neighbor's level minus one
 *
 * Solid blocks hold 0 and pass nothing. That one rule is the whole picture; the work is keeping it true when a
 * light is placed or taken away without visiting the whole world.
 *
 *   Placing is a flood. Write the torch's level, then visit cells outward, raising any neighbor that is darker
 *   than one less. Nothing brighter is ever touched, so the flood stops by itself, fifteen steps out at most.
 *
 *   Taking away is two floods. First the dark: from the torch's cell outward, clear every neighbor that is
 *   dimmer than the cell just cleared, because its light can only have come this way. A neighbor that is as
 *   bright or brighter was lit by something else; it is left alone and remembered. Then the light flows back
 *   in from every cell remembered.
 *
 * Each flood moves outward one ring of cells at a time, and `step` runs exactly one ring, so the exhibit can show
 * the flood as it goes. `settle` runs until nothing is left to do.
 */

/** The brightest level, at the light itself. */
export const MAX_LIGHT = 15

/**
 * Work waiting to be done: cells to spread light from, and cells whose dimmer neighbors are to be cleared. Both
 * are queues made once, first in and first out, which is what makes a flood travel in rings.
 */
export class LightWave {
    readonly #light: Int32Array
    readonly #dark: Int32Array
    #lightHead = 0
    #lightCount = 0
    #darkHead = 0
    #darkCount = 0

    constructor(capacity: number) {
        this.#light = new Int32Array(capacity)
        this.#dark = new Int32Array(capacity)
    }

    /** True while a flood is still traveling. */
    get busy(): boolean {
        return this.#lightCount + this.#darkCount > 0
    }

    get lightCount(): number {
        return this.#lightCount
    }

    get darkCount(): number {
        return this.#darkCount
    }

    pushLight(cell: number): void {
        if (this.#lightCount === this.#light.length) {
            throw new Error('light queue is full')
        }
        this.#light[(this.#lightHead + this.#lightCount) % this.#light.length] = cell
        this.#lightCount += 1
    }

    shiftLight(): number {
        const cell = this.#light[this.#lightHead] ?? 0
        this.#lightHead = (this.#lightHead + 1) % this.#light.length
        this.#lightCount -= 1
        return cell
    }

    /** A cleared cell and the level it held, packed into one number: sixteen levels fit in four bits. */
    pushDark(cell: number, level: number): void {
        if (this.#darkCount === this.#dark.length) {
            throw new Error('dark queue is full')
        }
        this.#dark[(this.#darkHead + this.#darkCount) % this.#dark.length] = cell * 16 + level
        this.#darkCount += 1
    }

    shiftDark(): number {
        const packed = this.#dark[this.#darkHead] ?? 0
        this.#darkHead = (this.#darkHead + 1) % this.#dark.length
        this.#darkCount -= 1
        return packed
    }
}

export class BlockLight {
    readonly sizeX: number
    readonly sizeY: number
    readonly sizeZ: number
    /** The light level of every cell, 0 to 15. Index: (y * sizeZ + z) * sizeX + x. */
    readonly levels: Uint8Array
    /** The level of the light standing in each cell, or 0 for none. */
    readonly sources: Uint8Array
    /** How many times a level has been written since the caller last set this to 0: the work done. */
    written = 0

    readonly #blocks: Uint8Array
    readonly #neighbors = new Int32Array(6)

    /** `blocks` is the world: 0 is air, and anything else stops light. It is read, never kept a copy of. */
    constructor(sizeX: number, sizeY: number, sizeZ: number, blocks: Uint8Array) {
        this.sizeX = sizeX
        this.sizeY = sizeY
        this.sizeZ = sizeZ
        this.#blocks = blocks
        this.levels = new Uint8Array(sizeX * sizeY * sizeZ)
        this.sources = new Uint8Array(sizeX * sizeY * sizeZ)
    }

    /** A wave with room for this grid's floods. */
    createWave(): LightWave {
        return new LightWave(this.levels.length * 2)
    }

    /** Put a light of `level` in an air cell. The flood is left on `wave`, to be stepped or settled. */
    place(cell: number, level: number, wave: LightWave): void {
        if (this.#blocks[cell] !== 0 || level <= (this.sources[cell] ?? 0)) {
            return
        }
        this.sources[cell] = level
        // The cell is spread from when its turn comes; a cell already brighter than this light is left as it is.
        wave.pushLight(cell)
    }

    /** Take the light out of a cell. The dark, and the light that flows back, are left on `wave`. */
    remove(cell: number, wave: LightWave): void {
        const was = this.sources[cell] ?? 0
        if (was === 0) {
            return
        }
        this.sources[cell] = 0
        const level = this.levels[cell] ?? 0
        if (level > was) {
            // Something brighter was lighting this cell all along: this light never showed, and nothing changes.
            return
        }
        if (level > 0) {
            this.levels[cell] = 0
            this.written += 1
            wave.pushDark(cell, level)
        }
    }

    /**
     * The bug everyone writes first: take a light away by clearing its own cell and nothing else. Every cell it
     * lit is still lit, each kept alight by its neighbors. For the exhibit's second break-it switch only.
     */
    removeByClearingItsCell(cell: number): void {
        if ((this.sources[cell] ?? 0) === 0) {
            return
        }
        this.sources[cell] = 0
        this.levels[cell] = 0
        this.written += 1
    }

    /**
     * One ring. While any dark is still spreading, that goes first, and the light waits for it: light flowing
     * back into cells the dark has not finished with would only be cleared again. Returns true while work is
     * left.
     */
    step(wave: LightWave): boolean {
        if (wave.darkCount > 0) {
            for (let n = wave.darkCount; n > 0; n--) {
                this.#spreadDark(wave)
            }
        } else {
            for (let n = wave.lightCount; n > 0; n--) {
                this.#spreadLight(wave)
            }
        }
        return wave.busy
    }

    /** Run a wave to its end. */
    settle(wave: LightWave): void {
        while (wave.busy) {
            this.step(wave)
        }
    }

    /**
     * The costly way, for the break-it switch and as the answer every test is checked against: forget every
     * level and flood again from every light. It visits the whole grid whatever changed.
     */
    relightEverything(wave: LightWave): void {
        // Whatever was still traveling is about to be redone from the start.
        while (wave.darkCount > 0) {
            wave.shiftDark()
        }
        while (wave.lightCount > 0) {
            wave.shiftLight()
        }
        this.levels.fill(0)
        // Counted as one visit to every cell, lit or not: clearing a cell and lighting it again is one cell redone.
        const written = this.written + this.levels.length
        for (let cell = 0; cell < this.sources.length; cell++) {
            if (this.sources[cell] !== 0) {
                wave.pushLight(cell)
            }
        }
        this.settle(wave)
        this.written = written
    }

    /** One cell's turn in the flood of light: raise each neighbor that is darker than one less than this cell. */
    #spreadLight(wave: LightWave): void {
        const cell = wave.shiftLight()
        // A light of its own counts here too: a cell the dark passed over gets its torch back at this moment.
        const own = this.sources[cell] ?? 0
        if (own > (this.levels[cell] ?? 0)) {
            this.levels[cell] = own
            this.written += 1
        }
        const pass = (this.levels[cell] ?? 0) - 1
        if (pass <= 0) {
            return
        }
        const count = this.#neighborsOf(cell)
        for (let n = 0; n < count; n++) {
            const neighbor = this.#neighbors[n] ?? 0
            if (this.#blocks[neighbor] === 0 && (this.levels[neighbor] ?? 0) < pass) {
                this.levels[neighbor] = pass
                this.written += 1
                wave.pushLight(neighbor)
            }
        }
    }

    /**
     * One cell's turn in the flood of dark. The cell was cleared and held `level`. A neighbor dimmer than that
     * was lit through this cell or might have been, so it is cleared and takes its own turn. A neighbor as
     * bright or brighter has light from somewhere else: it is where the light flows back in from.
     */
    #spreadDark(wave: LightWave): void {
        const packed = wave.shiftDark()
        const cell = Math.floor(packed / 16)
        const level = packed % 16
        const count = this.#neighborsOf(cell)
        for (let n = 0; n < count; n++) {
            const neighbor = this.#neighbors[n] ?? 0
            const theirs = this.levels[neighbor] ?? 0
            if (theirs === 0) {
                continue
            }
            if (theirs < level) {
                this.levels[neighbor] = 0
                this.written += 1
                wave.pushDark(neighbor, theirs)
                if (this.sources[neighbor] !== 0) {
                    // Another, dimmer torch stood inside the removed one's light. It lights itself again later.
                    wave.pushLight(neighbor)
                }
            } else {
                wave.pushLight(neighbor)
            }
        }
    }

    /** Write the cells beside `cell` that are inside the grid into the scratch list. Returns how many. */
    #neighborsOf(cell: number): number {
        const { sizeX, sizeZ } = this
        const layer = sizeX * sizeZ
        const x = cell % sizeX
        const z = Math.floor(cell / sizeX) % sizeZ
        const y = Math.floor(cell / layer)
        const out = this.#neighbors
        let count = 0
        if (x > 0) {
            out[count++] = cell - 1
        }
        if (x < sizeX - 1) {
            out[count++] = cell + 1
        }
        if (z > 0) {
            out[count++] = cell - sizeX
        }
        if (z < sizeZ - 1) {
            out[count++] = cell + sizeX
        }
        if (y > 0) {
            out[count++] = cell - layer
        }
        if (y < this.sizeY - 1) {
            out[count++] = cell + layer
        }
        return count
    }
}

/**
 * Cells whose level differs from what a flood from nothing would give them: light with no light behind it, or
 * dark where light should be. 0 whenever the bookkeeping is right. `scratch` is a second grid over the same
 * blocks, used for the flood from nothing.
 */
export function countWrongLevels(light: BlockLight, scratch: BlockLight, wave: LightWave): number {
    scratch.sources.set(light.sources)
    scratch.relightEverything(wave)
    let wrong = 0
    for (let cell = 0; cell < light.levels.length; cell++) {
        wrong += light.levels[cell] === scratch.levels[cell] ? 0 : 1
    }
    return wrong
}
