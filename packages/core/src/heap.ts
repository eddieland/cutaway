/**
 * A binary min-heap of numbers, each with a priority: `pop` gives back the item with the lowest. Made once, with
 * room for `capacity` items, and nothing allocated after. E6.11's flood takes cells out of it lowest ground first,
 * and E6.12's road search cheapest path first.
 *
 * Items with equal priority come out in an order that depends only on the order they went in, so a run repeats.
 */
export class MinHeap {
    size = 0
    readonly #items: Int32Array
    readonly #priorities: Float64Array

    constructor(capacity: number) {
        this.#items = new Int32Array(capacity)
        this.#priorities = new Float64Array(capacity)
    }

    clear(): void {
        this.size = 0
    }

    push(item: number, priority: number): void {
        if (this.size === this.#items.length) {
            throw new Error('heap is full')
        }
        // Start at the bottom and climb while the parent is worse.
        let at = this.size++
        while (at > 0) {
            const parent = (at - 1) >> 1
            if ((this.#priorities[parent] ?? 0) <= priority) {
                break
            }
            this.#items[at] = this.#items[parent] ?? 0
            this.#priorities[at] = this.#priorities[parent] ?? 0
            at = parent
        }
        this.#items[at] = item
        this.#priorities[at] = priority
    }

    /** The lowest priority in the heap. Only meaningful while `size` is above 0. */
    get lowest(): number {
        return this.#priorities[0] ?? Infinity
    }

    /** Take out the item with the lowest priority. Only call while `size` is above 0. */
    pop(): number {
        const top = this.#items[0] ?? 0
        const size = --this.size
        // The last item goes to the top and sinks while a child is better.
        const item = this.#items[size] ?? 0
        const priority = this.#priorities[size] ?? 0
        let at = 0
        for (;;) {
            let child = at * 2 + 1
            if (child >= size) {
                break
            }
            if (child + 1 < size && (this.#priorities[child + 1] ?? 0) < (this.#priorities[child] ?? 0)) {
                child += 1
            }
            if ((this.#priorities[child] ?? 0) >= priority) {
                break
            }
            this.#items[at] = this.#items[child] ?? 0
            this.#priorities[at] = this.#priorities[child] ?? 0
            at = child
        }
        this.#items[at] = item
        this.#priorities[at] = priority
        return top
    }
}
