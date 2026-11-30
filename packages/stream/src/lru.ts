/**
 * A byte-accounted least-recently-used list over small integer slots.
 *
 * It answers one question for the memory budget: of everything held, which was needed
 * longest ago? The list is intrusive (two index arrays), so `touch` is a constant-time
 * relink and nothing ever allocates.
 */
export class ByteLru {
    totalBytes = 0
    count = 0

    readonly #newer: Int32Array
    readonly #older: Int32Array
    readonly #bytes: Float64Array
    readonly #held: Uint8Array
    #newest = -1
    #oldest = -1

    constructor(capacity: number) {
        this.#newer = new Int32Array(capacity).fill(-1)
        this.#older = new Int32Array(capacity).fill(-1)
        this.#bytes = new Float64Array(capacity)
        this.#held = new Uint8Array(capacity)
    }

    has(slot: number): boolean {
        return this.#held[slot] === 1
    }

    /** Start holding `slot` as the most recently used entry. */
    add(slot: number, bytes: number): void {
        if (this.has(slot)) {
            this.remove(slot)
        }
        this.#held[slot] = 1
        this.#bytes[slot] = bytes
        this.totalBytes += bytes
        this.count += 1
        this.#linkNewest(slot)
    }

    /** Mark `slot` as used just now. */
    touch(slot: number): void {
        if (!this.has(slot) || this.#newest === slot) {
            return
        }
        this.#unlink(slot)
        this.#linkNewest(slot)
    }

    remove(slot: number): void {
        if (!this.has(slot)) {
            return
        }
        this.#unlink(slot)
        this.#held[slot] = 0
        this.totalBytes -= this.#bytes[slot] ?? 0
        this.count -= 1
    }

    /** The least recently used slot, or -1 when empty. */
    oldest(): number {
        return this.#oldest
    }

    /** The next slot after `slot` in order of use, toward the most recent. -1 at the end. */
    newerThan(slot: number): number {
        return this.#newer[slot] ?? -1
    }

    #linkNewest(slot: number): void {
        this.#newer[slot] = -1
        this.#older[slot] = this.#newest
        if (this.#newest !== -1) {
            this.#newer[this.#newest] = slot
        }
        this.#newest = slot
        if (this.#oldest === -1) {
            this.#oldest = slot
        }
    }

    #unlink(slot: number): void {
        const newer = this.#newer[slot] ?? -1
        const older = this.#older[slot] ?? -1
        if (newer === -1) {
            this.#newest = older
        } else {
            this.#older[newer] = older
        }
        if (older === -1) {
            this.#oldest = newer
        } else {
            this.#newer[older] = newer
        }
        this.#newer[slot] = -1
        this.#older[slot] = -1
    }
}
