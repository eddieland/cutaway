/**
 * What the rancher explains, and when. A lesson has a panel, a test on the portal's views, and a text in `lead.json`.
 * It changes nothing in the farm, and it never takes a choice away.
 */
import type { MonthView } from '@portal/index.ts'

import type { LessonId, MeterId, RemarkId } from './lead.ts'
import { lead } from './lead.ts'
import { readKnown, writeKnown } from './storage.ts'

/** Where the player makes the choice that a lesson is about. */
export type PanelId = 'month' | 'work' | 'play' | 'meets' | 'moment' | 'supper' | 'call' | 'next'

export interface Facts {
    month: MonthView
    /** A meet at its own rank is open today. */
    meet: boolean
    /** A meet at its own rank is open today, and takes a fee. */
    fee: boolean
}

/** How old the creature is, and how many came before it. */
type Age = Pick<MonthView, 'age' | 'generation'>
export const isFirstMonth = ({ age, generation }: Age): boolean => age === 0 && generation === 0

/** How full a bar is, 0 to 1. */
const share = ({ value, cap }: { value: number; cap: number }): number => value / cap

interface Due {
    id: LessonId
    panel: PanelId
    when?: (facts: Facts) => boolean
    /** It gives way to a word about what just happened. */
    waits?: true
}

/** In order: the first one that is due wins, and the others wait for the next panel. */
const ORDER: readonly Due[] = [
    { id: 'work', panel: 'month' },
    { id: 'last', panel: 'month', when: ({ month }) => month.lifespan <= 3 },
    { id: 'meet', panel: 'month', when: ({ meet }) => meet },
    {
        id: 'danger',
        panel: 'month',
        when: ({ month }) => share(month.fatigue) > 0.5 || share(month.stress) > 0.5,
    },
    { id: 'life', panel: 'month', when: ({ month }) => month.age >= 1 },
    { id: 'tired', panel: 'month', when: ({ month, meet }) => !meet && share(month.fatigue) > 0.35 },
    { id: 'low', panel: 'month', when: ({ month }) => share(month.spirits) < 0.4 },
    { id: 'old', panel: 'month', when: ({ month }) => month.age > month.lifespan * 2, waits: true },
    { id: 'effort', panel: 'work' },
    { id: 'drills', panel: 'work' },
    { id: 'play', panel: 'play' },
    { id: 'ring', panel: 'meets', when: ({ meet }) => meet },
    { id: 'coins', panel: 'meets', when: ({ fee }) => fee },
    { id: 'moment', panel: 'moment' },
    { id: 'supper', panel: 'supper' },
    { id: 'hungry', panel: 'supper', when: ({ month }) => share(month.fullness) < 0.45 },
    { id: 'calls', panel: 'call' },
    // The first call is enough to think about, and by the second it has done as it likes at least once.
    { id: 'listen', panel: 'call' },
    { id: 'legacy', panel: 'next' },
]

/** The player knows the ranch and wants to hear nothing. It stands in the list beside the lessons. */
const OFF = 'off'
/** The player had a farm before the rancher came. It stands for every lesson and remark, also for later ones. */
const ALL = 'all'

export class Guide {
    private readonly known: Set<string>
    /** The browser had no list: the rancher has never met this player. */
    readonly isNew: boolean

    constructor(known: readonly string[] | null) {
        this.isNew = known === null
        this.known = new Set(known)
    }

    static open(): Guide {
        return new Guide(readKnown())
    }

    /** The lesson for this panel, or none. The same one comes back until `note` says that it was given. */
    due(panel: PanelId, facts: Facts): LessonId | null {
        if (this.quiet) {
            return null
        }
        return (
            ORDER.find((lesson) => lesson.panel === panel && !this.knows(lesson.id) && (lesson.when?.(facts) ?? true))
                ?.id ?? null
        )
    }

    waits(lesson: LessonId): boolean {
        return ORDER.some(({ id, waits }) => id === lesson && waits === true)
    }

    /** Something she says once in all. */
    fresh(remark: RemarkId): boolean {
        return !this.quiet && !this.knows(`said/${remark}`)
    }

    /** The next small thing that she has not said yet. It teaches nothing, so a returning player hears it too. */
    get chat(): number | null {
        const next = lead.chat.findIndex((_, i) => !this.known.has(`chat/${String(i)}`))
        return this.quiet || next === -1 ? null : next
    }

    noteChat(index: number): void {
        this.keep(`chat/${String(index)}`)
    }

    note(lesson: LessonId): void {
        this.keep(lesson)
    }

    noteRemark(remark: RemarkId): void {
        this.keep(`said/${remark}`)
    }

    /** The page of the first day is written, on the farm with this seed. */
    closeDay(seed: number): void {
        this.keep('said/day')
        this.keep(`day/${String(seed)}`)
    }

    /** Whether the page is open: it is written, and the first month of the first creature is not over. */
    isAtPage({ age, generation }: Age, seed: number): boolean {
        return isFirstMonth({ age, generation }) && this.known.has(`day/${String(seed)}`)
    }

    /** The player took a choice of that day back, so the page is not written yet. */
    reopenDay({ age, generation }: Age, seed: number): void {
        if (this.isAtPage({ age, generation }, seed)) {
            this.known.delete('said/day')
            this.known.delete(`day/${String(seed)}`)
            this.begin()
        }
    }

    /** A player who had lessons before there was a first day does not get one now. */
    skipDay(farm: Age | null): void {
        if (farm === null ? this.pages().written.length > 0 : !isFirstMonth(farm)) {
            this.keep('said/day')
        }
    }

    /** From the gate on there is a list, so a page that is loaded again goes on where it was. */
    begin(): void {
        writeKnown([...this.known])
    }

    /** For a player who had a farm before the rancher came: every lesson is an old one. */
    knowAll(): void {
        this.keep(ALL)
    }

    get quiet(): boolean {
        return this.known.has(OFF)
    }

    set quiet(quiet: boolean) {
        if (quiet) {
            this.keep(OFF)
        } else {
            this.known.delete(OFF)
            this.begin()
        }
    }

    /** Whether a bar has been explained, by an earlier lesson or by the one on the page. */
    shows(meter: MeterId, now: LessonId | null): boolean {
        const lessons = ORDER.filter(({ id }) => lead.lessons[id].bars?.includes(meter) === true)
        return this.told(
            lessons.map(({ id }) => id),
            now,
        )
    }

    /** Whether one of these is explained, by an earlier lesson or by the one on the page. A quiet guide hides nothing. */
    told(lessons: readonly LessonId[], now: LessonId | null): boolean {
        return this.quiet || lessons.some((id) => id === now || this.knows(id))
    }

    /** The pages of the book, in the order of the lessons, and how many are still empty. */
    pages(): { written: LessonId[]; empty: number } {
        const written = ORDER.filter(({ id }) => this.knows(id)).map(({ id }) => id)
        return { written, empty: ORDER.length - written.length }
    }

    private knows(id: string): boolean {
        return this.known.has(id) || this.known.has(ALL)
    }

    private keep(id: string): void {
        this.known.add(id)
        this.begin()
    }
}
