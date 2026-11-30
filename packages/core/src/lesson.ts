import { Signal } from './signal.ts'

/** One caption in a guided lesson. */
export interface LessonStep {
    /** At most twelve words. Tests enforce it per exhibit. */
    readonly caption: string
    /**
     * "Do this to continue". While `done()` is false the lesson will not move forward;
     * the moment it turns true the lesson advances by itself.
     */
    readonly gate?: { readonly hint: string; done: () => boolean }
    /** Camera cue or state change, run each time the step becomes current. */
    enter?: () => void
}

export const MAX_CAPTIONS = 5
export const MAX_CAPTION_WORDS = 12

/** Problems with a lesson script, as text. Empty when it follows the exhibit rules. */
export function lessonProblems(steps: readonly LessonStep[]): string[] {
    const problems: string[] = []
    if (steps.length > MAX_CAPTIONS) {
        problems.push(`${steps.length} captions; at most ${MAX_CAPTIONS}`)
    }
    for (const step of steps) {
        const words = step.caption.trim().split(/\s+/u).length
        if (words > MAX_CAPTION_WORDS) {
            problems.push(`"${step.caption}" is ${words} words`)
        }
    }
    return problems
}

/** The lesson engine: an index into the steps, plus gates. Headless; the shell draws it. */
export class Lesson {
    readonly changed = new Signal<number>()
    steps: readonly LessonStep[] = []
    index = 0

    setSteps(steps: readonly LessonStep[], startIndex = 0): void {
        this.steps = steps
        this.index = Math.min(Math.max(0, Math.floor(startIndex)), Math.max(0, steps.length - 1))
        this.current()?.enter?.()
        this.changed.emit(this.index)
    }

    current(): LessonStep | undefined {
        return this.steps[this.index]
    }

    /** True when the current step's gate, if any, is satisfied. */
    gateOpen(): boolean {
        const gate = this.current()?.gate
        return gate === undefined || gate.done()
    }

    canGoNext(): boolean {
        return this.index < this.steps.length - 1 && this.gateOpen()
    }

    next(): boolean {
        if (!this.canGoNext()) {
            return false
        }
        this.goTo(this.index + 1)
        return true
    }

    prev(): boolean {
        if (this.index === 0) {
            return false
        }
        this.goTo(this.index - 1)
        return true
    }

    goTo(index: number): void {
        if (index < 0 || index >= this.steps.length || index === this.index) {
            return
        }
        this.index = index
        this.current()?.enter?.()
        this.changed.emit(index)
    }

    /** Call once per fixed step. Advances past a gate the moment the viewer satisfies it. */
    update(): void {
        const gate = this.current()?.gate
        if (gate?.done() === true) {
            this.next()
        }
    }
}
