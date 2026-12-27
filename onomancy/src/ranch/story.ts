/**
 * The order of a life: a word, a creature, its months, its end, and the next word. Every choice is a move from the
 * portal. This file asks for one, dispatches it, and shows what the state then says.
 */
/* oxlint-disable no-await-in-loop -- a story is told in order: each step waits for the one before it */
import type { Content } from '@content/schema/index.ts'
import { INTENSITIES } from '@content/schema/index.ts'
import type { CharacterView, MonthView, Move, Session } from '@portal/index.ts'
import {
    calendarView,
    canonicalKeyword,
    characterView,
    cornerView,
    dispatch,
    kitView,
    lineageView,
    meetView,
    monthView,
    moves,
    pastimesView,
    startSession,
    stateAt,
    successionView,
    successions,
    undo,
    withCalls,
} from '@portal/index.ts'
import { rankIndex, reduce, startingRank } from '@sim/index.ts'
import { Rng, clamp, clamp01 } from '@stage/core/rng.ts'
import type { ActionId, BodyState, Feeling } from '@stage/creature/types.ts'
import type { Temperament } from '@stage/looks/looks.ts'
import type { Weather } from '@stage/world/hollow.ts'

import type { Print } from './album.ts'
import { keepPrint, prints } from './album.ts'
import { ageOf } from './animal.ts'
import { bookPage } from './book.ts'
import { showMeet } from './bout.ts'
import type { Doing } from './cast.ts'
import { cast, nameOf, part, say } from './cast.ts'
import { diaryPage, firstDay } from './diary.ts'
import { familyOf } from './farm.ts'
import type { Facts, Guide, PanelId } from './guide.ts'
import { isFirstMonth } from './guide.ts'
import type { Blanks, LessonId, Line, MeterId, RemarkId } from './lead.ts'
import { fill, lead } from './lead.ts'
import { canSend, leaveVisit, linkTo, wordInAddress } from './link.ts'
import type { visited } from './link.ts'
import { hasNews, newsDoor, newsPage, readNews } from './news.ts'
import type { Panel } from './panel.ts'
import { bar, h } from './panel.ts'
import type { Place, Resident } from './place.ts'
import { RING_TURN } from './place.ts'
import { takeSnapshot } from './snapshot.ts'
import type { restore } from './storage.ts'
import { bookTitle, drawSeed, nameBook, setQuiet, store } from './storage.ts'
import { Pocket } from './treat.ts'
import { chances, changes, effectWords, hopeless, monthName, outdone, temperWords, tooMuch, trade } from './words.ts'

/** The first month of the year with ice on the pond. */
const ICE = 10
const WEATHERS: readonly (readonly Weather[])[] = [
    ['clear', 'petals', 'petals', 'cloudy', 'rain', 'windy'],
    ['clear', 'clear', 'clear', 'cloudy', 'storm', 'mist'],
    ['clear', 'windy', 'cloudy', 'rain', 'mist', 'clear'],
    ['snow', 'snow', 'clear', 'cloudy', 'snow', 'mist'],
]
const SUGGESTIONS = ['thunder', 'grandma', 'pickle', 'moonbeam', 'biscuit', 'your own name'] as const
const MORNING = 9
const RESTING = 'nap' satisfies ActionId
/** The line under the picture of the first day. The page of that day finds its picture by it. */
const FIRST_DAY = 'The first day'

type MoveOf<T extends Move['action']['type']> = Move & { action: Extract<Move['action'], { type: T }> }

function ofType<T extends Move['action']['type']>(list: readonly Move[], type: T): MoveOf<T>[] {
    return list.filter((move): move is MoveOf<T> => move.action.type === type)
}

function refusal(move: Move): string {
    return move.applicability.ok
        ? ''
        : (cast.refusals[move.applicability.reason] ?? move.applicability.reason.replaceAll('_', ' '))
}

/** What there is to explain on a page. `given` is for when the player has answered it. */
interface Lesson {
    id: LessonId | null
    node: () => Node | null
    given: () => void
}

/** She has nothing to explain here. */
const UNTAUGHT: Lesson = {
    id: null,
    node: () => null,
    given: () => {},
}

/** A line of hers that waits for the next page of the month. */
interface Aside {
    line: Line
    blanks: Blanks
    remark?: RemarkId
    chat?: number
    /** The month it is about. It waits for a lesson that cannot, and then it is old. */
    month: number
    /** A word of welcome. No lesson comes before it. */
    hello?: true
}

export class Story {
    private session: Session | null
    private readonly content: Content
    private readonly place: Place
    private readonly panel: Panel
    /** The month in which the player chose to say nothing, or to give no dinner. */
    private silentIn = -1
    private hungryIn = -1
    /** The farm that the player left for a new word, until the new one has hatched. */
    private left: Session | null = null
    /** There was a save that nobody can read. */
    private unreadable = false
    /** The browser keeps nothing. */
    private forgetful = false
    private wantsMenu: 'about' | 'book' | null = null
    /** The picture of the first touch, for a browser that keeps nothing. */
    private firstPrint: Print | null = null
    /** The month in which the player wanted all four choices on the first day. */
    private allIn = -1
    private effort: (typeof INTENSITIES)[number] = INTENSITIES[1]
    private body = ''
    private seated = ''
    /** The farm that a link holds. It is only shown: nothing here plays it or keeps it. */
    private visit: ReturnType<typeof visited>
    /** The word that the jar already has in it, from a link. */
    private heard = ''
    private readonly guide: Guide
    private readonly pocket = new Pocket()
    /** While a treat lies on the grass: the page that says how it goes. */
    private treat: { shows: (text: string) => void; gone: () => void } | null = null
    /** The last thing that each list of lines said, and when. */
    private readonly told = new Map<readonly string[], { key: string; text: string }>()
    /** What she says when the next month opens: a word about what just happened. */
    private aside: Aside | null = null

    constructor(
        content: Content,
        place: Place,
        panel: Panel,
        found: ReturnType<typeof restore>,
        visit: ReturnType<typeof visited>,
        guide: Guide,
    ) {
        this.content = content
        this.place = place
        this.panel = panel
        this.session = typeof found === 'string' ? null : found
        this.unreadable = found === 'unreadable'
        this.visit = visit
        this.guide = guide
        this.heard = wordInAddress()
        place.hands.bond = () => (this.session === null ? 0.5 : bondOf(monthView(this.session.state, this.content)))
    }

    async run(): Promise<never> {
        if (this.visit !== 'nothing') {
            await (this.visit === 'unreadable' ? this.deadLink() : this.meetGuest(this.visit))
            leaveVisit()
            this.visit = 'nothing'
            this.seated = ''
        }
        await this.meet()
        for (;;) {
            if (this.session === null) {
                await this.firstWord()
                continue
            }
            this.seat(this.session)
            const menu = this.wantsMenu
            if (menu !== null) {
                this.wantsMenu = null
                await (menu === 'book' ? this.book(this.session) : this.about(this.session))
                continue
            }
            const { state } = this.session
            const month = monthView(state, this.content)
            if (!month.alive) {
                await this.farewell(this.session)
                continue
            }
            const list = moves(state, this.content)
            const first = this.isFirstDay(this.session)
            if (this.guide.isAtPage(month, this.session.seed)) {
                await this.closeDay(this.session)
            } else if (first && this.guide.fresh('hand')) {
                await this.hand(this.session)
            } else if (list.some((move) => move.action.type === 'rest' && move.applicability.ok)) {
                await (first && this.allIn !== month.month
                    ? this.outing(this.session, list)
                    : this.plan(this.session, list))
            } else if (month.ledger.moment?.answer === 'none' && this.silentIn !== month.month) {
                await this.moment(this.session, list)
            } else if (!month.ledger.fed && this.hungryIn !== month.month) {
                await this.dinner(this.session, list)
            } else if (first) {
                await this.closeDay(this.session)
            } else {
                await this.turn(this.session, list)
            }
        }
    }

    // --- the state, shown -------------------------------------------------------------------------------------

    private keep(session: Session): void {
        this.session = session
        this.forgetful = !store(session)
    }

    private name(session: Session): string {
        return nameOf(session.state.creature.origin.keyword)
    }

    private bodyOf(month: MonthView): BodyState {
        const base = this.content.breeds.find((breed) => breed.id === month.breed)?.baseWeight ?? month.weight.value
        return {
            // In steps, because a new body takes a moment to make.
            age: Math.round(ageOf(month.age, month.lifespan) * 9) / 9,
            girth: Math.round(clamp((month.weight.value - base) / 28, -1, 1) * 3) / 3,
        }
    }

    /** Puts the right creature on the ranch, in the right shape and temper. */
    private seat(session: Session): Resident {
        const { place, panel } = this
        const month = monthView(session.state, this.content)
        const who = `${String(month.generation)}/${month.keyword}`
        const body = this.bodyOf(month)
        const shape = `${String(body.age)}/${String(body.girth)}`
        let { hero } = place
        if (!hero || this.seated !== who) {
            const family = familyOf(session, this.content)
            place.grow(growthOf(session))
            place.setElders(family.coaches.map((coach) => coach.looks))
            hero = place.setHero(family.now, body)
            panel.wear(family.now)
            this.seated = who
            this.body = shape
        } else if (this.body !== shape) {
            place.age(hero, body)
            this.body = shape
        }
        place.feel(hero, feelingOf(month, hero.looks.temperament.bold))
        const total = session.state.creature.origin.lifespanMonths
        const mine = session !== this.visit
        const first = mine && this.isFirstDay(session)
        // The lessons of a month are on the page that opens it, and not on the ones that follow.
        const greeted = this.aside?.hello === true
        const now =
            mine && !greeted && month.ledger.regimen === 'none' ? this.guide.due('month', this.facts(session)) : null
        /** What the bar tells grows with the lessons, so a new player does not meet all of it at once. */
        const told = (...lessons: LessonId[]): boolean => !mine || this.guide.told(lessons, now)
        panel.news = hasNews()
        panel.who(
            {
                name: this.name(session),
                line: first
                    ? 'Your first day together'
                    : told('meet', 'ring')
                      ? `${month.breedName}, rank ${month.rank}`
                      : month.breedName,
                coins: told('ring', 'coins') ? month.money : null,
                ticks: told('life'),
                lived: month.age,
                left: month.lifespan,
                lost: Math.max(0, total - month.age - month.lifespan),
            },
            session === this.visit
                ? {}
                : {
                      ...(!first && (!this.guide.fresh('day') || this.guide.pages().written.length > 0)
                          ? {
                                Book: () => {
                                    this.menu('book')
                                },
                            }
                          : {}),
                      About: () => {
                          this.menu('about')
                      },
                  },
        )
        return hero
    }

    // --- the rancher -----------------------------------------------------------------------------------------

    /** The gate for somebody new, and a word of welcome for anybody else. */
    private async meet(): Promise<void> {
        const { guide, session, place } = this
        if (!guide.isNew) {
            guide.skipDay(session === null ? null : monthView(session.state, this.content))
        }
        if (session === null) {
            if (this.unreadable) {
                guide.knowAll()
            } else if (guide.isNew) {
                await this.gate()
            }
            return
        }
        if (guide.isNew) {
            guide.knowAll()
            this.aside = { line: lead.met, blanks: {}, month: session.state.month }
        } else if (!guide.quiet && session.actions.length > 0) {
            this.aside = { line: place.rng.pick(lead.back), blanks: {}, month: session.state.month, hello: true }
        }
    }

    private async gate(): Promise<void> {
        const { place, panel, guide } = this
        const { gate } = place.hollow.places
        panel.who(null)
        place.setSky({ monthOfYear: 0, hour: 17.6, weather: 'clear' }, 0)
        place.mood('day')
        if (place.lead) {
            place.put(place.lead, gate.x + 0.35, gate.z - 0.6, 0.25)
            place.lead.boredS = Infinity
        }
        place.look('gate', true)
        for (const [i, line] of lead.gate.entries()) {
            void this.lookUp()
            const last = i === lead.gate.length - 1
            const knows = await panel.ask<boolean>((pick) => [
                this.spoken(line, {}),
                h(
                    'div',
                    { class: 'trio' },
                    h(
                        'button',
                        {
                            class: 'main',
                            onclick: () => {
                                pick(false)
                            },
                        },
                        last ? 'To the jar' : `Hello, ${lead.name}`,
                    ),
                    i === 0 &&
                        h(
                            'button',
                            {
                                class: 'quiet',
                                onclick: () => {
                                    pick(true)
                                },
                            },
                            'I know the way',
                        ),
                ),
            ])
            if (knows === true) {
                guide.quiet = true
                break
            }
        }
        guide.begin()
    }

    /** The camera has to arrive before she can look at it. */
    private async lookUp(): Promise<void> {
        const { place } = this
        await place.wait(0.1)
        place.lead?.creature.lookAt(place.stage.camera.position)
    }

    /** A line of hers on the page. She says it as soon as the page shows it. */
    private spoken(line: Line, blanks: Blanks, id = ''): Node {
        const { place, panel } = this
        const text = fill(line.says, blanks)
        queueMicrotask(() => {
            panel.talk(place.speak(text, line.act))
        })
        return h(
            'div',
            { class: 'spoken', 'data-face': line.face, 'data-lesson': id },
            h('b', {}, lead.name),
            h('p', {}, text),
        )
    }

    /** What there is to explain on this page, if anything. `given` is for when the player has answered it. */
    private lesson(panel: PanelId, facts: Facts): Lesson {
        const { guide } = this
        const id = guide.due(panel, facts)
        return {
            id,
            node: () => (id === null ? null : this.spoken(lead.lessons[id], { NAME: nameOf(facts.month.keyword) }, id)),
            given: () => {
                if (id !== null) {
                    guide.note(id)
                }
            },
        }
    }

    // --- the first day ----------------------------------------------------------------------------------------

    /**
     * The first month of the first creature, for a player whom she is teaching. It has no numbers and no work, and the
     * farm knows nothing about it: each choice is one that any month has.
     */
    private isFirstDay({ seed, state }: Session): boolean {
        const month = monthView(state, this.content)
        return this.guide.isAtPage(month, seed) || (isFirstMonth(month) && this.guide.fresh('day'))
    }

    /** The first touch. The page waits until the creature has given in, or until the player goes on. */
    private async hand(session: Session): Promise<void> {
        const { place, panel, guide } = this
        const hero = this.seat(session)
        const name = this.name(session)
        const { creature, looks } = hero
        hero.boredS = Infinity
        place.look('face')
        creature.lookAt(place.stage.camera.position)
        const says = h('p', { class: 'said', role: 'status' })
        let open = true
        const picked = await panel.ask<true>((pick) => {
            const on = h('button', { class: 'quiet' }, 'Later')
            on.addEventListener('click', () => {
                pick(true)
            })
            const help = h('button', { class: 'quiet' }, 'Do it for me')
            help.addEventListener('click', () => {
                place.hands.offer(hero)
            })
            const given = async (): Promise<void> => {
                await place.waitFor(() => {
                    panel.point(open && !creature.touched.patted ? place.hands.faceOnPage(hero) : null)
                    return !open || creature.touched.bliss > 0.92
                }, Infinity)
                panel.point(null)
                if (!open) {
                    return
                }
                guide.noteRemark('hand')
                place.audio.play('twinkle')
                says.textContent = fill(lead.day.handed[handedOf(looks.temperament)], { NAME: name })
                on.className = 'main wide'
                on.textContent = `Show ${name} the ranch`
                if (document.activeElement === help) {
                    on.focus()
                }
                help.remove()
                this.firstPrint = await this.snap(session, FIRST_DAY)
            }
            void given()
            return [this.spoken(lead.day.hand, {}), says, h('div', { class: 'trio' }, help, on)]
        })
        open = false
        creature.lookAt(null)
        if (picked !== null) {
            guide.noteRemark('hand')
        }
    }

    /** Where to go on the first day. Work, rest, and the ring are behind one button. */
    private async outing(session: Session, list: readonly Move[]): Promise<void> {
        const { place, panel, content } = this
        const month = monthView(session.state, content)
        if (place.hero?.boredS === Infinity) {
            this.dayBreak(month)
            place.hero.boredS = 2
        }
        place.look('home')
        place.standBy(true)
        const { pastimes } = pastimesView(session.state, content)
        const picked = await panel.ask<Move | 'all'>((pick) => [
            this.spoken(lead.day.outing, {}),
            h(
                'ul',
                { class: 'list' },
                ...ofType(list, 'play')
                    .filter((move) => move.applicability.ok)
                    .map((move) =>
                        h(
                            'li',
                            {},
                            h(
                                'button',
                                {
                                    class: 'wide',
                                    onclick: () => {
                                        pick(move)
                                    },
                                },
                                pastimes.find(({ pastime }) => pastime === move.action.pastime)?.name ?? '',
                            ),
                        ),
                    ),
            ),
            h(
                'button',
                {
                    class: 'quiet wide',
                    onclick: () => {
                        pick('all')
                    },
                },
                'Something else',
            ),
        ])
        if (picked === 'all') {
            this.allIn = month.month
        } else if (picked !== null) {
            await this.perform(session, picked)
        }
    }

    /** The page of the first day, and a good place to stop. The night comes when the player stays. */
    private async closeDay(session: Session): Promise<void> {
        const { place, panel, content, guide } = this
        const { hero } = place
        const name = this.name(session)
        const mine = (): Print | undefined =>
            prints().find((print) => print.name === name && print.line === FIRST_DAY) ??
            (this.firstPrint?.name === name ? this.firstPrint : undefined)
        /** Somebody who left at the page finds it open, and a word of welcome above it. */
        const wasOpen = guide.isAtPage(monthView(session.state, content), session.seed)
        const welcome = wasOpen && this.aside?.hello === true ? this.aside.line : null
        this.aside = null
        if (hero) {
            hero.boredS = Infinity
        }
        if (welcome === null) {
            place.setSky({ hour: 19.4 }, 2.5)
            place.mood('evening')
            place.look('beast')
        } else {
            // It waits in the yard for whoever comes back.
            this.dayBreak(monthView(session.state, content))
            if (hero) {
                const { meadow } = place.hollow.places
                place.put(hero, meadow.x, meadow.z, 0)
                place.look('beast', true)
                hero.creature.lookAt(place.stage.camera.position)
                hero.creature.act('greet')
            }
        }
        if (!mine()) {
            this.firstPrint = await this.snap(session, FIRST_DAY)
        }
        if (hero && welcome === null) {
            hero.keeps = RESTING
        }
        guide.closeDay(session.seed)
        const lines = firstDay(session, content, true)
        for (;;) {
            // oxlint-disable-next-line no-await-in-loop -- the page is there again after the link
            const picked = await panel.ask<'stay' | 'send'>((pick) => [
                this.spoken(welcome ?? lead.day.page, { NAME: name }),
                diaryPage('Page one', lines, mine()),
                h(
                    'div',
                    { class: 'trio' },
                    h(
                        'button',
                        {
                            class: 'main',
                            onclick: () => {
                                pick('stay')
                            },
                        },
                        'Stay for next month',
                    ),
                    canSend() &&
                        h(
                            'button',
                            {
                                onclick: () => {
                                    pick('send')
                                },
                            },
                            `Send ${name} to a friend`,
                        ),
                ),
            ])
            if (picked === 'send') {
                // oxlint-disable-next-line no-await-in-loop -- the same
                await this.send(session)
                continue
            }
            if (hero) {
                hero.keeps = null
                hero.creature.lookAt(null)
            }
            if (picked === 'stay') {
                await this.turn(session, moves(session.state, content))
            }
            return
        }
    }

    /** The first goodbye. She sits down too, and says what she remembers of it. Answers whether to go on. */
    private async sitWith(session: Session, name: string, won: string): Promise<boolean> {
        const { place, panel, content, guide } = this
        const { sit, memories, word, jar, title } = lead.goodbye
        const character = characterView(session.state, content)
        const habit = character.habits.toSorted((a, b) => b.strength - a.strength)[0]
        const known = habit && habit.strength > 0 ? part(cast.habits, habit.habit).known : ''
        const habitual = known === '' ? memories.plain : memories.habit
        const memory = won === '' ? (character.loves ? memories.loves : habitual) : memories.won
        const blanks = { NAME: name, MEET: won, FOOD: character.loves?.name ?? '', HABIT: known, WORD: name }
        place.standBy(true)
        for (const line of [sit, memory, word]) {
            // One line, one tap. The creature is in the picture the whole time.
            // oxlint-disable-next-line no-await-in-loop -- they follow one another
            const on = await panel.ask<true>((pick) => [
                this.spoken(line, blanks),
                h(
                    'button',
                    {
                        class: 'wide',
                        onclick: () => {
                            pick(true)
                        },
                    },
                    'Sit a while',
                ),
            ])
            if (on === null) {
                return false
            }
        }
        const named = await panel.ask<string>((pick) => {
            const input = h('input', { 'aria-label': 'A name for the book' })
            input.placeholder = 'Book'
            input.maxLength = 40
            const form = h('form', {}, input, h('button', { class: 'main', type: 'submit' }, 'Call it that'))
            form.addEventListener('submit', (event) => {
                event.preventDefault()
                pick(input.value.trim())
            })
            return [this.spoken(title, blanks), form]
        })
        if (named === null) {
            return false
        }
        if (named !== '') {
            nameBook(named)
        }
        guide.noteRemark('goodbye')
        this.aside = null
        const ready = await panel.ask<true>((pick) => [
            this.spoken(jar, blanks),
            h(
                'button',
                {
                    class: 'wide',
                    onclick: () => {
                        pick(true)
                    },
                },
                'When you are ready',
            ),
        ])
        return ready !== null
    }

    /** She says it there and then, once in all. A tap goes on. */
    private async mention(remark: keyof typeof lead.remarks, blanks: Blanks): Promise<void> {
        const { guide, place, panel } = this
        if (!guide.fresh(remark)) {
            return
        }
        guide.noteRemark(remark)
        place.standBy(true)
        panel.say('', this.spoken(lead.remarks[remark], blanks))
        await place.wait(4.5)
    }

    private remember(remark: keyof typeof lead.remarks, blanks: Blanks): void {
        if (this.guide.fresh(remark)) {
            this.aside = { line: lead.remarks[remark], blanks, remark, month: this.session?.state.month ?? 0 }
        }
    }

    private facts(session: Session): Facts {
        const { content } = this
        const month = monthView(session.state, content)
        const mine = calendarView(session.state, content).meets.filter(
            (meet) => meet.ranked && meet.rank === month.rank,
        )
        const open = ofType(moves(session.state, content), 'enter_tournament').filter((move) => move.applicability.ok)
        return {
            month,
            meet: open.some((move) => mine.some((meet) => meet.tournament === move.action.tournament)),
            fee: mine.some((meet) => meet.fee > 0),
        }
    }

    private async book(session: Session): Promise<void> {
        const { panel, guide, content } = this
        for (;;) {
            const picked = await panel.ask<'back' | 'quiet'>(
                (pick) => bookPage(session, content, guide, bookTitle(), pick),
                true,
            )
            if (picked !== 'quiet') {
                return
            }
            guide.quiet = !guide.quiet
        }
    }

    // --- a link -----------------------------------------------------------------------------------------------

    private async deadLink(): Promise<void> {
        this.place.look('jar', true)
        await this.panel.ask<true>((pick) => [
            h('h2', { class: 'title' }, 'This link leads nowhere.'),
            h(
                'p',
                { class: 'said' },
                'Part of it is missing, or it comes from an earlier version of the ranch. Ask your friend for a new one.',
            ),
            h(
                'button',
                {
                    class: 'main wide',
                    onclick: () => {
                        pick(true)
                    },
                },
                this.session === null ? 'Go to the jar' : `Back to ${this.name(this.session)}`,
            ),
        ])
    }

    /** A creature that somebody sent. Your own farm waits, and nothing here changes it. */
    private async meetGuest(guest: Session): Promise<void> {
        const { place, panel, content, session } = this
        const month = monthView(guest.state, content)
        const { temper } = characterView(guest.state, content)
        const name = this.name(guest)
        const { keyword } = month
        const hero = this.seat(guest)
        this.dayBreak(month)
        // It waits in the yard and looks at whoever opened the link.
        const { meadow } = place.hollow.places
        hero.boredS = Infinity
        place.put(hero, meadow.x, meadow.z, 0)
        place.look('beast', true)
        if (month.alive) {
            hero.creature.lookAt(place.stage.camera.position)
            hero.creature.act('greet')
        } else {
            hero.keeps = RESTING
        }
        const kind = `${article(month.breedName)}, ${temperWords(temper)}.`
        const life = month.alive
            ? `It is ${span(month.age)} old, and rank ${month.rank}.`
            : `It lived ${span(month.age)}, and reached rank ${month.rank}.`
        const said = [
            h('h2', { class: 'title' }, `Meet ${name}.`),
            h('p', { class: 'said' }, `${kind} ${life} A friend raised it, and sent you this link.`),
            h(
                'p',
                { class: 'note', style: 'margin-bottom:.8rem' },
                session === null
                    ? `It came from the word “${keyword}”. The same word brings you one like it, to raise your own way.`
                    : `It came from the word “${keyword}”. Say it to your jar one day, and one like it will come.`,
            ),
        ]
        const onward = session === null ? 'Raise your own' : `Back to ${this.name(session)}`
        for (;;) {
            place.look('beast')
            const picked = await panel.ask<'more' | 'done'>((pick) => [
                ...said,
                h(
                    'div',
                    { class: 'trio' },
                    h(
                        'button',
                        {
                            class: 'main',
                            onclick: () => {
                                pick('done')
                            },
                        },
                        onward,
                    ),
                    h(
                        'button',
                        {
                            onclick: () => {
                                pick('more')
                            },
                        },
                        `About ${name}`,
                    ),
                ),
            ])
            if (picked !== 'more') {
                break
            }
            place.look('face')
            await panel.ask<true>(
                (pick) => [
                    h(
                        'div',
                        { class: 'head' },
                        h('h2', {}, name),
                        h(
                            'button',
                            {
                                class: 'main',
                                onclick: () => {
                                    pick(true)
                                },
                            },
                            'Back',
                        ),
                    ),
                    ...factsOf(guest, content),
                ],
                true,
            )
        }
        hero.keeps = null
        this.heard = session === null ? keyword : ''
    }

    /** The link to the farm as it is now. The page sends nothing: the player does. */
    private async send(session: Session): Promise<void> {
        const { panel } = this
        const name = this.name(session)
        const link = linkTo(session)
        await panel.ask<true>((pick) => {
            const field = h('input', { type: 'text', 'aria-label': 'The link' })
            field.value = link
            field.readOnly = true
            field.addEventListener('focus', () => {
                field.select()
            })
            const copy = h('button', { class: 'main' }, 'Copy the link')
            const copied = async (): Promise<void> => {
                try {
                    await navigator.clipboard.writeText(link)
                    copy.textContent = 'Copied'
                } catch {
                    // The browser does not allow it. The link is selected, so the player can.
                    field.focus()
                    copy.textContent = 'Copy it from above'
                }
            }
            copy.addEventListener('click', () => {
                void copied()
            })
            const share = h('button', {}, 'Share')
            share.addEventListener('click', () => {
                navigator.share({ title: `Meet ${name}`, url: link }).catch(nothing)
            })
            return [
                h(
                    'div',
                    { class: 'head' },
                    h('h2', {}, `Send ${name}`),
                    h(
                        'button',
                        {
                            class: 'quiet',
                            onclick: () => {
                                pick(true)
                            },
                        },
                        'Back',
                    ),
                ),
                h(
                    'p',
                    { class: 'said' },
                    `Whoever opens this link meets ${name}, with everything it has become. Nothing changes on your farm.`,
                ),
                // Not a form: Enter in a form with one field loads the page again.
                h('div', { style: 'display:flex' }, field),
                h('div', { class: 'trio' }, copy, 'share' in navigator && share),
                h(
                    'p',
                    { class: 'note', style: 'margin-top:.8rem' },
                    session.state.generation === 0
                        ? `The link holds the word “${session.keyword}” and everything the two of you did.`
                        : 'The link holds the whole farm: every word you said to the jar, and everything you did.',
                ),
            ]
        })
    }

    // --- a new word -------------------------------------------------------------------------------------------

    private async firstWord(): Promise<void> {
        const { place, panel, left } = this
        panel.who(null)
        place.look('jar', true)
        place.setSky({ monthOfYear: 0, hour: 20.4, weather: 'clear' }, 0)
        place.mood('hatch')
        const { jar } = place.hollow.places
        const helps = this.guide.fresh('jar')
        if (place.lead) {
            place.put(place.lead, jar.x + 1.9, jar.z + 0.35, -0.2)
            place.lead.boredS = Infinity
            place.lead.creature.lookAt(place.stage.camera.position)
        }
        // `false` is the way to the notice board. Any string is a word for the jar.
        const word = await panel.ask<string | false>((pick) => [
            helps && this.spoken(lead.remarks.jar, {}),
            h('h2', { class: 'title' }, 'Say a word to the jar.'),
            !helps &&
                h('p', { class: 'said' }, 'Any word. Something will answer to it, and it will be yours to raise.'),
            this.unreadable &&
                h(
                    'p',
                    { class: 'note', style: 'margin-bottom:.8rem' },
                    'There was a farm here that this version cannot read. A copy of it stays in this browser.',
                ),
            this.wordForm(this.heard, 'Say it', pick),
            left &&
                h(
                    'button',
                    {
                        class: 'quiet',
                        style: 'margin-top:.6rem',
                        onclick: () => {
                            pick('')
                        },
                    },
                    `Back to ${this.name(left)}`,
                ),
            // Somebody who has just come has no old ranch to compare with.
            !helps &&
                newsDoor('quiet', () => {
                    // The word waits in the jar until the player is back.
                    this.heard = document.querySelector<HTMLInputElement>('#sheet input')?.value ?? ''
                    pick(false)
                }),
        ])
        if (word === false) {
            await this.board()
            return
        }
        this.heard = ''
        if (word === null || word === '') {
            this.session = left
            this.left = null
            if (place.lead) {
                place.lead.boredS = 1
            }
            return
        }
        this.left = null
        this.unreadable = false
        if (helps) {
            this.guide.noteRemark('jar')
        }
        const session = startSession(drawSeed(), word, this.content)
        await this.hatch(session)
    }

    /** The jar listens while you type. */
    private wordForm(value: string, label: string, done: (word: string) => void, typed?: (word: string) => void): Node {
        const { place } = this
        const input = h('input', { type: 'text' })
        input.value = value
        input.maxLength = 40
        input.autocomplete = 'off'
        input.placeholder = SUGGESTIONS[this.place.rng.int(0, SUGGESTIONS.length - 1)]
        input.setAttribute('aria-label', 'A word')
        input.addEventListener('input', () => {
            const glow = clamp01(0.15 + input.value.length * 0.09)
            place.hollow.setJarGlow(glow)
            place.audio.unlock()
            place.audio.rumble(glow * 0.7)
            typed?.(canonicalKeyword(input.value))
        })
        const form = h('form', {}, input, label === '' ? null : h('button', { class: 'main', type: 'submit' }, label))
        form.addEventListener('submit', (event) => {
            event.preventDefault()
            place.audio.unlock()
            const word = canonicalKeyword(input.value)
            if (word !== '') {
                input.blur()
                done(word)
            }
        })
        return form
    }

    private async hatch(session: Session): Promise<void> {
        const { place, panel } = this
        const name = this.name(session)
        this.aside = null
        place.look('jar')
        place.mood('hatch')
        panel.say(`“${session.state.creature.origin.keyword}”`)
        for (let glow = 0.4; glow < 1.05; glow += 0.1) {
            place.hollow.setJarGlow(glow)
            place.audio.rumble(Math.min(1, glow))
            place.shake(glow * 0.05)
            await place.wait(0.22)
        }
        this.keep(session)
        const hero = this.seat(session)
        hero.boredS = Infinity
        const { jarMouth } = place.hollow
        const door = place.hollow.places.jar
        place.put(hero, door.x, door.z + 0.7, 0)
        place.audio.rumble(0)
        place.audio.play('burst')
        // It brings the morning with it.
        place.setSky({ hour: 7.6 }, 2.4)
        place.shake(0.35)
        hero.creature.lookAt(jarMouth)
        place.look('beast')
        await place.act(hero, 'startle')
        place.hollow.setJarGlow(0.1)
        place.lead?.creature.lookAt(hero.creature.root.position)
        await place.act(hero, 'shake')
        hero.creature.lookAt(place.stage.camera.position)
        place.look('face')
        hero.creature.act('greet')
        const month = monthView(session.state, this.content)
        const character = characterView(session.state, this.content)
        await panel.ask<true>((pick) => [
            h('h2', { class: 'title' }, name),
            h(
                'p',
                { class: 'said' },
                `${article(month.breedName)}, ${temperWords(character.temper)}. ${new Rng(month.keyword).pick(part(cast.breeds, month.breed).lines)}`,
            ),
            h(
                'button',
                {
                    class: 'main wide',
                    onclick: () => {
                        pick(true)
                    },
                },
                `Take ${name} home`,
            ),
        ])
        if (!this.isFirstDay(session)) {
            // The first creature of all has its picture taken under your hand.
            await this.snap(session, FIRST_DAY)
        }
        hero.creature.lookAt(null)
        hero.boredS = 1
        if (place.lead) {
            place.lead.boredS = 1
        }
        const before = lineageView(session).past.at(-1)
        if (before) {
            this.remember('next', { NAME: name, OTHER: nameOf(before.keyword) })
        }
        this.dayBreak(month)
    }

    private dayBreak(month: MonthView): void {
        const { place } = this
        const rng = new Rng(`${String(this.session?.seed)}/${String(month.month)}`)
        place.setSky(
            {
                monthOfYear: month.monthOfYear,
                hour: MORNING,
                weather: rng.pick(WEATHERS[Math.floor(month.monthOfYear / 3) % 4]),
            },
            2.5,
        )
        place.mood('day')
        place.look('home')
    }

    // --- a month ----------------------------------------------------------------------------------------------

    private async plan(session: Session, list: readonly Move[]): Promise<void> {
        const { place, panel, content } = this
        const month = monthView(session.state, content)
        const name = this.name(session)
        if (place.hero?.boredS === Infinity || place.sky.monthOfYear !== month.monthOfYear) {
            this.dayBreak(month)
        }
        if (place.hero) {
            place.hero.boredS = Math.min(place.hero.boredS, 2)
        }
        place.look('home')
        const open = ofType(list, 'enter_tournament').filter((move) => move.applicability.ok)
        const rankOf = (id: string): string => content.tournaments.find((meet) => meet.id === id)?.rank ?? ''
        /** Only a meet at its own rank can raise it. A lower one pays coins. */
        const today = open.filter((move) => rankOf(move.action.tournament) === month.rank)
        const rest = ofType(list, 'rest')[0]
        const facts = this.facts(session)
        /** She does not send anybody to work on a first day. */
        const isFirst = this.isFirstDay(session)
        const first = isFirst ? null : this.guide.due('month', facts)
        const urgent = first !== null && !this.guide.waits(first) && this.aside?.hello !== true
        if (this.aside !== null && month.month - this.aside.month > 2) {
            this.aside = null
        }
        if (!urgent && this.aside === null && this.guide.pages().written.length > 1) {
            this.remember('book', {})
        }
        const chat = this.guide.chat
        if (first === null && this.aside === null && chat !== null && month.month > 4 && month.month % 3 === 0) {
            this.aside = { line: lead.chat[chat], blanks: {}, chat, month: month.month }
        }
        const hard = today.every((move) =>
            hopeless(month, content.tournaments.find((meet) => meet.id === move.action.tournament)?.opponents ?? []),
        )
        let opening = true
        let page: 'home' | 'work' | 'play' | 'meet' = 'home'
        for (;;) {
            const here: 'home' | 'work' | 'play' | 'meet' = page
            const lesson: Lesson =
                here === 'home' && isFirst
                    ? UNTAUGHT
                    : this.lesson(here === 'home' ? 'month' : here === 'meet' ? 'meets' : here, facts)
            const news: Aside | null = here === 'home' && !urgent ? this.aside : null
            if (news || lesson.id !== null) {
                place.standBy(opening)
                opening = false
            }
            const picked: Move | 'home' | 'work' | 'play' | 'meet' | null = await panel.ask((pick) => {
                const back = (title: string): Node =>
                    h(
                        'div',
                        { class: 'head' },
                        h('h2', {}, title),
                        h(
                            'button',
                            {
                                class: 'quiet',
                                onclick: () => {
                                    pick('home')
                                },
                            },
                            'Back',
                        ),
                    )
                const go = (move: Move, ...label: (Node | string)[]): Node =>
                    h(
                        'button',
                        {
                            disabled: !move.applicability.ok,
                            onclick: () => {
                                pick(move)
                            },
                        },
                        ...label,
                    )
                if (here === 'work') {
                    return [lesson.node(), back('Work'), this.workList(session, list, pick)]
                }
                if (here === 'play') {
                    return [lesson.node(), back('Time together'), this.playList(session, list, go)]
                }
                if (here === 'meet') {
                    return [lesson.node(), back('The ring'), this.meetList(session, list, go)]
                }
                const next = calendarView(session.state, content)
                    .meets.filter((meet) => meet.ranked && meet.rank === month.rank && meet.monthsUntil > 0)
                    .toSorted((a, b) => a.monthsUntil - b.monthsUntil)[0]
                const wait = next
                    ? next.monthsUntil === 1
                        ? 'A meet next month'
                        : `A meet in ${String(next.monthsUntil)} months`
                    : 'Nothing near'
                const point: LessonId | null = news ? null : lesson.id
                const needsRest: boolean = point === 'danger' || point === 'tired' || this.needsRest(session)
                const thanks = h('p', { class: 'said', role: 'status' })
                return [
                    news ? this.spoken(news.line, { NAME: name, ...news.blanks }, news.remark) : lesson.node(),
                    h(
                        'div',
                        { class: 'head' },
                        h('h2', {}, monthName(month.monthOfYear)),
                        this.treatButton(session, thanks),
                        this.pictureButton(session),
                    ),
                    thanks,
                    meters(month, (which) => this.guide.shows(which, point)),
                    h(
                        'div',
                        { class: 'grid' },
                        h(
                            'button',
                            {
                                class: point === 'work' ? 'main' : '',
                                onclick: () => {
                                    pick('work')
                                },
                            },
                            h('b', {}, 'Work'),
                            h('small', {}, 'Get stronger, get tired'),
                        ),
                        h(
                            'button',
                            {
                                class: point === 'low' ? 'main' : '',
                                onclick: () => {
                                    pick('play')
                                },
                            },
                            h('b', {}, 'Play'),
                            h('small', {}, 'Time together'),
                        ),
                        h(
                            'button',
                            {
                                class: needsRest ? 'main' : '',
                                onclick: () => {
                                    if (rest) {
                                        pick(rest)
                                    }
                                },
                            },
                            h('b', {}, 'Rest'),
                            h('small', {}, `Let ${name} be`),
                        ),
                        h(
                            'button',
                            {
                                class: today.length > 0 && !hard && !needsRest && first !== 'work' ? 'main' : '',
                                onclick: () => {
                                    pick('meet')
                                },
                            },
                            h('b', {}, 'Compete'),
                            h(
                                'small',
                                {},
                                today.length > 0
                                    ? hard
                                        ? 'A meet today, a hard one'
                                        : 'A meet today!'
                                    : open[0]
                                      ? `Rank ${rankOf(open[0].action.tournament)} today, for coins`
                                      : wait,
                            ),
                        ),
                    ),
                ]
            })
            if (picked === null) {
                return
            }
            if (news) {
                this.aside = null
                if (news.remark) {
                    this.guide.noteRemark(news.remark)
                }
                if (news.chat !== undefined) {
                    this.guide.noteChat(news.chat)
                }
            } else {
                lesson.given()
            }
            if (typeof picked === 'string') {
                page = picked
                continue
            }
            await this.perform(session, picked)
            return
        }
    }

    /** How hard, once for the page, and then what. The choice stays for the next month. */
    private workList(session: Session, list: readonly Move[], pick: (move: Move) => void): Node {
        const train = ofType(list, 'train')
        const page = h('div')
        const draw = (): void => {
            const hard = this.effort
            page.replaceChildren(
                h(
                    'div',
                    { class: 'trio', style: 'margin:0 0 .7rem' },
                    ...INTENSITIES.map((intensity) => {
                        const button = h('button', {}, part(cast.intensities, intensity))
                        button.setAttribute('aria-pressed', String(intensity === hard))
                        button.addEventListener('click', () => {
                            this.effort = intensity
                            draw()
                        })
                        return button
                    }),
                ),
                h(
                    'div',
                    { class: 'grid' },
                    ...this.content.drills.map((drill) => {
                        const gains = Object.entries(drill.gains)
                            .filter(([, gain]) => gain > 2)
                            .toSorted((a, b) => b[1] - a[1])
                            .map(([stat], i) => {
                                const name = part(cast.stats, stat)
                                return `${i === 0 ? name : name.toLowerCase()} ${part(cast.uses, stat)}`
                            })
                        const move = train.find(({ action }) => action.drill === drill.id && action.intensity === hard)
                        return h(
                            'button',
                            {
                                disabled: move?.applicability.ok !== true,
                                onclick: () => {
                                    if (move) {
                                        pick(move)
                                    }
                                },
                            },
                            drill.name,
                            move && this.costsLife(session, move)
                                ? h('small', { class: 'bad' }, 'Too much now. It would cost some of its life')
                                : h('small', {}, gains.join(', ')),
                        )
                    }),
                ),
            )
        }
        draw()
        return page
    }

    /** Whether it would live shorter after this than after a month of rest. It plays both and keeps neither. */
    private costsLife(session: Session, move: Move): boolean {
        return (
            this.lifeAfter(session, move) <
            this.lifeAfter(session, ofType(moves(session.state, this.content), 'rest')[0])
        )
    }

    /** Whether the month costs more of its life without a rest. */
    private needsRest(session: Session): boolean {
        const rest = ofType(moves(session.state, this.content), 'rest')[0]
        return this.lifeAfter(session, undefined) < this.lifeAfter(session, rest)
    }

    /** The months that it has left at the end of this one. */
    private lifeAfter(session: Session, move: Move | undefined): number {
        const next = move ? dispatch(session, move.action) : session
        const end = ofType(moves(next.state, this.content), 'advance_month')[0]
        return monthView((end ? dispatch(next, end.action) : next).state, this.content).lifespan
    }

    private playList(
        session: Session,
        list: readonly Move[],
        go: (move: Move, ...label: (Node | string)[]) => Node,
    ): Node {
        const { pastimes } = pastimesView(session.state, this.content)
        return h(
            'ul',
            { class: 'list' },
            ...ofType(list, 'play').map((move) => {
                const view = pastimes.find((pastime) => pastime.pastime === move.action.pastime)
                if (view?.open !== true) {
                    return null
                }
                const good = [
                    [view.fatigue < -20, 'restful'],
                    [view.stress < -25, 'calming'],
                    [view.spirits > 12, 'good fun'],
                    [view.bond > 3, 'brings you closer'],
                    [view.weight < -1, 'slimming'],
                    [
                        view.gain !== null,
                        view.gain ? `${part(cast.stats, view.gain.id)} ${String(view.gain.value)}` : '',
                    ],
                ] as const
                const says = good.filter(([is]) => is).map(([, word]) => word)
                const button = go(move, view.name, h('small', {}, says.join(', ')))
                if (button instanceof HTMLElement) {
                    button.classList.add('wide')
                }
                return h('li', {}, button)
            }),
        )
    }

    private meetList(
        session: Session,
        list: readonly Move[],
        go: (move: Move, ...label: (Node | string)[]) => Node,
    ): Node {
        const { content } = this
        const entries = ofType(list, 'enter_tournament')
        const month = monthView(session.state, content)
        const { meets } = calendarView(session.state, content)
        const { lead: strongest } = cornerView(session.state, content)
        return h(
            'ul',
            { class: 'list' },
            ...meets
                .filter((meet) => meet.ranked && (meet.rank === month.rank || meet.monthsUntil === 0))
                .toSorted((a, b) => a.monthsUntil - b.monthsUntil)
                .slice(0, 4)
                .map((meet) => {
                    const mine = entries.filter((move) => move.action.tournament === meet.tournament)
                    const open = mine.some((move) => move.applicability.ok)
                    const rivals = content.tournaments.find((t) => t.id === meet.tournament)?.opponents ?? []
                    const when = open
                        ? 'today'
                        : meet.monthsUntil === 0 && mine[0]
                          ? refusal(mine[0])
                          : meet.monthsUntil === 1
                            ? 'next month'
                            : `in ${String(meet.monthsUntil)} months`
                    return h(
                        'li',
                        {},
                        h('h3', {}, meet.name),
                        h(
                            'p',
                            { class: 'note' },
                            `Rank ${meet.rank}, ${when}. Costs ${String(meet.fee)}, pays ${String(meet.prize)}.`,
                        ),
                        open &&
                            h(
                                'p',
                                { class: 'note' },
                                `Against ${rivals.map((r) => `${r.name}, who likes to ${part(cast.classes, r.stance).name.toLowerCase()}`).join(', and ')}.`,
                            ),
                        open &&
                            h(
                                'p',
                                { class: 'note', style: 'margin-bottom:.5rem' },
                                chances(month, rivals, nameOf(month.keyword)),
                            ),
                        open && mine[0]
                            ? go(
                                  mine.find(({ action }) => action.stance === strongest) ?? mine[0],
                                  meet.fee === 0 ? 'Enter' : `Enter, for ${String(meet.fee)} coins`,
                              )
                            : null,
                    )
                }),
        )
    }

    /** One each month. The farm does not know about it. `thanks` says how it went. */
    private treatButton(session: Session, thanks: HTMLElement): Node | null {
        const { place, pocket } = this
        const { month, creature } = session.state
        const { keyword } = creature.origin
        const when = `${keyword}/${String(month)}`
        if (!this.hasBook() || (!pocket.has(when) && this.treat === null)) {
            return null
        }
        // It stays a button that can hold the focus. Only a full pocket answers.
        const button = h('button', { class: 'small', type: 'button' }, 'Treat')
        const shows = (text: string): void => {
            button.textContent = text
            button.setAttribute('aria-disabled', String(text !== 'Treat'))
        }
        const page = {
            shows,
            gone: (): void => {
                pocket.take(when)
                shows('All gone')
                thanks.textContent = say(this.line(session, cast.treated), nameOf(keyword))
            },
        }
        const give = async (): Promise<void> => {
            if (this.treat !== null || !pocket.has(when)) {
                return
            }
            this.treat = page
            shows('Here!')
            // The page may be another one by the time that it is eaten.
            const eaten = await place.treat(() => {
                this.treat?.gone()
            })
            if (eaten) {
                this.remember('treat', {})
            } else {
                this.treat.shows('Treat')
            }
            this.treat = null
        }
        if (this.treat !== null) {
            this.treat = page
            shows(pocket.has(when) ? 'Here!' : 'All gone')
        }
        button.addEventListener('click', () => {
            void give()
        })
        return button
    }

    /** The first lines of the rancher come alone. After page one the book is open, and so is the pocket. */
    private hasBook(): boolean {
        return !this.guide.fresh('day') || this.guide.pages().written.length >= 2
    }

    private pictureButton(session: Session): Node | null {
        if (!this.hasBook()) {
            return null
        }
        const { monthOfYear, age } = monthView(session.state, this.content)
        const button = h('button', { class: 'small', type: 'button' }, 'Picture')
        button.addEventListener('click', () => {
            void this.snap(session, `${monthName(monthOfYear)}, ${span(age)} old`)
        })
        return button
    }

    private async perform(session: Session, move: Move): Promise<void> {
        const { place, panel, content } = this
        if (move.action.type === 'enter_tournament') {
            await this.compete(session, move.action)
            return
        }
        const { action } = move
        const next = dispatch(session, action)
        if (next === session) {
            return
        }
        const name = this.name(session)
        const hero = this.seat(session)
        const before = monthView(session.state, content)
        const after = monthView(next.state, content)
        hero.boredS = Infinity
        hero.path = []
        this.keep(next)
        place.audio.play('confirm')

        const usual = doingOf(action)
        const doing = usual.ice && before.monthOfYear >= ICE ? { ...usual, ...usual.ice } : usual
        const known = new Set(kitView(session.state, content).known.map(({ technique }) => technique))
        const learned = kitView(next.state, content).known.filter(({ technique }) => !known.has(technique))
        const line = say(this.line(session, doing.lines), name)
        panel.say(say(this.line(session, cast.going), name))
        place.setSky({ hour: doing.hour ?? 11 }, 2.5)
        place.near(hero, doing.place)
        place.lookAtWork(doing.place, true)
        await place.go(hero, doing.place, 1.6)
        await place.cheat(hero)
        place.toy(hero, doing.toy ?? null)
        const again = place.act(hero, doing.act)
        panel.say(
            line,
            this.chips(session, [
                ...learned.map((one) => ({
                    text: `Learned ${one.name}, to ${part(cast.classes, one.class).name.toLowerCase()} with`,
                    good: true,
                })),
                ...changes(before, after),
            ]),
        )
        place.audio.play('reward')
        await again
        await place.wait(0.6)
        this.seat(next)
        if (after.ledger.moment === null) {
            place.setSky({ hour: 18.2 }, 2)
        }
    }

    /** What a choice did, in numbers. The first day has none. */
    private chips(session: Session, list: ReturnType<typeof changes>): Node | null {
        return this.isFirstDay(session) ? null : chips(list)
    }

    /** The same line for the same month, however often it is shown. */
    private line(session: Session, lines: readonly string[]): string {
        return this.unlikeLast(lines, `${String(session.seed)}/line/${String(session.actions.length)}`)
    }

    /** One of these, and not the one that it said the last time. The same key always says the same. */
    private unlikeLast(lines: readonly string[], key: string): string {
        const last = this.told.get(lines)
        if (last?.key === key) {
            return last.text
        }
        const fresh = lines.filter((line) => line !== last?.text)
        const text = new Rng(key).pick(fresh.length > 0 ? fresh : lines)
        this.told.set(lines, { key, text })
        return text
    }

    /** A print for the book, with the rancher in it or without her. A browser that cannot make one goes on without. */
    private async snap(session: Session, line: string, together = false): Promise<Print | null> {
        const { place, panel } = this
        const { hero } = place
        if (!hero) {
            return null
        }
        try {
            const name = this.name(session)
            const { url } = await takeSnapshot(place.stage, {
                title: name,
                line,
                focus: hero.creature.face,
                tallM: hero.creature.heightM * 1.7 + (together ? 1.4 : 0.35),
                hide: together ? null : (place.lead?.creature.root ?? null),
            })
            const print = { url, name, line }
            keepPrint(print)
            place.audio.play('open')
            panel.showPrint(url)
            return print
        } catch {
            // There is no picture this time.
            return null
        }
    }

    /** Nothing is written until the last bell: the calls are part of the entry. */
    private async compete(session: Session, entry: MoveOf<'enter_tournament'>['action']): Promise<void> {
        const { place, panel, content } = this
        const name = this.name(session)
        const hero = this.seat(session)
        const before = monthView(session.state, content)
        const meet = meetView(session.state, entry, content)
        const corner = cornerView(session.state, content)
        const facts = this.facts(session)
        hero.boredS = Infinity
        hero.path = []
        place.audio.play('confirm')
        place.hollow.setFair(true)
        place.setSky({ hour: 13 }, 1)
        place.mood('fair')
        // Out of the yard, past the camera, and through the gate.
        const { gate } = place.hollow.places
        place.put(hero, gate.x + 1.2, gate.z - 5.5, gate.heading)
        place.look('beast', true)
        panel.say(say(this.line(session, cast.walk), name, '', meet.name))
        void place.goTo(hero, gate.x, gate.z + 1, 1.3)
        await place.wait(2.8)
        panel.curtain(meet.name)
        await place.wait(1.1)
        const calls = await showMeet({
            place,
            panel,
            content,
            name,
            heed: corner.heed / corner.scale,
            meets: session.actions.filter((action) => action.type === 'enter_tournament').length,
            tell: (made) => meetView(session.state, withCalls(entry, made), content),
            ask: async (build) => {
                for (;;) {
                    const lesson = this.lesson('call', facts)
                    const call = await panel.ask<Parameters<Parameters<typeof build>[0]>[0]>((pick) => [
                        lesson.node(),
                        ...build(pick),
                    ])
                    if (call !== null) {
                        lesson.given()
                        return call
                    }
                    // The menu waits until the meet is over.
                }
            },
        })
        const next = dispatch(session, withCalls(entry, calls))
        const after = monthView(next.state, content)
        this.keep(next)
        const { result } = after.ledger
        let line = result?.won === true ? `${name} wins ${meet.name}!` : `${name} is out. It was a good walk, anyway.`
        const lost = meetView(session.state, withCalls(entry, calls), content).battles.at(-1)
        const beaten = content.tournaments
            .find((one) => one.id === entry.tournament)
            ?.opponents.find((one) => one.id === lost?.opponent)
        if (result?.won !== true && beaten) {
            line += ` ${outdone(before, beaten)}`
        }
        if (after.rank !== before.rank) {
            line += ` ${name} is now rank ${after.rank}.`
        }
        if (result?.won === true) {
            place.audio.play('fanfare')
        }
        panel.say(line, chips(changes(before, after)))
        // It has the ring to itself, and it looks at you.
        place.setRival(null)
        const { ring } = place.hollow.places
        place.put(hero, ring.x, ring.z, ring.heading + RING_TURN)
        place.present(hero)
        place.feel(hero, result?.won === true ? { joy: 1, anger: 0 } : { sad: 0.8, joy: 0 })
        hero.creature.act(result?.won === true ? 'proud' : 'sulk')
        await place.wait(1.4)
        if (result?.won === true && after.rank !== before.rank) {
            // It has held its head up long enough, and now one can see that it is happy.
            hero.creature.stop()
            place.feel(hero, { joy: 1 })
            await place.wait(0.6)
            await this.snap(next, `Won ${meet.name}`)
        }
        await place.wait(2)
        panel.curtain('')
        await place.wait(0.6)
        hero.creature.lookAt(null)
        place.hollow.setFair(false)
        place.grow(growthOf(next))
        place.put(hero, gate.x, gate.z - 1.5, Math.PI)
        place.setSky({ hour: 18 }, 0)
        place.mood('evening')
        place.look('beast', true)
        panel.curtain(null)
        this.seat(next)
        await this.mention(result?.won === true ? 'won' : 'lost', { MEET: meet.name })
    }

    private async moment(session: Session, list: readonly Move[]): Promise<void> {
        const { place, panel, content } = this
        const month = monthView(session.state, content)
        const { moment } = month.ledger
        const { hero } = place
        if (!moment || !hero) {
            return
        }
        const name = this.name(session)
        const habit = part(cast.habits, moment.habit)
        const character = characterView(session.state, content)
        const view = character.habits.find((candidate) => candidate.habit === moment.habit)
        const worn = character.praiseWorth * 2 < content.tuning.scale
        hero.boredS = Infinity
        place.setSky({ hour: 16.5 }, 2)
        place.tidy()
        const seen = this.unlikeLast(habit.seen, `${String(session.seed)}/seen/${String(month.month)}`)
        if (habit.place === 'lens') {
            // As close as it can get.
            place.look('home')
            await place.goTo(hero, 0.2, 5.4, 1.8)
            hero.creature.turnTo(0)
            await place.wait(0.4)
            place.look('face')
        } else {
            place.near(hero, habit.place)
            place.look('beast', true, habit.place)
            await place.go(hero, habit.place, 1.8)
        }
        panel.say(say(seen, name))
        await place.act(hero, habit.act)
        hero.keeps = habit.act === RESTING ? RESTING : null
        if (hero.keeps === null && habit.place !== 'lens') {
            place.turnToUs(hero)
        }
        hero.creature.lookAt(place.stage.camera.position)
        if (habit.toy) {
            place.toy(hero, habit.toy, true)
        }
        const first = this.isFirstDay(session)
        const lesson = this.lesson('moment', this.facts(session))
        if (lesson.id !== null) {
            place.standBy()
        }
        const picked = await panel.ask<Move | 'silence'>((pick) => {
            const answers = ofType(list, 'respond')
            const on = (answer: 'praise' | 'scold') => (): void => {
                const move = answers.find((candidate) => candidate.action.answer === answer)
                if (move) {
                    pick(move)
                }
            }
            return [
                lesson.node(),
                h('p', { class: 'said' }, say(seen, name)),
                !first &&
                    h(
                        'p',
                        { class: 'note', style: 'margin-bottom:.8rem' },
                        h('strong', {}, moment.name),
                        view && view.strength >= view.cap
                            ? `. ${name} has all of this one, so it ${trade(moment.habit, content)}.`
                            : `. Praise it often enough, and ${name} ${trade(moment.habit, content)}.`,
                        view ? bar(view.strength / view.cap) : '',
                    ),
                h(
                    'div',
                    { class: 'trio' },
                    h(
                        'button',
                        { class: worn ? '' : 'main', onclick: on('praise') },
                        'Praise',
                        !first && h('small', {}, worn ? 'worth less for now' : 'bond up'),
                    ),
                    h(
                        'button',
                        { onclick: on('scold') },
                        'Scold',
                        !first && h('small', {}, `bond −${String(character.scoldingCost)}`),
                    ),
                    h(
                        'button',
                        {
                            class: 'quiet',
                            onclick: () => {
                                pick('silence')
                            },
                        },
                        'Let it be',
                    ),
                ),
            ]
        })
        hero.keeps = null
        if (picked === null) {
            return
        }
        lesson.given()
        if (picked === 'silence') {
            this.silentIn = month.month
            hero.creature.lookAt(null)
            return
        }
        const next = dispatch(session, picked.action)
        const after = monthView(next.state, content)
        this.keep(next)
        const praised = picked.action.type === 'respond' && picked.action.answer === 'praise'
        const { warm, bold, stubborn } = hero.looks.temperament
        // It turns its back to sulk, and a close picture would lose it.
        place.look(praised ? 'face' : 'beast')
        panel.say(
            say(
                praised
                    ? worn
                        ? this.line(session, cast.worn)
                        : this.line(session, habit.praise)
                    : this.line(session, habit.scold),
                name,
            ),
            this.chips(session, changes(month, after)),
        )
        if (praised) {
            place.feel(hero, { joy: 1, sad: 0, anger: 0 })
            place.audio.play('twinkle')
            await place.act(hero, habit.thanks)
            await place.act(hero, warm > 0.1 ? 'nuzzle' : bold > 0 ? 'greet' : 'dance')
        } else {
            place.feel(hero, stubborn > 0.3 ? { anger: 0.9, joy: 0 } : { sad: 0.9, fear: bold < 0 ? 0.6 : 0, joy: 0 })
            await place.act(hero, stubborn > 0.3 ? 'sulk' : bold < 0 ? 'cower' : 'sulk')
        }
        await place.wait(0.9)
        hero.creature.lookAt(null)
        this.seat(next)
    }

    private async dinner(session: Session, list: readonly Move[]): Promise<void> {
        const { place, panel, content } = this
        const { hero } = place
        if (!hero) {
            return
        }
        const name = this.name(session)
        const month = monthView(session.state, content)
        const character = characterView(session.state, content)
        hero.boredS = Infinity
        place.setSky({ hour: 18.6 }, 2.5)
        place.mood('evening')
        place.look('beast')
        const { fullness } = content.tuning
        const left = month.fullness.value - fullness.decayPerMonth
        const hunger =
            left < content.tuning.mistreatment.fullness.threshold
                ? `Fed ${String(month.fullness.value)}, and a month takes ${String(fullness.decayPerMonth)}`
                : 'Not very hungry'
        // It starts close by. Nobody wants to watch a walk to supper seventy times.
        const { bowl } = place.hollow.places
        place.put(hero, bowl.x - 2.2, bowl.z - 1.6, bowl.heading)
        place.look('beast', true)
        const arrives = place.go(hero, 'bowl', 1.8)
        const first = this.isFirstDay(session)
        // What a supper does is a lesson for the second one. The first is only about what it likes.
        const lesson: Lesson = first
            ? { ...UNTAUGHT, node: () => this.spoken(lead.day.supper, {}) }
            : this.lesson('supper', this.facts(session))
        if (first || lesson.id !== null) {
            place.standBy()
        }
        const picked = await panel.ask<Move | 'nothing'>((pick) => [
            lesson.node(),
            h('div', { class: 'head' }, h('h2', {}, 'Supper'), !first && h('p', { class: 'note' }, hunger)),
            h(
                'div',
                { class: 'grid' },
                ...ofType(list, 'feed').map((move) => {
                    const food = content.foods.find((candidate) => candidate.id === move.action.food)
                    const fills = `Fills ${String(food?.fullness ?? 0)}. `
                    const taste =
                        character.loves?.food === move.action.food
                            ? 'Loves this'
                            : character.hates?.food === move.action.food
                              ? 'Cannot stand it'
                              : food && food.weight > 3
                                ? 'Soothing'
                                : food && food.stress < 0
                                  ? 'Calming'
                                  : 'Plain'
                    return h(
                        'button',
                        {
                            onclick: () => {
                                pick(move)
                            },
                        },
                        food?.name ?? '',
                        !first && h('small', {}, fills + taste),
                    )
                }),
                h(
                    'button',
                    {
                        class: 'quiet',
                        onclick: () => {
                            pick('nothing')
                        },
                    },
                    'Nothing tonight',
                    left < content.tuning.mistreatment.fullness.threshold &&
                        h('small', { class: 'bad' }, 'It would go hungry'),
                ),
            ),
        ])
        if (picked === null) {
            return
        }
        lesson.given()
        if (picked === 'nothing') {
            this.hungryIn = month.month
            panel.say(`${name} looks into the bowl, and then at you, and then into the bowl.`)
            await arrives
            await place.act(hero, 'sulk')
            return
        }
        const next = dispatch(session, picked.action)
        const after = monthView(next.state, content)
        const known = characterView(next.state, content)
        this.keep(next)
        const food = picked.action.type === 'feed' ? picked.action.food : ''
        const loved = known.loves?.food === food
        const hated = known.hates?.food === food
        const dish = part(cast.foods, food)
        const taste = loved ? cast.tastes.loves : hated ? cast.tastes.hates : null
        const news = loved ? character.loves === null : character.hates === null
        const line = taste && news ? taste.first : this.line(session, taste ? taste.again : dish.lines)
        await arrives
        place.look('supper')
        place.hollow.setMeal(dish)
        place.audio.play('tap')
        await place.wait(0.5)
        if (hated) {
            await place.act(hero, 'refuse')
        }
        panel.say(say(line, name), this.chips(session, changes(month, after)))
        place.hollow.eatMeal()
        await place.act(hero, 'eat')
        if (loved) {
            place.feel(hero, { joy: 1 })
            await place.act(hero, 'dance')
            await this.mention('loves', { FOOD: known.loves.name })
        }
        await place.wait(0.5)
    }

    private async turn(session: Session, list: readonly Move[]): Promise<void> {
        const { place, panel, content } = this
        const { hero } = place
        const move = ofType(list, 'advance_month')[0]
        if (!hero || !move) {
            throw new Error('the month cannot end')
        }
        const next = dispatch(session, move.action)
        const after = monthView(next.state, content)
        place.setSky({ hour: 22 }, 1.6)
        place.mood('night')
        place.look('home')
        panel.hide()
        hero.creature.act(RESTING)
        await place.wait(1.5)
        this.keep(next)
        if (!after.alive) {
            return
        }
        const before = monthView(session.state, content)
        const taken = before.lifespan - after.lifespan - 1
        const why = tooMuch(after, content)
        panel.curtain(
            monthName(after.monthOfYear),
            taken > 0
                ? `${this.name(session)} was ${why.join(' and ')}. It cost ${taken === 1 ? 'a month' : `${String(taken)} months`} of its life.`
                : '',
        )
        if (taken > 0) {
            this.remember('cost', { WHY: why.join(' and ') })
        }
        await place.wait(taken > 0 ? 3.2 : 0.55)
        this.seat(next)
        place.hollow.setMeal(null)
        place.tidy()
        const yard = place.hollow.places.meadow
        place.put(hero, yard.x + place.rng.range(-2, 2), yard.z + place.rng.range(0, 3), place.rng.range(-0.6, 0.6))
        hero.creature.act('wake')
        hero.boredS = 3
        const weather = place.rng.pick(WEATHERS[Math.floor(after.monthOfYear / 3) % 4])
        place.setSky({ monthOfYear: after.monthOfYear, hour: 6.2, weather }, 0)
        place.setSky({ hour: MORNING }, 4)
        place.mood('day')
        place.look('home', true)
        await place.wait(0.35)
        panel.curtain(null)
    }

    // --- the end ----------------------------------------------------------------------------------------------

    private async farewell(session: Session): Promise<void> {
        const { place, panel, content } = this
        const { hero } = place
        const name = this.name(session)
        const month = monthView(session.state, content)
        const character = characterView(session.state, content)
        place.tidy()
        if (hero) {
            hero.boredS = Infinity
            const spot = place.hollow.places.orchard
            place.put(hero, spot.x, spot.z, spot.heading + Math.PI)
            hero.keeps = RESTING
        }
        place.setSky({ monthOfYear: month.monthOfYear, hour: 19.6, weather: 'clear' }, 0)
        place.mood('farewell')
        place.look('beast', true)
        const habit = character.habits.toSorted((a, b) => b.strength - a.strength)[0]
        const known = habit && habit.strength > 0 ? ` It was known ${part(cast.habits, habit.habit).known}.` : ''
        const loved = character.loves ? ` It loved ${character.loves.name.toLowerCase()}.` : ''
        const { said: deeds, won } = this.deeds(session)
        const helps = this.guide.fresh('goodbye')
        if (helps && !(await this.sitWith(session, name, won))) {
            return
        }
        const on = await panel.ask<true>((pick) => [
            h('h2', { class: 'title' }, `Good night, ${name}.`),
            h(
                'p',
                { class: 'said' },
                `${name} lived ${span(month.age)} and reached rank ${month.rank}.${known}${loved}`,
            ),
            ...deeds.map((deed) => h('p', { class: 'note' }, deed)),
            h(
                'button',
                {
                    class: 'main wide',
                    onclick: () => {
                        pick(true)
                    },
                },
                'Go to the jar',
            ),
        ])
        if (on === null) {
            return
        }
        const line = span(month.age)
        // Once, also when the player comes back to this page.
        const [newest] = prints()
        if (newest?.name !== name || newest.line !== line) {
            await this.snap(session, line, true)
        }
        place.look('jar')
        place.setSky({ hour: 21 }, 3)
        let word = ''
        const lesson = this.lesson('next', this.facts(session))
        const picked = await panel.ask<Move>((pick) => {
            const answer = h('div')
            const read = (keyword: string): void => {
                word = keyword
                answer.replaceChildren(...(word === '' ? [] : this.futures(session, word, name, pick)))
            }
            return [
                lesson.node(),
                h('h2', { class: 'title' }, 'Who is next?'),
                h('p', { class: 'said' }, `Say a word, and choose what ${name} leaves behind.`),
                h(
                    'p',
                    { class: 'note' },
                    `Whoever comes starts at rank ${startingRank()}, with ${String(content.tuning.money.initial)} coins.`,
                ),
                this.wordForm('', '', nothing, read),
                answer,
            ]
        }, true)
        if (picked === null) {
            return
        }
        lesson.given()
        await this.hatch(dispatch(session, picked.action))
    }

    /** What there is to say about a life that is over. It walks the log, because the sim keeps no past. */
    private deeds(session: Session): { said: string[]; won: string } {
        const { content } = this
        const name = this.name(session)
        const since = session.actions.findLastIndex((action) => action.type === 'succeed') + 1
        let state = stateAt(session, since)
        let won = ''
        let wins = 0
        let answered = 0
        let deaf = 0
        const kinds: Record<string, number> = {}
        for (const action of session.actions.slice(since)) {
            const next = reduce(state, action, content)
            const { result } = monthView(next, content).ledger
            if (action.type === 'enter_tournament' && result) {
                wins += result.won ? 1 : 0
                won = result.won ? result.name : won
                const answers = meetView(state, action, content)
                    .battles.flatMap((battle) => battle.beats)
                    .filter((beat) => beat.beat === 'answer')
                answered += answers.length
                deaf += answers.filter((beat) => !beat.heeded).length
            }
            if (action.type === 'feed') {
                kinds[action.food] = (kinds[action.food] ?? 0) + 1
            }
            state = next
        }
        const month = monthView(session.state, content)
        const lost = session.state.creature.origin.lifespanMonths - month.age
        const [food, meals] = Object.entries(kinds).toSorted((a, b) => b[1] - a[1])[0] ?? ['', 0]
        const dish = content.foods.find((candidate) => candidate.id === food)?.name.toLowerCase()
        const said = [
            wins > 0 ? `It won ${String(wins)} ${wins === 1 ? 'meet' : 'meets'}, and ${won} was the last.` : '',
            answered > 0
                ? `You shouted ${String(answered)} times in the ring. ${name} heard you ${String(answered - deaf)} times, and had its own plan ${String(deaf)}.`
                : '',
            dish !== undefined && meals > 0 ? `You cooked it ${dish} ${String(meals)} times.` : '',
            lost > 0
                ? `Hunger, strain, and tired months took ${String(lost)} ${lost === 1 ? 'month' : 'months'} from it.`
                : '',
        ].filter((line) => line !== '')
        return { said, won }
    }

    /** The legacies for a word, each with what it is worth. The portal says all of it. */
    private futures(session: Session, word: string, name: string, pick: (move: Move) => void): Node[] {
        const { content } = this
        const view = successionView(session.state, content, word)
        const inherited = view.inherited.map((habit) => habit.name.toLowerCase()).slice(0, 2)
        const family = familyOf(session, content)
        const offers = successions(session.state, content, word).flatMap((move) => {
            const { action } = move
            if (action.type !== 'succeed' || !move.applicability.ok) {
                return []
            }
            const seat = action.replace === undefined ? undefined : family.coaches[action.replace]
            const words: [string, string] =
                action.legacy === 'offspring'
                    ? [
                          `It is ${name}'s child`,
                          `Family looks${inherited.length > 0 ? `, and ${inherited.join(' and ')}` : ''}. Starts strong in ${best(view.offspring)}.`,
                      ]
                    : action.legacy === 'coach'
                      ? [
                            `${name} stays to teach`,
                            seat
                                ? `${nameOf(seat.keyword)} gives up its place on the ranch.`
                                : `Lives on the ranch and teaches ${best(view.asCoach)}.`,
                        ]
                      : ['A stranger', 'Nothing carries over.']
            return [
                h(
                    'button',
                    {
                        class: 'wide',
                        style: 'margin-top:.55rem',
                        onclick: () => {
                            pick(move)
                        },
                    },
                    words[0],
                    h('small', {}, words[1]),
                ),
            ]
        })
        const reading = `The jar hears ${article(view.origin.breedName).replace(/^A/u, 'a')}, ${temperWords(view.temper)}, strong in ${best(view.origin.affinity)}.`
        return [h('p', { class: 'said', style: 'margin:.9rem 0 .3rem' }, reading), ...offers]
    }

    // --- the menu ---------------------------------------------------------------------------------------------

    /** Only while a question is open. The loop then shows the page in the question's place. */
    private menu(which: 'about' | 'book'): void {
        if (this.panel.asking) {
            this.wantsMenu = which
            this.panel.interrupt()
        }
    }

    /** The notice board, over whatever the picture shows. */
    private async board(): Promise<void> {
        const closed = this.panel.ask<true>(
            (pick) =>
                newsPage(() => {
                    pick(true)
                }),
            true,
        )
        // The page is up, with its marks of what is new.
        readNews()
        await closed
    }

    private async about(session: Session): Promise<void> {
        const { panel, place, content } = this
        place.look('face')
        const picked = await panel.ask<'back' | 'undo' | 'leave' | 'send' | 'news'>(
            (pick) => [
                ...aboutPage(session, content, this.name(session), place, pick),
                this.forgetful &&
                    h('p', { class: 'note' }, 'This browser keeps nothing. The farm is gone when you close the page.'),
            ],
            true,
        )
        if (picked === 'back' || picked === null) {
            return
        }
        if (picked === 'send') {
            await this.send(session)
            this.wantsMenu ??= 'about'
            return
        }
        if (picked === 'news') {
            await this.board()
            this.wantsMenu ??= 'about'
            return
        }
        this.silentIn = -1
        this.hungryIn = -1
        this.aside = null
        place.tidy()
        if (picked === 'undo') {
            // Back to the last thing that was a choice. The end of a month is not one.
            let earlier = undo(session)
            while (earlier.actions.length > 0 && !hasQuestion(earlier.state, content)) {
                earlier = undo(earlier)
            }
            if (place.hero) {
                place.hero.keeps = null
            }
            this.guide.reopenDay(monthView(earlier.state, content), earlier.seed)
            this.keep(earlier)
        } else {
            // The save stays until something new has hatched.
            this.left = session
            this.session = null
            this.seated = ''
        }
    }
}

/** Whether the player has something to answer, or the month can only end. */
function hasQuestion(state: Session['state'], content: Content): boolean {
    const { alive, ledger } = monthView(state, content)
    const free = moves(state, content).some((move) => move.action.type === 'rest' && move.applicability.ok)
    return !alive || free || !ledger.fed
}

function span(months: number): string {
    const years = Math.floor(months / 12)
    const rest = months % 12
    const said = [
        years > 0 ? `${String(years)} ${years === 1 ? 'year' : 'years'}` : '',
        rest > 0 || years === 0 ? `${String(rest)} ${rest === 1 ? 'month' : 'months'}` : '',
    ]
    return said.filter((word) => word !== '').join(' and ')
}

function nothing(): void {
    // The story goes on without it.
}

/** The two highest, as words. */
function best(list: readonly { readonly id: string; readonly value: number }[]): string {
    return list
        .toSorted((a, b) => b.value - a.value)
        .slice(0, 2)
        .map((stat) => part(cast.stats, stat.id).toLowerCase())
        .join(' and ')
}

function meter(name: string, value: MonthView['fatigue'], badHigh: boolean): Node {
    const bad = badHigh ? value.value * 2 > value.cap : value.value * 10 < value.cap * 3
    return h('div', {}, name, bar(value.value / value.cap, bad, name))
}

function article(noun: string): string {
    return /^[aeiou]/iu.test(noun) ? `An ${noun}` : `A ${noun}`
}

/** How far the farm has come: a step for each rank any of its creatures won, and two for each life that ended. */
function growthOf(session: Session): number {
    const { past } = lineageView(session)
    const ranks = [...past.map((life) => life.rank), session.state.creature.rank].map((rank) => rankIndex(rank))
    return past.length * 2 + Math.max(...ranks)
}

function bondOf(month: MonthView): number {
    return month.bond.value / month.bond.cap
}

const REST: Doing = {
    place: 'barn',
    act: RESTING,
    lines: ['NAME does nothing, and does it thoroughly.', 'NAME lies down. The day goes round it.'],
    hour: 14,
}

function doingOf(action: Move['action']): Doing {
    if (action.type === 'train') {
        return part(cast.drills, action.drill)
    }
    if (action.type === 'play') {
        return part(cast.pastimes, action.pastime)
    }
    return REST
}

function feelingOf(month: MonthView, bold: number): Partial<Feeling> {
    const spirits = month.spirits.value / month.spirits.cap
    const strain = clamp01((month.stress.value / month.stress.cap - 0.35) * 1.5)
    return {
        joy: clamp01((spirits - 0.45) * 1.8),
        sad: clamp01((0.4 - spirits) * 2.2),
        tired: clamp01((month.fatigue.value / month.fatigue.cap - 0.3) * 1.4),
        anger: bold > 0 ? strain * 0.8 : 0,
        fear: bold > 0 ? 0 : strain * 0.8,
    }
}

/** Only the bars that the player has heard of. */
function meters(month: MonthView, shown: (meter: MeterId) => boolean): Node | null {
    const all = [
        shown('fatigue') && meter('Tired', month.fatigue, true),
        shown('stress') && meter('Strain', month.stress, true),
        shown('fullness') && meter('Fed', month.fullness, false),
        shown('spirits') && meter('Spirits', month.spirits, false),
        // A new creature does not know you yet. That is not a fault, so it is never red.
        shown('bond') && h('div', {}, 'Bond', bar(month.bond.value / month.bond.cap, false, 'Bond')),
    ]
    return all.some((one) => one !== false) ? h('div', { class: 'meters' }, ...all) : null
}

/** What it makes of the first hand. The strongest leaning speaks. */
function handedOf({ bold, warm, busy, stubborn }: Temperament): keyof typeof lead.day.handed {
    const leanings = [
        ['shy', -bold],
        ['firm', stubborn],
        ['fond', warm],
        ['wriggly', busy],
    ] as const
    const [most] = leanings.toSorted((a, b) => b[1] - a[1])
    return most[1] > 0.2 ? most[0] : 'plain'
}

function chips(list: ReturnType<typeof changes>): Node | null {
    if (list.length === 0) {
        return null
    }
    return h('div', { class: 'chips' }, ...list.map((c) => h('span', { class: c.good ? 'up' : 'down' }, c.text)))
}

function aboutPage(
    session: Session,
    content: Content,
    name: string,
    place: Place,
    pick: (answer: 'back' | 'undo' | 'leave' | 'send' | 'news') => void,
): (Node | string | false)[] {
    const sound = h('button', {}, place.audio.muted ? 'Sound on' : 'Sound off')
    sound.addEventListener('click', () => {
        place.audio.muted = !place.audio.muted
        sound.textContent = place.audio.muted ? 'Sound on' : 'Sound off'
        setQuiet(place.audio.muted)
    })
    // It takes two taps, and even then the old farm stays until a new word has hatched.
    const leave = h('button', { class: 'quiet' }, 'New farm')
    let sure = false
    leave.addEventListener('click', () => {
        if (sure) {
            pick('leave')
        }
        sure = true
        leave.textContent = `Leave ${name}?`
    })
    const door = newsDoor('quiet', () => {
        pick('news')
    })
    return [
        h(
            'div',
            { class: 'head' },
            h('h2', {}, name),
            h(
                'button',
                {
                    class: 'main',
                    onclick: () => {
                        pick('back')
                    },
                },
                'Back',
            ),
        ),
        // The dot on About led here, so the way on is in sight. With nothing new it stands at the end.
        hasNews() && door,
        ...factsOf(session, content),
        ...(canSend()
            ? [
                  h(
                      'button',
                      {
                          class: 'wide block',
                          onclick: () => {
                              pick('send')
                          },
                      },
                      `Send ${name} to a friend`,
                  ),
              ]
            : []),
        h(
            'div',
            { class: 'trio block' },
            sound,
            h(
                'button',
                {
                    disabled: session.actions.length === 0,
                    onclick: () => {
                        pick('undo')
                    },
                },
                'Take back',
            ),
            leave,
        ),
        !hasNews() && door,
    ]
}

/** What there is to know about a creature, its own page or a guest's. */
function factsOf(session: Session, content: Content): Node[] {
    const month = monthView(session.state, content)
    const character: CharacterView = characterView(session.state, content)
    const kit = kitView(session.state, content)
    const { past } = lineageView(session)
    const top = Math.max(60, ...month.stats.map((stat) => stat.value))
    const habits = character.habits.filter((habit) => habit.strength > 0).toSorted((a, b) => b.strength - a.strength)
    const age = month.alive
        ? `${String(month.age)} months old, about ${String(month.lifespan)} to go.`
        : `It lived ${span(month.age)}.`
    const tastes = [
        character.loves ? `Loves ${character.loves.name.toLowerCase()}.` : 'Its favorite food is still a secret.',
        character.hates ? `Cannot stand ${character.hates.name.toLowerCase()}.` : '',
    ]
    return [
        h(
            'p',
            { class: 'said' },
            `${article(month.breedName)}, ${temperWords(character.temper)}. ${age} ${tastes.join(' ')}`,
        ),
        h(
            'div',
            { class: 'stats' },
            ...month.stats.map((stat) =>
                h(
                    'div',
                    {},
                    part(cast.stats, stat.id),
                    h('span', {}, String(stat.value)),
                    bar(stat.value / top, false, part(cast.stats, stat.id)),
                ),
            ),
        ),
        h(
            'section',
            { class: 'block' },
            h('h3', {}, 'Habits'),
            ...(habits.length === 0
                ? [h('p', { class: 'note' }, 'None yet. What you praise, it becomes.')]
                : habits.map((habit) =>
                      h(
                          'p',
                          {},
                          `${habit.name} `,
                          h('span', { class: 'note' }, effectWords(habit.effects, content.tuning.scale, true)),
                          bar(habit.strength / habit.cap),
                      ),
                  )),
        ),
        h(
            'section',
            { class: 'block' },
            h('h3', {}, 'In the ring'),
            ...kit.known.map((technique) =>
                h(
                    'p',
                    {},
                    `${technique.name} `,
                    h('span', { class: 'note' }, part(cast.classes, technique.class).name),
                ),
            ),
            ...kit.prospects.map((prospect) => {
                const missing = prospect.shortfall
                    .filter((stat) => stat.value > 0)
                    .map((stat) => `${String(stat.value)} more ${part(cast.stats, stat.id).toLowerCase()}`)
                const wants = missing.length === 0 ? 'ready to learn' : `needs ${missing.join(' and ')}`
                return h('p', { class: 'note' }, `${prospect.name}: ${wants}, at ${prospect.drillName}.`)
            }),
        ),
        ...(past.length === 0
            ? []
            : [
                  h(
                      'section',
                      { class: 'block' },
                      h('h3', {}, 'Before'),
                      ...past.map((life) =>
                          h(
                              'p',
                              {},
                              `${nameOf(life.keyword)} `,
                              h(
                                  'span',
                                  { class: 'note' },
                                  `${life.breedName}, ${String(life.months)} months, rank ${life.rank}${life.habit ? `, known ${part(cast.habits, life.habit.habit).known}` : ''}`,
                              ),
                          ),
                      ),
                  ),
              ]),
    ]
}
