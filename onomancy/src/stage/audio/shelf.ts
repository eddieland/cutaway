import type { Engine } from './engine.ts'

/**
 * Makes a sound. A long one is a generator that stops now and then, so that the page can draw a frame in between.
 */
export type Make = (engine: Engine) => AudioBuffer | Generator<undefined, AudioBuffer>

/** Bytes of finished sound to keep before the oldest go: about four minutes. */
const LIMIT_BYTES = 32e6
/** Between one piece of work and the next: a frame. */
const PAUSE_MS = 16

/**
 * Finished sounds, kept until there are too many. `get` makes one at once, for a sound that has to start now. `soon`
 * makes one between frames, for anything that can be seen coming.
 */
export class Shelf {
    private readonly engine: Engine
    private readonly kept = new Map<string, AudioBuffer>()
    private readonly queue: { key: string; make: Make; ready: ((buffer: AudioBuffer) => void) | undefined }[] = []
    /** Sounds that are half made. */
    private readonly started = new Map<string, Generator<undefined, AudioBuffer>>()
    private bytes = 0
    private timer: ReturnType<typeof setTimeout> | null = null

    constructor(engine: Engine) {
        this.engine = engine
    }

    get(key: string, make: Make): AudioBuffer {
        const found = this.kept.get(key)
        if (found) {
            // To the back of the line: a map keeps the order things were added.
            this.kept.delete(key)
            this.kept.set(key, found)
            return found
        }
        const work = this.started.get(key) ?? make(this.engine)
        this.started.delete(key)
        if (work instanceof AudioBuffer) {
            return this.keep(key, work)
        }
        let step = work.next()
        while (!step.done) {
            step = work.next()
        }
        return this.keep(key, step.value)
    }

    private keep(key: string, made: AudioBuffer): AudioBuffer {
        this.kept.set(key, made)
        this.bytes += sizeOf(made)
        for (const [old, buffer] of this.kept) {
            if (this.bytes <= LIMIT_BYTES || old === key) {
                break
            }
            this.kept.delete(old)
            this.bytes -= sizeOf(buffer)
        }
        return made
    }

    soon(key: string, make: Make, ready?: (buffer: AudioBuffer) => void): void {
        // Nobody is watching an offline render, so there is nothing to wait for.
        if (this.engine.offline || this.kept.has(key)) {
            ready?.(this.get(key, make))
            return
        }
        this.queue.push({ key, make, ready })
        this.timer ??= setTimeout(this.next, PAUSE_MS)
    }

    clear(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer)
        }
        this.timer = null
        this.queue.length = 0
        this.started.clear()
        this.kept.clear()
        this.bytes = 0
    }

    private readonly next = (): void => {
        const [job] = this.queue
        const work = this.kept.has(job.key) ? null : (this.started.get(job.key) ?? job.make(this.engine))
        if (work && !(work instanceof AudioBuffer)) {
            const step = work.next()
            if (step.done) {
                this.started.delete(job.key)
                this.keep(job.key, step.value)
            } else {
                this.started.set(job.key, work)
            }
        } else if (work) {
            this.keep(job.key, work)
        }
        if (this.kept.has(job.key)) {
            this.queue.shift()
            job.ready?.(this.get(job.key, job.make))
        }
        this.timer = this.queue.length > 0 ? setTimeout(this.next, PAUSE_MS) : null
    }
}

const sizeOf = (buffer: AudioBuffer): number => buffer.length * buffer.numberOfChannels * 4
