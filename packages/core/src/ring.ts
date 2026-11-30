/** Fixed-capacity ring of numbers. Pushing never allocates. */
export class RingBuffer {
    readonly capacity: number
    readonly values: Float32Array
    /** Index the next push will write. The oldest value lives here once the ring is full. */
    head = 0
    length = 0

    constructor(capacity: number) {
        this.capacity = capacity
        this.values = new Float32Array(capacity)
    }

    push(value: number): void {
        this.values[this.head] = value
        this.head = (this.head + 1) % this.capacity
        if (this.length < this.capacity) {
            this.length += 1
        }
    }

    /** Value `age` pushes ago; 0 is the newest. Returns 0 when out of range. */
    recent(age: number): number {
        if (age < 0 || age >= this.length) {
            return 0
        }
        const index = (this.head - 1 - age + this.capacity * 2) % this.capacity
        return this.values[index] ?? 0
    }

    clear(): void {
        this.head = 0
        this.length = 0
    }
}
