/** A minimal typed event. `on` returns the function that unsubscribes. */
export class Signal<T> {
    #listeners: ((value: T) => void)[] = []

    on(listener: (value: T) => void): () => void {
        this.#listeners.push(listener)
        return () => {
            const index = this.#listeners.indexOf(listener)
            if (index !== -1) {
                this.#listeners.splice(index, 1)
            }
        }
    }

    emit(value: T): void {
        // Index loop: a listener that unsubscribes mid-emit must not skip its neighbour.
        for (let i = this.#listeners.length - 1; i >= 0; i--) {
            this.#listeners[i]?.(value)
        }
    }

    clear(): void {
        this.#listeners.length = 0
    }
}
